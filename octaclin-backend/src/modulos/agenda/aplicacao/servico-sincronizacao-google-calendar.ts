import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager, In, IsNull, Not } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { ServicoExclusaoProcessador } from '../../../infraestrutura/processamento/servico-exclusao-processador';
import { AgendaBloqueioExternoOrm } from '../infraestrutura/agenda-bloqueio-externo.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { GoogleCanalWatchOrm } from '../infraestrutura/google-canal-watch.orm';
import { ProfissionalGoogleConexaoOrm } from '../infraestrutura/profissional-google-conexao.orm';
import { ServicoAgenda, STATUS_CONSULTA_TERMINAIS } from './servico-agenda';
import { marcarInicioDaConferencia, observarEventoGoogle, tirarDestinoGoogle } from './escrita-google';
import { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import {
  CredenciaisGoogleCalendar,
  EventoGoogleAlterado,
  JanelaSincronizacaoGoogleCalendar,
  ServicoGoogleCalendar,
  identificadorEventoGoogleDaConsulta,
  marcaDestinoGoogle,
  SyncTokenExpiradoError,
  TokenRevogadoError
} from './servico-google-calendar';

export const FILA_SINCRONIZACAO_GOOGLE = 'sincronizacao-google-calendar';

/** Formato do id determinístico que o OctaClin dá ao evento da consulta (`identificadorEventoGoogleDaConsulta`). */
const FORMATO_ID_EVENTO_CONSULTA = /^octaclin[0-9a-f]{64}$/;

@Injectable()
export class ServicoSincronizacaoGoogleCalendar {
  private readonly logger = new Logger(ServicoSincronizacaoGoogleCalendar.name);
  /** Uma leitura por rodada: cada rodada lê a conexão de novo e tem o próprio objeto de credenciais. */
  private readonly agendaDaRodada = new WeakMap<CredenciaisGoogleCalendar, string>();

  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant,
    private readonly servicoConexao: ServicoConexaoGoogleCalendar,
    private readonly googleCalendar: ServicoGoogleCalendar,
    private readonly servicoAgenda: ServicoAgenda,
    private readonly exclusaoProcessador?: ServicoExclusaoProcessador
  ) {}

  async processarNotificacao(canalWatchId: string, tenantId: string): Promise<void> {
    const canal = await this.executorTenant.executar(tenantId, (gerenciador) =>
      gerenciador.getRepository(GoogleCanalWatchOrm).findOne({ where: { canalWatchId, tenantId } })
    );
    if (!canal) {
      this.logger.warn(`Notificacao recebida para canal desconhecido/ja desconectado: ${canalWatchId}`);
      return;
    }

    await this.reconciliar(canal.tenantId, canal.profissionalId);
  }

  async reconciliar(tenantId: string, profissionalId: string): Promise<void> {
    if (!this.exclusaoProcessador) return this.reconciliarComExclusao(tenantId, profissionalId);
    await this.exclusaoProcessador.executar(tenantId, `google-sync:${profissionalId}`, () =>
      this.reconciliarComExclusao(tenantId, profissionalId)
    );
  }

  async reconciliarComExclusao(tenantId: string, profissionalId: string): Promise<void> {
    const credenciais = await this.servicoConexao.obterConexaoAtiva(tenantId, profissionalId);
    if (!credenciais) return;

    const syncToken = await this.obterSyncTokenArmazenado(tenantId, profissionalId);
    // R4-779-11: antes de perguntar ao Google. O evento visto ativo depois disto vence um aviso de exclusão desta lista.
    const inicio = await this.executorTenant.executar(tenantId, marcarInicioDaConferencia);

    let resultado: {
      eventos: EventoGoogleAlterado[];
      proximoSyncToken?: string;
      janelaInicial?: JanelaSincronizacaoGoogleCalendar;
    };
    let houveFalha = false;
    // R4-779-11: o ativo é gravado página a página, porque a seguinte pode falhar. O resto espera a lista inteira.
    const aoLerPagina = async (pagina: EventoGoogleAlterado[]) => {
      for (const evento of pagina) {
        try {
          await this.registrarVistoAtivo(tenantId, profissionalId, evento, credenciais);
        } catch (erro) {
          houveFalha = true;
          this.logger.warn(
            `Falha ao registrar evento Google ${evento.id} visto na reconciliacao: ${erro instanceof Error ? erro.message : 'erro desconhecido'}`
          );
        }
      }
    };
    try {
      resultado = await this.googleCalendar.listarEventosAlterados(credenciais, syncToken, aoLerPagina);
    } catch (erro) {
      if (erro instanceof TokenRevogadoError) {
        this.logger.warn(`Refresh token revogado para profissional ${profissionalId}; desconectando integracao Google Agenda.`);
        await this.servicoConexao.desconectar(tenantId, profissionalId);
        return;
      }
      if (!(erro instanceof SyncTokenExpiradoError)) throw erro;
      this.logger.warn(`Sync token expirado para profissional ${profissionalId}; refazendo sincronizacao completa.`);
      await this.armazenarSyncTokenEResetarFalhas(tenantId, profissionalId, undefined);
      resultado = await this.googleCalendar.listarEventosAlterados(credenciais, undefined, aoLerPagina);
    }

    const { eventos, proximoSyncToken, janelaInicial } = resultado;

    for (const evento of eventos) {
      try {
        await this.aplicarEvento(tenantId, profissionalId, evento, credenciais, inicio);
      } catch (erro) {
        houveFalha = true;
        this.logger.warn(
          `Falha ao aplicar evento Google ${evento.id} durante reconciliacao: ${erro instanceof Error ? erro.message : 'erro desconhecido'}`
        );
      }
    }

    if (proximoSyncToken) {
      if (!houveFalha) {
        if (janelaInicial) await this.removerBloqueiosForaDaJanela(tenantId, profissionalId, janelaInicial);
        await this.armazenarSyncTokenEResetarFalhas(tenantId, profissionalId, proximoSyncToken);
      } else {
        const falhas = await this.incrementarFalhasConsecutivas(tenantId, profissionalId);
        this.logger.error(
          `Profissional ${profissionalId}: ${falhas} falha(s) consecutiva(s) ao aplicar eventos da Google Agenda; sync token preservado para permitir nova tentativa sem perder alteracoes.`
        );
      }
    }
  }

  private async removerBloqueiosForaDaJanela(
    tenantId: string,
    profissionalId: string,
    janela: JanelaSincronizacaoGoogleCalendar
  ): Promise<void> {
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      await gerenciador
        .getRepository(AgendaBloqueioExternoOrm)
        .createQueryBuilder()
        .delete()
        .where('tenant_id = :tenantId', { tenantId })
        .andWhere('profissional_id = :profissionalId', { profissionalId })
        .andWhere('(fim_em <= :inicioEm OR inicio_em >= :fimEm)', {
          inicioEm: janela.inicioEm,
          fimEm: janela.fimEm
        })
        .execute();
    });
  }

  private async obterSyncTokenArmazenado(tenantId: string, profissionalId: string): Promise<string | undefined> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const conexao = await gerenciador
        .getRepository(ProfissionalGoogleConexaoOrm)
        .findOne({ where: { tenantId, profissionalId } });
      return conexao?.ultimoSyncToken;
    });
  }

  private async armazenarSyncTokenEResetarFalhas(tenantId: string, profissionalId: string, syncToken: string | undefined): Promise<void> {
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(ProfissionalGoogleConexaoOrm);
      const conexao = await repositorio.findOne({ where: { tenantId, profissionalId } });
      if (!conexao) return;
      conexao.ultimoSyncToken = syncToken;
      conexao.falhasConsecutivasSincronizacao = 0;
      await repositorio.save(conexao);
    });
  }

  private async incrementarFalhasConsecutivas(tenantId: string, profissionalId: string): Promise<number> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(ProfissionalGoogleConexaoOrm);
      const conexao = await repositorio.findOne({ where: { tenantId, profissionalId } });
      if (!conexao) return 0;
      conexao.falhasConsecutivasSincronizacao = (conexao.falhasConsecutivasSincronizacao ?? 0) + 1;
      await repositorio.save(conexao);
      return conexao.falhasConsecutivasSincronizacao;
    });
  }

  private async aplicarEvento(
    tenantId: string,
    profissionalId: string,
    evento: { id: string; status: string; octaclinConsultaId?: string; inicioEm?: Date; fimEm?: Date },
    credenciais: CredenciaisGoogleCalendar,
    inicio: string
  ): Promise<void> {
    if (evento.octaclinConsultaId) {
      await this.aplicarEventoDeConsulta(tenantId, profissionalId, evento, credenciais, inicio);
      return;
    }
    // R4-691-16: o Google pode devolver o evento excluído só com id e status, sem as propriedades privadas.
    // Antes de tratá-lo como bloqueio externo, procura a consulta deste profissional que ele representa.
    if (evento.status === 'cancelled') {
      const consultaId = await this.consultaDoCancelamentoSemMarcador(tenantId, profissionalId, evento.id);
      if (consultaId) {
        await this.aplicarEventoDeConsulta(tenantId, profissionalId, { ...evento, octaclinConsultaId: consultaId }, credenciais, inicio);
        return;
      }
    }
    await this.aplicarBloqueioExterno(tenantId, profissionalId, evento);
  }

  /**
   * R4-691-16: correlação inequívoca de um cancelamento sem marcador com uma consulta do mesmo tenant e profissional:
   * 1. consulta já vinculada a este id de evento;
   * 2. senão, só para id no formato do OctaClin, consulta aberta e sem vínculo cujo id determinístico é este
   *    (sha256 do id da consulta; não há colisão prática). A busca fica restrita às consultas abertas sem vínculo
   *    do profissional, e só roda para eventos cancelados com esse formato.
   */
  private async consultaDoCancelamentoSemMarcador(
    tenantId: string,
    profissionalId: string,
    eventoId: string
  ): Promise<string | undefined> {
    // R4-691-19: as duas possibilidades numa única consulta (um snapshot). Com duas leituras, um vínculo confirmado
    // entre elas fazia o evento escapar das duas e cair no fluxo de bloqueio externo.
    const deterministico = FORMATO_ID_EVENTO_CONSULTA.test(eventoId);
    const candidatas = await this.executorTenant.executar(tenantId, (gerenciador) =>
      gerenciador.getRepository(AgendaConsultaOrm).find({
        select: { id: true, googleEventId: true },
        where: [
          { tenantId, profissionalId, googleEventId: eventoId },
          ...(deterministico
            ? [{ tenantId, profissionalId, googleEventId: IsNull(), status: Not(In(STATUS_CONSULTA_TERMINAIS)) }]
            : [])
        ]
      })
    );
    const vinculada = candidatas.find((consulta) => consulta.googleEventId === eventoId);
    if (vinculada) return vinculada.id;
    return candidatas.find(
      (consulta) => !consulta.googleEventId && identificadorEventoGoogleDaConsulta(consulta.id) === eventoId
    )?.id;
  }

  private async aplicarEventoDeConsulta(
    tenantId: string,
    profissionalId: string,
    evento: { id: string; status: string; octaclinConsultaId?: string; inicioEm?: Date; fimEm?: Date },
    credenciais: CredenciaisGoogleCalendar,
    inicio: string
  ): Promise<void> {
    const consultaId = evento.octaclinConsultaId as string;
    const excluido = evento.status === 'cancelled';
    const destino = await this.agendaDoEvento(consultaId, evento.id, credenciais);
    if (excluido && destino) await this.registrarExcluido(tenantId, profissionalId, consultaId, destino, inicio);
    if (!(await this.vinculoPermiteAplicar(tenantId, profissionalId, consultaId, evento, credenciais.calendarId, destino))) return;
    if (excluido) {
      await this.servicoAgenda.cancelarConsultaComoSistema(
        tenantId,
        consultaId,
        { motivo: 'Cancelado direto na Google Agenda.' },
        profissionalId,
        evento.id
      );
      return;
    }
    // R4-691-43 / R4-709 (decisão do proprietário, 2026-12-15): no evento de uma consulta, o OctaClin é a fonte do
    // horário. A alteração de horário feita no Google não é importada (o vínculo acima ainda é adotado); ela vale
    // até a próxima escrita do OctaClin no evento. Assim a importação nunca reaplica um retrato anterior a uma
    // remarcação do OctaClin (eco, resposta perdida ou criação ainda em curso).
  }

  /** Só a lista de destinos muda; a consulta precisa ser deste profissional. */
  private async registrarExcluido(tenantId: string, profissionalId: string, consultaId: string, destino: string, inicio: string): Promise<void> {
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const propria = await gerenciador.getRepository(AgendaConsultaOrm).existsBy({ id: consultaId, tenantId, profissionalId });
      if (propria) await tirarDestinoGoogle(gerenciador, tenantId, consultaId, destino, inicio);
    });
  }

  /**
   * R4-779-11: adotado ou não, com qualquer ficha ou situação, o evento ativo põe a agenda na lista. O marcador pode ter sido
   * apagado ou trocado por fora: quem diz de qual consulta ele é, entre as deste profissional, é o id do evento.
   */
  private async registrarVistoAtivo(
    tenantId: string, profissionalId: string, evento: EventoGoogleAlterado, credenciais: CredenciaisGoogleCalendar
  ): Promise<void> {
    if (evento.status === 'cancelled' || !FORMATO_ID_EVENTO_CONSULTA.test(evento.id)) return;
    const marcada = evento.octaclinConsultaId;
    const consultas = (gerenciador: EntityManager) => gerenciador.getRepository(AgendaConsultaOrm);
    const consultaId = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      if (marcada && identificadorEventoGoogleDaConsulta(marcada) === evento.id) {
        return (await consultas(gerenciador).existsBy({ id: marcada, tenantId, profissionalId })) ? marcada : undefined;
      }
      const dona = await consultas(gerenciador).createQueryBuilder('c').select('c.id', 'id')
        .where('c.tenantId = :tenantId and c.profissionalId = :profissionalId', { tenantId, profissionalId })
        .andWhere(`'octaclin' || encode(sha256(convert_to(c.id::text, 'UTF8')), 'hex') = :eventoId`, { eventoId: evento.id })
        .getRawOne<{ id: string }>();
      return dona?.id;
    });
    if (!consultaId) return;
    const destino = await this.agendaDoEvento(consultaId, evento.id, credenciais);
    await this.executorTenant.executar(tenantId, (gerenciador) => observarEventoGoogle(gerenciador, tenantId, consultaId, destino ?? null));
  }

  /** R4-779-01: em qual agenda o Google mostrou o evento. Sem identificar, o excluído não tira nada e o ativo deixa a lista incompleta. */
  private async agendaDoEvento(consultaId: string, eventoId: string, credenciais: CredenciaisGoogleCalendar): Promise<string | undefined> {
    if (eventoId !== identificadorEventoGoogleDaConsulta(consultaId)) return undefined;
    try {
      const agenda = this.agendaDaRodada.get(credenciais) ?? await this.googleCalendar.lerAgenda(credenciais);
      this.agendaDaRodada.set(credenciais, agenda);
      return marcaDestinoGoogle(consultaId, agenda);
    } catch {
      return undefined;
    }
  }

  /**
   * CV-02b lote 2 (R4-691-13/14): evento de consulta deste profissional cujo id ainda não está gravado na consulta.
   * Acontece quando a ficha deixou de aceitar escrita durante a criação (R4-691-10) ou quando a importação chega
   * antes do commit do vínculo da criação ou do 409 + GET. Descartar a alteração perderia uma edição legítima
   * (o token avança); falhar prenderia o token em laço.
   * - Só o evento que o próprio OctaClin criou para essa consulta (id determinístico) é adotado. A adoção trava
   *   ficha → consulta e só grava o vínculo se a ficha aceitar a finalidade (remarcar: escrita; cancelado:
   *   cancelamento). Adotado, o cancelamento é aplicado na mesma rodada pelas guardas existentes; a alteração de
   *   horário não é importada (R4-709: o OctaClin é a fonte do horário), só o vínculo fica gravado.
   * - Ficha bloqueada para a finalidade: nada é aplicado, como num evento já vinculado; o token avança.
   * - Id que não é o da consulta: ignorado, sem gravar. Consulta fora do escopo ou vinculada a outro id: o
   *   cancelamento segue para a rejeição existente (falha, token preservado); a alteração de horário é ignorada.
   */
  private async vinculoPermiteAplicar(
    tenantId: string,
    profissionalId: string,
    consultaId: string,
    evento: { id: string; status: string; htmlLink?: string },
    calendarId: string,
    destino?: string
  ): Promise<boolean> {
    const consulta = await this.executorTenant.executar(tenantId, (gerenciador) =>
      gerenciador.getRepository(AgendaConsultaOrm).findOne({
        select: { id: true, googleEventId: true, status: true },
        where: { id: consultaId, tenantId, profissionalId }
      })
    );
    if (!consulta) return true;
    // R4-691-17: consulta encerrada não aceita remarcação; o evento ainda ativo é inaplicável (sem vínculo novo e
    // sem falha que prenderia o token). O cancelamento de consulta vinculada segue o fluxo idempotente.
    const encerrada = STATUS_CONSULTA_TERMINAIS.includes(consulta.status);
    if (encerrada && evento.status !== 'cancelled') return false;
    if (consulta.googleEventId) return true;
    if (encerrada) return false;
    if (evento.id !== identificadorEventoGoogleDaConsulta(consultaId)) return false;
    return this.servicoAgenda.adotarEventoGoogleComoSistema(
      tenantId,
      consultaId,
      profissionalId,
      evento.id,
      calendarId,
      evento.status === 'cancelled' ? 'cancelamento' : 'escrita',
      evento.htmlLink,
      destino
    );
  }

  private async aplicarBloqueioExterno(
    tenantId: string,
    profissionalId: string,
    evento: { id: string; status: string; inicioEm?: Date; fimEm?: Date }
  ): Promise<void> {
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(AgendaBloqueioExternoOrm);
      const existente = await repositorio.findOne({ where: { tenantId, profissionalId, googleEventId: evento.id } });

      if (evento.status === 'cancelled' || !evento.inicioEm || !evento.fimEm) {
        if (existente) await repositorio.delete({ id: existente.id });
        return;
      }

      const dados = { tenantId, profissionalId, googleEventId: evento.id, inicioEm: evento.inicioEm, fimEm: evento.fimEm };
      await repositorio.save(existente ? { ...existente, ...dados } : repositorio.create(dados));
    });
  }
}
