import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, EntityManager, MoreThan } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { TenantOrm } from '../../tenancy/infraestrutura/tenant.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { ProfissionalGoogleConexaoOrm } from '../infraestrutura/profissional-google-conexao.orm';
import { limparGoogleDaFichaEliminada } from './escrita-google';
import { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import { ResultadoGoogleCalendar, ServicoGoogleCalendar } from './servico-google-calendar';

const TENANTS_POR_PAGINA = 100;
/** Por clínica e rodada; o que sobrar vai na próxima. */
const TAREFAS_POR_RODADA = 100;
const MINUTO_MS = 60_000;
/** Uma criação enviada pouco antes da eliminação ainda pode estar chegando ao Google (mesma janela da R4-709-54). */
const ESPERA_INICIAL_MS = 10 * MINUTO_MS;
/** Quem reservou e caiu devolve a tarefa depois disto. */
const RESERVA_MS = 30 * MINUTO_MS;
/** Espera depois da 1ª, 2ª... falha. A falha seguinte à última bloqueia a tarefa. */
const ESPERAS_HORAS = [1, 4, 16, 24, 24, 24, 24];

/** Conexão mais nova que a consulta menos esta folga não prova nada: os relógios do servidor e do banco podem diferir. */
const FOLGA_RELOGIO_MS = MINUTO_MS;

type MotivoBloqueio = 'sem_conexao' | 'google_desconectado' | 'conexao_trocada' | 'ficha_nao_eliminada' | 'falha_google_calendar';
type Desfecho = 'apagado' | 'falha' | { bloqueio: MotivoBloqueio };
interface Tarefa { id: string; consultaId: string; tentativas: number; reserva: string }

/** Só contadores: nada identifica clínica, ficha, consulta ou evento. */
export interface ResultadoRemocoesGoogle {
  clinicas: number;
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
 * Sem prova de que o evento não existe, a tarefa fica bloqueada para uma pessoa conferir (R4-779-01).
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
    await this.processar(new Date());
  }

  async processar(agora: Date): Promise<ResultadoRemocoesGoogle> {
    const r: ResultadoRemocoesGoogle = { clinicas: 0, apagados: 0, adiados: 0, bloqueados: 0, comErro: 0, completa: false };
    try {
      let cursor: string | undefined;
      do {
        const tenants = await this.fonteDados.getRepository(TenantOrm).find({
          select: { id: true }, where: cursor ? { id: MoreThan(cursor) } : {}, order: { id: 'ASC' }, take: TENANTS_POR_PAGINA
        });
        for (const { id } of tenants) await this.processarTenant(id, agora, r);
        cursor = tenants.length === TENANTS_POR_PAGINA ? tenants[tenants.length - 1].id : undefined;
      } while (cursor);
      r.completa = r.comErro === 0;
    } catch {
      // Falha ao listar clínicas: a rodada fica incompleta e é informada abaixo.
    }
    const resumo = `clinicas: ${r.clinicas}, apagados: ${r.apagados}, adiados: ${r.adiados}, bloqueados: ${r.bloqueados}, com erro: ${r.comErro}`;
    if (!r.completa) this.logger.error(`Remocao de eventos do Google incompleta (${resumo}).`);
    else if (r.apagados || r.adiados || r.bloqueados) this.logger.log(`Remocao de eventos do Google concluida (${resumo}).`);
    return r;
  }

  private async processarTenant(tenantId: string, agora: Date, r: ResultadoRemocoesGoogle): Promise<void> {
    r.clinicas += 1;
    try {
      await this.executorTenant.executar(tenantId, (g) => liberarReconectadas(g, tenantId, agora));
      for (let i = 0; i < TAREFAS_POR_RODADA; i += 1) {
        const tarefa = await this.executorTenant.executar(tenantId, (g) => reservar(g, tenantId, agora));
        if (!tarefa) return;
        try {
          const desfecho = await this.apagarEvento(tenantId, tarefa.consultaId).catch((): Desfecho => 'falha');
          const gravado = await this.executorTenant.executar(tenantId, (g) => this.registrar(g, tenantId, tarefa, desfecho, agora));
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

  private async apagarEvento(tenantId: string, consultaId: string): Promise<Desfecho> {
    // Uma leitura só: a conexão que fornece a credencial é a mesma que decide se a ausência vale como prova (R4-779-02).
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
    // DELETED é terminal: conferir uma vez, antes da chamada, basta.
    if (!eliminada) return { bloqueio: 'ficha_nao_eliminada' };

    if (conexao?.desconectadoEm) return { bloqueio: 'google_desconectado' };
    if (!conexao && !agendaCompartilhada()) return { bloqueio: 'sem_conexao' };
    const credenciais = conexao ? this.conexoes.credenciaisDaConexao(conexao) : undefined;
    if (conexao && !credenciais) return 'falha';
    if (consulta.googleCalendarId && consulta.googleEventId) {
      const cancelado = await this.google.cancelarEvento({
        calendarId: consulta.googleCalendarId, eventId: consulta.googleEventId, credenciais, notificarConvidados: false
      });
      return cancelado.sincronizado ? 'apagado' : 'falha';
    }
    // Nenhum evento da consulta existe antes dela: a lista a partir da criação cobre todos.
    const conferido = await this.google.cancelarEventoDaConsultaSemVinculo({
      consultaId, credenciais, envioIncertoDesde: consulta.criadoEm.toISOString(), decidirAvisoNoEnvio: async () => 'silencioso'
    });
    if (conferido.sincronizado) return 'apagado';
    if (!conferido.conferidoNoGoogle) return 'falha';
    if (!conferido.eventoNaoEncontrado || conexaoAnterior(consulta, conexao)) return 'apagado';
    return { bloqueio: conexao ? 'conexao_trocada' : 'sem_conexao' };
  }

  /** R4-779-03: só grava quem ainda tem a reserva. Devolve o que contar depois do commit. */
  private async registrar(
    g: EntityManager, tenantId: string, tarefa: Tarefa, desfecho: Desfecho, agora: Date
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
      update agenda_remocoes_google set estado = $4, ultimo_erro = $5, proxima_tentativa_em = $6, atualizado_em = $7, reserva = null
      where tenant_id = $1 and id = $2 and reserva = $3`,
    [tenantId, tarefa.id, tarefa.reserva, espera ? 'pendente' : 'bloqueada', erro, new Date(agora.getTime() + (espera ?? 0) * 60 * MINUTO_MS), agora]);
    if (!gravou) return undefined;
    return espera ? 'adiados' : 'bloqueados';
  }
}

/** O profissional conectou o Google depois do bloqueio: tenta de novo, do começo. */
async function liberarReconectadas(g: EntityManager, tenantId: string, agora: Date): Promise<void> {
  await g.query(`update agenda_remocoes_google t set estado = 'pendente', tentativas = 0, proxima_tentativa_em = $2, atualizado_em = $2
    from agenda_consultas c join profissionais_google_conexao x on x.tenant_id = c.tenant_id and x.profissional_id = c.profissional_id
    where t.tenant_id = $1 and t.estado = 'bloqueada' and c.tenant_id = t.tenant_id and c.id = t.consulta_id
      and x.desconectado_em is null and x.conectado_em > t.atualizado_em`, [tenantId, agora]);
}

/** Uma por vez, para a reserva não vencer esperando as anteriores. */
async function reservar(g: EntityManager, tenantId: string, agora: Date): Promise<Tarefa | undefined> {
  const [linhas] = await g.query<[Tarefa[], number]>(`
    update agenda_remocoes_google set tentativas = tentativas + 1, proxima_tentativa_em = $3, atualizado_em = $2, reserva = gen_random_uuid()
    where id = (select id from agenda_remocoes_google
      where tenant_id = $1 and estado = 'pendente' and proxima_tentativa_em <= $2 and criado_em <= $4
      order by proxima_tentativa_em, id limit 1 for update skip locked)
    returning id, consulta_id as "consultaId", tentativas, reserva`,
  [tenantId, agora, new Date(agora.getTime() + RESERVA_MS), new Date(agora.getTime() - ESPERA_INICIAL_MS)]);
  return linhas[0];
}

/** Agenda compartilhada antiga (`GOOGLE_CALENDAR_REFRESH_TOKEN`): usada por quem não tem conexão própria. */
function agendaCompartilhada(): boolean {
  return Boolean(process.env.GOOGLE_CALENDAR_REFRESH_TOKEN?.trim());
}

/**
 * Não achar o evento só prova que ele não existe se a consulta nasceu já com esta conexão. Conta trocada, primeira conexão
 * depois da consulta ou agenda compartilhada: ele pode estar em outra conta, e a configuração de hoje não diz qual foi usada.
 */
function conexaoAnterior(consulta: AgendaConsultaOrm, conexao: ProfissionalGoogleConexaoOrm | null): boolean {
  return conexao !== null && conexao.conectadoEm.getTime() <= consulta.criadoEm.getTime() - FOLGA_RELOGIO_MS;
}
