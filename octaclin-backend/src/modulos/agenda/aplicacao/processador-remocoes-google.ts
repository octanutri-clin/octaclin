import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, EntityManager, MoreThan } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { TenantOrm } from '../../tenancy/infraestrutura/tenant.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { ProfissionalGoogleConexaoOrm } from '../infraestrutura/profissional-google-conexao.orm';
import { destinosGoogleConhecidos, envioGoogleIncerto, limparGoogleDaFichaEliminada, observarEventoGoogle, SQL_SEM_EVENTO_NO_GOOGLE, SQL_TRAVAR_E_CONFERIR_PROVA_GOOGLE, tirarDestinoGoogle } from './escrita-google';
import { FICHAS_FORA_DA_FILA_POR_LOTE, recomporRemocoesGoogle, SQL_FICHAS_ELIMINADAS_FORA_DA_FILA } from './limpar-agenda-ficha';
import { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import { ServicoGoogleCalendar } from './servico-google-calendar';

const TENANTS_POR_PAGINA = 100;
/** Por clínica e rodada; o que sobrar vai na próxima. */
const TAREFAS_POR_RODADA = 100;
/** Uma criação enviada pouco antes da eliminação ainda pode estar chegando ao Google (mesma janela da R4-709-54). */
const ESPERA_INICIAL_MINUTOS = 10;
/** R4-779-06: com um envio que nunca teve resposta, "não achei" só vale depois disto. Até lá, a tarefa tenta de novo. */
export const ESPERA_ENVIO_SEM_RESPOSTA_HORAS = 24;
/** Quem reservou e caiu devolve a tarefa depois disto. */
const RESERVA_MINUTOS = 30;
/** Espera depois da 1ª, 2ª... falha. A falha seguinte à última bloqueia a tarefa. */
const ESPERAS_HORAS = [1, 4, 16, 24, 24, 24, 24];

type MotivoBloqueio = 'sem_conexao' | 'conta_desconhecida' | 'google_desconectado' | 'conexao_trocada' | 'ficha_nao_eliminada' | 'falha_google_calendar';
/**
 * `agendaSemEvento`: agenda em que a tentativa provou que o evento não existe. Quem encerra é a lista de agendas, relida sob a
 * trava; `falha` tenta de novo e `bloqueio` espera uma pessoa, se ainda faltar agenda.
 */
/** `agendaComEvento` (R4-779-11): o evento foi visto ativo nela; nula, a agenda não foi identificada. */
type Desfecho = { agendaSemEvento?: string; agendaComEvento?: string | null } & ({ falha: true } | { bloqueio: MotivoBloqueio });
const FALHA: Desfecho = { falha: true };
/**
 * `esperouResposta`: passou o prazo para um envio sem resposta aparecer no Google.
 * `conexaoVista`: sha256 da credencial cifrada que esta tentativa leu, ou a versão da agenda compartilhada, usada por quem não tem
 * conexão própria. Nula: não havia nenhuma. Cada reconexão grava outra cifra, mesmo com o mesmo horário: bloqueada a tarefa, a
 * credencial diferente a reabre (R4-779-05).
 * `vistoAtivo`: última observação do evento ativo que esta tentativa conhecia antes de chamar o Google (R4-779-11).
 */
interface Tarefa { id: string; consultaId: string; tentativas: number; reserva: string; esperouResposta: boolean; conexaoVista?: Buffer | null; vistoAtivo?: string }

/** Só contadores: nada identifica clínica, ficha, consulta ou evento. */
export interface ResultadoRemocoesGoogle {
  clinicas: number;
  /** Consultas de ficha eliminada que estavam fora da fila (R4-779-07). */
  recompostas: number;
  /** Eventos apagados agora ou que o Google confirmou que já não existem. */
  apagados: number;
  adiados: number;
  bloqueados: number;
  comErro: number;
  completa: boolean;
}

/**
 * CV-04 fatia 3b (decisão do proprietário, 2026-12-23): apaga no Google Agenda os eventos das fichas eliminadas, a partir
 * das tarefas gravadas na eliminação. Sempre sem avisar convidados. O Google é chamado fora de transação: a tarefa é
 * reservada antes e só sai, junto com o vínculo da consulta, depois da confirmação. Repetir é seguro (410 conta como feito).
 * Sem prova de que o evento não existe, a tarefa fica bloqueada para uma pessoa conferir. A prova é o registro das agendas que
 * ainda podem ter o evento (`google_destinos`), não a conexão de hoje (R4-779-01 e 04). Cada tentativa tira dela a agenda que
 * conferiu, então duas agendas podem ser conferidas em rodadas diferentes.
 * O relógio é o do banco, lido em cada passo: a rodada pode durar mais que uma reserva (R4-779-05).
 */
@Injectable()
export class ProcessadorRemocoesGoogle {
  private readonly logger = new Logger(ProcessadorRemocoesGoogle.name);

  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant,
    private readonly conexoes: ServicoConexaoGoogleCalendar,
    private readonly google: ServicoGoogleCalendar
  ) {}

  @Cron('0 17 * * * *')
  async executarRodada(): Promise<void> {
    await this.processar();
  }

  async processar(): Promise<ResultadoRemocoesGoogle> {
    const r: ResultadoRemocoesGoogle = { clinicas: 0, recompostas: 0, apagados: 0, adiados: 0, bloqueados: 0, comErro: 0, completa: false };
    try {
      let cursor: string | undefined;
      do {
        const tenants = await this.fonteDados.getRepository(TenantOrm).find({
          select: { id: true }, where: cursor ? { id: MoreThan(cursor) } : {}, order: { id: 'ASC' }, take: TENANTS_POR_PAGINA
        });
        for (const { id } of tenants) await this.processarTenant(id, r);
        cursor = tenants.length === TENANTS_POR_PAGINA ? tenants[tenants.length - 1].id : undefined;
      } while (cursor);
      r.completa = r.comErro === 0;
    } catch {
      // Falha ao listar clínicas: a rodada fica incompleta e é informada abaixo.
    }
    const resumo = `clinicas: ${r.clinicas}, recompostas: ${r.recompostas}, apagados: ${r.apagados}, adiados: ${r.adiados}, bloqueados: ${r.bloqueados}, com erro: ${r.comErro}`;
    if (!r.completa) this.logger.error(`Remocao de eventos do Google incompleta (${resumo}).`);
    else if (r.recompostas || r.apagados || r.adiados || r.bloqueados) this.logger.log(`Remocao de eventos do Google concluida (${resumo}).`);
    return r;
  }

  private async processarTenant(tenantId: string, r: ResultadoRemocoesGoogle): Promise<void> {
    r.clinicas += 1;
    try {
      await this.recomporFila(tenantId, r);
      const compartilhada = this.google.versaoDaAgendaCompartilhada() ?? null;
      await this.executorTenant.executar(tenantId, (g) => reabrirBloqueadas(g, tenantId, compartilhada));
      for (let i = 0; i < TAREFAS_POR_RODADA; i += 1) {
        const tarefa = await this.executorTenant.executar(tenantId, (g) => reservar(g, tenantId));
        if (!tarefa) return;
        try {
          const desfecho = await this.apagarEvento(tenantId, tarefa).catch(() => FALHA);
          const gravado = await this.executorTenant.executar(tenantId, (g) => this.registrar(g, tenantId, tarefa, desfecho));
          if (gravado) r[gravado] += 1;
        } catch {
          // Fica reservada e volta sozinha depois de RESERVA_MS.
          r.comErro += 1;
        }
      }
    } catch {
      r.comErro += 1;
    }
  }

  /** R4-779-07: todas as fichas, em lotes. A que falha não volta ao começo da fila nesta rodada nem esconde as seguintes. */
  private async recomporFila(tenantId: string, r: ResultadoRemocoesGoogle): Promise<void> {
    let fichas: Array<{ id: string }>, ultima: string | null = null;
    do {
      fichas = await this.executorTenant.executar(tenantId, (g) => g.query<Array<{ id: string }>>(SQL_FICHAS_ELIMINADAS_FORA_DA_FILA, [tenantId, ultima]));
      for (const { id } of fichas) {
        ultima = id;
        try {
          r.recompostas += await this.executorTenant.executar(tenantId, async (g) => {
            // Ficha em uso fica para a próxima rodada, sem prender as tarefas.
            await g.query(`set local lock_timeout = '5s'`);
            return recomporRemocoesGoogle(g, tenantId, id);
          });
        } catch {
          r.comErro += 1;
        }
      }
    } while (fichas.length === FICHAS_FORA_DA_FILA_POR_LOTE);
  }

  private async apagarEvento(tenantId: string, tarefa: Tarefa): Promise<Desfecho> {
    const { consultaId, esperouResposta } = tarefa;
    // Uma leitura só da conexão: a agenda identificada e a do DELETE vêm da mesma credencial (R4-779-02).
    const { consulta, conexao, eliminada } = await this.executorTenant.executar(tenantId, async (g) => {
      const consulta = await g.getRepository(AgendaConsultaOrm).findOneOrFail({ where: { id: consultaId, tenantId } });
      return {
        consulta,
        conexao: consulta.profissionalId
          ? await g.getRepository(ProfissionalGoogleConexaoOrm).findOne({ where: { tenantId, profissionalId: consulta.profissionalId } })
          : null,
        eliminada: await g.getRepository(PacienteOrm).existsBy({ id: consulta.pacienteId, tenantId, statusCicloVida: 'DELETED' })
      };
    });
    tarefa.vistoAtivo = consulta.googleVistoAtivo ?? '0';
    const compartilhada = conexao ? undefined : this.google.versaoDaAgendaCompartilhada();
    tarefa.conexaoVista = conexao && !conexao.desconectadoEm
      ? createHash('sha256').update(conexao.refreshTokenCriptografado).digest() : compartilhada ?? null;
    // DELETED é terminal: conferir uma vez, antes da chamada, basta.
    if (!eliminada) return { bloqueio: 'ficha_nao_eliminada' };
    const conhecidos = destinosGoogleConhecidos(consulta);
    // Nada foi enviado (R4-779-09), ou todas as agendas já saíram da lista: o registro encerra sem chamar o Google.
    if (conhecidos?.length === 0) return FALHA;

    if (conexao?.desconectadoEm) return { bloqueio: 'google_desconectado' };
    if (!conexao && !compartilhada) return { bloqueio: 'sem_conexao' };
    const credenciais = conexao ? this.conexoes.credenciaisDaConexao(conexao) : undefined;
    if (conexao && !credenciais) return FALHA;

    const vinculo = consulta.googleCalendarId && consulta.googleEventId
      ? { calendarId: consulta.googleCalendarId, eventId: consulta.googleEventId } : undefined;
    // A agenda desta tentativa é identificada com a mesma credencial que confere e apaga: a do vínculo ou, se ela não serve ou falha, a
    // configurada, que pode ter outra cópia (R4-798-16/21). Nenhum evento da consulta existe antes dela: a lista a partir da criação cobre todos.
    const conferido = await this.google.cancelarEventoDaConsultaSemVinculo({
      consultaId, vinculo, agendas: conhecidos, credenciais, envioIncertoDesde: consulta.criadoEm.toISOString(), decidirAvisoNoEnvio: async () => 'silencioso',
      aoVerAtivo: async (destino) => {
        tarefa.vistoAtivo = await this.executorTenant.executar(tenantId, (g) => observarEventoGoogle(g, tenantId, consultaId, destino)) ?? tarefa.vistoAtivo;
      }
    });
    const agenda = conferido.agendaResolvida;
    if (!conferido.sincronizado) {
      // R4-779-11: visto ativo, ele continua lá. Todos os envios foram para outra agenda, ou esta conta não pode alterar a que alcança: a de
      // hoje não tem o que apagar nem o que provar.
      const { destinoComEvento } = conferido;
      if (conferido.outraAgenda) return { bloqueio: 'conexao_trocada', agendaComEvento: destinoComEvento };
      if (destinoComEvento !== undefined) return { falha: true, agendaComEvento: destinoComEvento };
      if (!conferido.conferidoNoGoogle) return FALHA;
      if (conferido.eventoNaoEncontrado && !esperouResposta && envioSemResposta(consulta)) return FALHA;
    }
    // Nesta agenda está resolvido. "Não achei" na lista completa dela, com os excluídos, só prova aqui: a ficha está eliminada,
    // nenhum envio novo sai, e o que estava em voo já teve tempo de chegar (R4-779-01).
    // R4-798-16: se a mesma conta alcança outra agenda que falta, ou se não deu para saber, a próxima tentativa confere.
    const faltam = conhecidos?.filter((conhecida) => conhecida !== agenda);
    if (vinculo && faltam?.length) {
      const alcancaOutra = await this.google.alcancaAlgumaAgenda({ consultaId, vinculo, agendas: faltam, credenciais }).catch(() => true);
      if (alcancaOutra) return { agendaSemEvento: agenda, falha: true };
    }
    return { agendaSemEvento: agenda, bloqueio: conhecidos ? 'conexao_trocada' : 'conta_desconhecida' };
  }

  /** R4-779-03: só grava quem ainda tem a reserva. Devolve o que contar depois do commit. */
  private async registrar(
    g: EntityManager, tenantId: string, tarefa: Tarefa, desfecho: Desfecho
  ): Promise<'apagados' | 'adiados' | 'bloqueados' | undefined> {
    const daConsulta = [tenantId, tarefa.consultaId];
    // Consulta antes da tarefa, a ordem da eliminação e da limpeza.
    const [prova] = await g.query<Array<{ vigente: boolean } | undefined>>(SQL_TRAVAR_E_CONFERIR_PROVA_GOOGLE, [tarefa.consultaId, tenantId, tarefa.vistoAtivo ?? '0']);
    // R4-779-11: visto ativo vale mesmo de quem perdeu a reserva: só põe a agenda na lista, nunca tira.
    if (desfecho.agendaComEvento !== undefined) await observarEventoGoogle(g, tenantId, tarefa.consultaId, desfecho.agendaComEvento);
    const [minha] = await g.query<unknown[]>('select 1 from agenda_remocoes_google where tenant_id = $1 and id = $2 and reserva = $3 for update',
      [tenantId, tarefa.id, tarefa.reserva]);
    if (!minha) return undefined;
    if (desfecho.agendaSemEvento) await tirarDestinoGoogle(g, tenantId, tarefa.consultaId, desfecho.agendaSemEvento, tarefa.vistoAtivo ?? '0');
    // R4-779-11: o evento foi visto ativo durante a conferência. Não se sabe qual resposta é a mais nova: confere de novo.
    const reconferir = Boolean(desfecho.agendaSemEvento) && prova?.vigente === false;
    const bloqueio = 'bloqueio' in desfecho && !reconferir ? desfecho.bloqueio : undefined;
    const [semEvento] = bloqueio === 'ficha_nao_eliminada' ? []
      : await g.query<unknown[]>(`select 1 from agenda_consultas c where c.tenant_id = $1 and c.id = $2 and ${SQL_SEM_EVENTO_NO_GOOGLE}`, daConsulta);
    if (semEvento) {
      await g.query('delete from agenda_remocoes_google where tenant_id = $1 and id = $2', [tenantId, tarefa.id]);
      await limparGoogleDaFichaEliminada(g, tenantId, tarefa.consultaId);
      return 'apagados';
    }
    const espera = bloqueio ? undefined : reconferir ? ESPERAS_HORAS[0] : ESPERAS_HORAS[tarefa.tentativas - 1];
    await g.query(`
      update agenda_remocoes_google set estado = $3, ultimo_erro = $4, reserva = null, conexao_vista = $6, bloqueio = case when $7 then reserva end,
        proxima_tentativa_em = clock_timestamp() + $5 * interval '1 hour', atualizado_em = clock_timestamp()
      where tenant_id = $1 and id = $2`,
    [tenantId, tarefa.id, espera ? 'pendente' : 'bloqueada', bloqueio ?? 'falha_google_calendar', espera ?? 0, tarefa.conexaoVista ?? null, !espera]);
    return espera ? 'adiados' : 'bloqueados';
  }
}

