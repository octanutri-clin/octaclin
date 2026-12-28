import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, EntityManager, MoreThan } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { TenantOrm } from '../../tenancy/infraestrutura/tenant.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { ProfissionalGoogleConexaoOrm } from '../infraestrutura/profissional-google-conexao.orm';
import { destinosGoogleConhecidos, envioGoogleIncerto, limparGoogleDaFichaEliminada } from './escrita-google';
import { recomporRemocoesGoogle, SQL_FICHAS_ELIMINADAS_FORA_DA_FILA } from './limpar-agenda-ficha';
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
type Desfecho = 'apagado' | 'falha' | { bloqueio: MotivoBloqueio };
/**
 * `esperouResposta`: passou o prazo para um envio sem resposta aparecer no Google.
 * `conexaoVista`: sha256 da credencial cifrada que esta tentativa leu. Nula: não havia conexão ativa. Cada reconexão grava outra
 * cifra, mesmo com o mesmo horário: bloqueada a tarefa, a credencial diferente a reabre (R4-779-05).
 */
interface Tarefa { id: string; consultaId: string; tentativas: number; reserva: string; esperouResposta: boolean; conexaoVista?: Buffer | null }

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
 * ainda podem ter o evento (`google_destinos`), não a conexão de hoje (R4-779-01 e 04).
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
      const foraDaFila = await this.executorTenant.executar(tenantId, (g) => g.query<Array<{ id: string }>>(SQL_FICHAS_ELIMINADAS_FORA_DA_FILA, [tenantId]));
      for (const { id } of foraDaFila) {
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
      await this.executorTenant.executar(tenantId, (g) => liberarReconectadas(g, tenantId));
      for (let i = 0; i < TAREFAS_POR_RODADA; i += 1) {
        const tarefa = await this.executorTenant.executar(tenantId, (g) => reservar(g, tenantId));
        if (!tarefa) return;
        try {
          const desfecho = await this.apagarEvento(tenantId, tarefa).catch((): Desfecho => 'falha');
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
    tarefa.conexaoVista = conexao && !conexao.desconectadoEm ? createHash('sha256').update(conexao.refreshTokenCriptografado).digest() : null;
    // DELETED é terminal: conferir uma vez, antes da chamada, basta.
    if (!eliminada) return { bloqueio: 'ficha_nao_eliminada' };
    const conhecidos = destinosGoogleConhecidos(consulta);
    // R4-779-09: a eliminação chegou entre o número da escrita e a decisão que autorizaria o envio.
    if (conhecidos?.length === 0 && !consulta.googleEventId) return 'apagado';

    if (conexao?.desconectadoEm) return { bloqueio: 'google_desconectado' };
    if (!conexao && !agendaCompartilhada()) return { bloqueio: 'sem_conexao' };
    const credenciais = conexao ? this.conexoes.credenciaisDaConexao(conexao) : undefined;
    if (conexao && !credenciais) return 'falha';

    const vinculo = consulta.googleCalendarId && consulta.googleEventId
      ? { calendarId: consulta.googleCalendarId, eventId: consulta.googleEventId } : undefined;
    // Todos os envios foram para outra agenda: a de hoje não tem o que apagar nem o que provar.
    if (conhecidos?.length && !conhecidos.includes(await this.google.identificarDestino({ consultaId, calendarId: vinculo?.calendarId, credenciais }))) {
      return { bloqueio: 'conexao_trocada' };
    }
    // Nenhum evento da consulta existe antes dela: a lista a partir da criação cobre todos.
    const conferido = await this.google.cancelarEventoDaConsultaSemVinculo({
      consultaId, vinculo, credenciais, envioIncertoDesde: consulta.criadoEm.toISOString(), decidirAvisoNoEnvio: async () => 'silencioso'
    });
    if (!conferido.sincronizado) {
      if (!conferido.conferidoNoGoogle) return 'falha';
      if (conferido.eventoNaoEncontrado && !esperouResposta && envioSemResposta(consulta)) return 'falha';
    }
    // Nesta agenda está resolvido. Só encerra se foi a única que recebeu o envio.
    if (conhecidos?.length === 1) return 'apagado';
    return { bloqueio: conhecidos?.length ? 'conexao_trocada' : 'conta_desconhecida' };
  }

  /** R4-779-03: só grava quem ainda tem a reserva. Devolve o que contar depois do commit. */
  private async registrar(
    g: EntityManager, tenantId: string, tarefa: Tarefa, desfecho: Desfecho
  ): Promise<'apagados' | 'adiados' | 'bloqueados' | undefined> {
    // Consulta antes da tarefa, a ordem da eliminação e da limpeza.
    if (desfecho === 'apagado') {
      await g.query('select 1 from agenda_consultas where tenant_id = $1 and id = $2 for no key update', [tenantId, tarefa.consultaId]);
      const [, saiu] = await g.query<[unknown[], number]>(
        'delete from agenda_remocoes_google where tenant_id = $1 and id = $2 and reserva = $3', [tenantId, tarefa.id, tarefa.reserva]);
      if (!saiu) return undefined;
      await limparGoogleDaFichaEliminada(g, tenantId, tarefa.consultaId);
      return 'apagados';
    }
    const espera = desfecho === 'falha' ? ESPERAS_HORAS[tarefa.tentativas - 1] : undefined;
    const erro: MotivoBloqueio = desfecho === 'falha' ? 'falha_google_calendar' : desfecho.bloqueio;
    const [, gravou] = await g.query<[unknown[], number]>(`
      update agenda_remocoes_google set estado = $4, ultimo_erro = $5, reserva = null, conexao_vista = $7, bloqueio = case when $8 then reserva end,
        proxima_tentativa_em = clock_timestamp() + $6 * interval '1 hour', atualizado_em = clock_timestamp()
      where tenant_id = $1 and id = $2 and reserva = $3`,
    [tenantId, tarefa.id, tarefa.reserva, espera ? 'pendente' : 'bloqueada', erro, espera ?? 0, tarefa.conexaoVista ?? null, !espera]);
    if (!gravou) return undefined;
    return espera ? 'adiados' : 'bloqueados';
  }
}

/** Há uma credencial ativa que não é a que a tentativa bloqueada leu: tenta de novo, do começo (R4-779-05). */
async function liberarReconectadas(g: EntityManager, tenantId: string): Promise<void> {
  await g.query(`update agenda_remocoes_google t set estado = 'pendente', bloqueio = null, tentativas = 0, proxima_tentativa_em = clock_timestamp(), atualizado_em = clock_timestamp()
    from agenda_consultas c join profissionais_google_conexao x on x.tenant_id = c.tenant_id and x.profissional_id = c.profissional_id
    where t.tenant_id = $1 and t.estado = 'bloqueada' and c.tenant_id = t.tenant_id and c.id = t.consulta_id
      and x.desconectado_em is null and sha256(x.refresh_token_criptografado) is distinct from t.conexao_vista`, [tenantId]);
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

/** Agenda compartilhada antiga (`GOOGLE_CALENDAR_REFRESH_TOKEN`): usada por quem não tem conexão própria. */
function agendaCompartilhada(): boolean {
  return Boolean(process.env.GOOGLE_CALENDAR_REFRESH_TOKEN?.trim());
}

/** Algum envio, não só o último (R4-779-06), pode ter saído sem o resultado gravado: a criação ainda pode chegar. */
export function envioSemResposta(consulta: AgendaConsultaOrm): boolean {
  return consulta.googleEscritaSeq !== consulta.googleResumoSeq || !consulta.googleEscritasRespondidas || envioGoogleIncerto(consulta);
}