/**
 * Tarefa bloqueada que volta para a fila, do começo:
 * - há uma credencial ativa que não é a que a tentativa leu (R4-779-05). Sem conexão própria, a credencial é a da agenda
 *   compartilhada; conexão própria desconectada não a usa;
 * - a prova ficou completa depois do bloqueio, por exemplo porque a sincronização viu a exclusão (R4-779-12). Com a lista vazia a
 *   tentativa não chama o Google, e quem encerra é o `registrar`, que confere tudo de novo com a consulta e a tarefa travadas.
 */
async function reabrirBloqueadas(g: EntityManager, tenantId: string, compartilhada: Buffer | null): Promise<void> {
  await g.query(`update agenda_remocoes_google t set estado = 'pendente', bloqueio = null, tentativas = 0, proxima_tentativa_em = clock_timestamp(), atualizado_em = clock_timestamp()
    from agenda_consultas c join pacientes p on p.tenant_id = c.tenant_id and p.id = c.paciente_id
      left join profissionais_google_conexao x on x.tenant_id = c.tenant_id and x.profissional_id = c.profissional_id
    where t.tenant_id = $1 and t.estado = 'bloqueada' and c.tenant_id = t.tenant_id and c.id = t.consulta_id
      and ((x.desconectado_em is null and coalesce(sha256(x.refresh_token_criptografado), $2::bytea) <> coalesce(t.conexao_vista, ''))
        or (p.status_ciclo_vida = 'DELETED' and ${SQL_SEM_EVENTO_NO_GOOGLE}))`, [tenantId, compartilhada]);
}

/** Uma por vez, para a reserva não vencer esperando as anteriores. */
async function reservar(g: EntityManager, tenantId: string): Promise<Tarefa | undefined> {
  const [linhas] = await g.query<[Tarefa[], number]>(`
    update agenda_remocoes_google set tentativas = tentativas + 1, reserva = gen_random_uuid(),
      proxima_tentativa_em = clock_timestamp() + $3 * interval '1 minute', atualizado_em = clock_timestamp()
    where id = (select id from agenda_remocoes_google
      where tenant_id = $1 and estado = 'pendente' and proxima_tentativa_em <= clock_timestamp()
        and criado_em <= clock_timestamp() - $2 * interval '1 minute'
      order by proxima_tentativa_em, id limit 1 for update skip locked)
    returning id, consulta_id as "consultaId", tentativas, reserva,
      criado_em <= clock_timestamp() - $4 * interval '1 hour' as "esperouResposta"`,
  [tenantId, ESPERA_INICIAL_MINUTOS, RESERVA_MINUTOS, ESPERA_ENVIO_SEM_RESPOSTA_HORAS]);
  return linhas[0];
}

/** Algum envio, não só o último (R4-779-06), pode ter saído sem o resultado gravado: a criação ainda pode chegar. */
export function envioSemResposta(consulta: AgendaConsultaOrm): boolean {
  return consulta.googleEscritaSeq !== consulta.googleResumoSeq || !consulta.googleEscritasRespondidas || envioGoogleIncerto(consulta);
}
