import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Job } from 'bullmq';
import { EntityManager, FindOptionsWhere, In, IsNull, MoreThanOrEqual } from 'typeorm';
import { SEM_EVIDENCIA_DE_PROVEDOR } from './evidencia-provedor';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { OPCOES_WORKER_BULLMQ } from '../../../infraestrutura/processamento/opcoes-worker-bullmq';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { lerReagendamentoAposFalta, prazoReagendamentoVencido } from '../../agenda/dominio/reagendamento-apos-falta';
import { avisoConsultaVigente, contatoSegueFicha, lembreteAtual, lerAvisoConsulta, tipoAvisoConsultaLegado } from '../../agenda/dominio/aviso-consulta';
import { revisaoTemplateMensagem } from '../dominio/revisao-mensagem';
import { OcorrenciaFollowupAgendaOrm } from '../../agenda/infraestrutura/ocorrencia-followup-agenda.orm';
import { PoliticaFollowupAgendaOrm } from '../../agenda/infraestrutura/politica-followup-agenda.orm';
import { canalAutorizado, canalPermitido, dentroHorarioPermitido, interpretarPreferenciasComunicacao, normalizarDestino, preferenciasComunicacaoPadrao } from '../dominio/preferencias-comunicacao';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { fichaAceitaEscrita } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { registrarNotificacao } from '../../notificacoes/aplicacao/registrar-notificacao';
import { FILA_NOTIFICACOES } from './servico-comunicacoes';
import { AdaptadorEmailSmtp } from '../infraestrutura/adaptadores/adaptador-email-smtp';
import { AdaptadorNotificacao, FalhaSemEnvio } from '../infraestrutura/adaptadores/adaptador-notificacao';
import { AdaptadorPushPlaceholder } from '../infraestrutura/adaptadores/adaptador-push-placeholder';
import { AdaptadorWhatsAppMeta } from '../infraestrutura/adaptadores/adaptador-whatsapp-meta';
import { ResultadoEnvioNotificacao } from '../dominio/canal-notificacao';
import { CanalNotificacaoOrm } from '../infraestrutura/canal-notificacao.orm';
import { MensagemNotificacaoOrm } from '../infraestrutura/mensagem-notificacao.orm';
import { TemplateMensagemOrm } from '../infraestrutura/template-mensagem.orm';
import { lerPayloadMensagem } from './cripto-conteudo-mensagem';
import { explicitosPendentesDoAviso, TAMANHO_PAGINA_EXPLICITOS, ultimaSaidaAvisoConsulta } from './saida-aviso-consulta';
import { EVENTO_RETORNO } from '../dominio/politica-retorno';
import { validarOrigemLembreteAcompanhamento, OrigemLembreteAcompanhamento } from './validar-origem-lembrete-acompanhamento';

interface JobEnvioNotificacao {
  tenantId: string;
  mensagemId: string;
}

interface OpcoesProcessamentoNotificacao {
  propagarErro?: boolean;
  /** R4-703-10: só o job do BullMQ informa; reivindicar `falhou` passa a exigir `reenvioExplicito`. Para aviso da agenda, sempre vale (R4-788-16). */
  falhaExigeAutorizacao?: boolean;
  /** R4-788-12: recuperação automática. Só reivindica `pendente` sem tentativa externa; reenvio já usado não autoriza outro. */
  somenteSemTentativa?: boolean;
}

/**
 * R4-788-19: tentativa de um aviso da agenda já gravada no banco, antes de o provedor ser chamado. `antes` é o que volta para a
 * linha quando se prova que nada saiu.
 */
interface ReservaDeAviso {
  em: Date;
  antes: Pick<MensagemNotificacaoOrm, 'status' | 'reenvioExplicito'> & { tentativaExternaEm: Date | null };
}

/** O que se sabe do provedor numa tentativa reservada. `incerto`: ele foi chamado e não respondeu. */
type DesfechoDoProvedor = 'nada_saiu' | 'incerto' | { resultado: ResultadoEnvioNotificacao };

export const ERRO_ENTREGA_INCERTA = 'Entrega não confirmada; pode ter chegado.';

const EVENTO_LEMBRETE_CONSULTA = 'agenda.consulta.lembrete';

/** Fluxos ligados a consulta que já validam a origem por conta própria (inclusive conteúdo ilegível). */
const EVENTOS_CONSULTA_COM_VALIDACAO_PROPRIA: string[] = ['agenda.consulta.followup', 'agenda.consulta.reagendamento_proativo', EVENTO_RETORNO];

@Injectable()
@Processor(FILA_NOTIFICACOES, OPCOES_WORKER_BULLMQ)
export class ProcessadorNotificacoes extends WorkerHost {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly whatsapp: AdaptadorWhatsAppMeta,
    private readonly email: AdaptadorEmailSmtp,
    private readonly push: AdaptadorPushPlaceholder,
    private readonly criptografia: CriptografiaDadosSensiveis
  ) {
    super();
  }

  async process(job: Job<JobEnvioNotificacao>): Promise<void> {
    // R4-703-10: na primeira execução do job (inclusive depois de `retry` com as tentativas zeradas), uma mensagem
    // em `falhou` só é reivindicada com autorização explícita ou sem tentativa externa registrada (R4-703-12). A falha pode ter tido tentativa externa ambígua;
    // um job retomado para um pendente (recuperação) ou um retry tardio não a reenvia. As novas tentativas do
    // próprio job (`attemptsMade` > 0) continuam como antes, menos para o aviso da agenda (R4-788-16).
    await this.processarMensagem(job.data.tenantId, job.data.mensagemId, {
      falhaExigeAutorizacao: !(job.attemptsMade > 0)
    });
  }

  async processarMensagem(
    tenantId: string,
    mensagemId: string,
    opcoes: OpcoesProcessamentoNotificacao = {}
  ): Promise<void> {
    let erroProcessamento: unknown;

    // A reserva de contatos automaticos precisa estar COMMITADA antes do adaptador.
    // Se o processo morrer apos a chamada externa, a proxima rodada nao reenvia.
    let avisoDaAgenda = false;
    const reservaFollowup = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repo = gerenciador.getRepository(MensagemNotificacaoOrm);
      const atual = await repo.findOne({ where: { id: mensagemId, tenantId } });
      avisoDaAgenda = Boolean(atual?.avisoConsultaId);
      const lembreteAcompanhamento = atual?.chaveIdempotencia?.startsWith('plano-acompanhamento:') ||
        atual?.chaveIdempotencia?.startsWith('tarefa-acompanhamento:');
      if (!lembreteAcompanhamento && !['agenda.consulta.followup', 'agenda.consulta.reagendamento_proativo', EVENTO_RETORNO].includes(String(atual?.payload?.evento))) return 'legado' as const;
      if (!atual || atual.status !== 'pendente') return 'ignorar' as const;
      const reivindicacao = await repo.update({ id: mensagemId, tenantId, status: 'pendente' }, { status: 'processando', tentativaExternaEm: new Date() });
      return reivindicacao.affected ? 'reservado' as const : 'ignorar' as const;
    });
    if (reservaFollowup === 'ignorar') return;

    // R4-788-19: o aviso da agenda passa por aqui duas vezes, em duas transações. A primeira confere tudo e grava a tentativa e o
    // consumo da autorização; a segunda trava e confere tudo de novo, e só então chama o provedor. Se o banco cair depois da
    // chamada, a linha continua reservada, e nenhuma repetição automática a pega.
    let desfecho: DesfechoDoProvedor = 'nada_saiu';
    const etapa = (reserva?: ReservaDeAviso) => this.executorTenant.executar(tenantId, async (gerenciador): Promise<ReservaDeAviso | undefined> => {
      const repositorioMensagens = gerenciador.getRepository(MensagemNotificacaoOrm);
      let statusAnterior: MensagemNotificacaoOrm['status'] = 'pendente';
      if (reservaFollowup === 'legado' && !reserva) {
        // R4-703-10: cada UPDATE é condicional e atômico no banco; sem autorização, `falhou` só é reivindicada
        // quando a falha foi anterior ao provedor. R4-703-12: `tentativa_externa_em` é gravada imediatamente antes do
        // adaptador (R4-691-38) e preservada na falha; nula prova que nenhuma tentativa chegou ao provedor (ex.:
        // fallback direto da outbox que falhou antes e um job novo depois que o Redis voltou).
        // R4-788-16: o aviso da agenda segue essa regra em todo caminho, inclusive nas novas tentativas do mesmo job e da
        // outbox. A autorização de um reenvio vale para uma tentativa: é consumida na reserva.
        const falhaReivindicada = async (filtro: FindOptionsWhere<MensagemNotificacaoOrm>) => {
          const { affected } = await repositorioMensagens.update({ id: mensagemId, tenantId, status: 'falhou', ...filtro }, { status: 'processando' });
          if (affected) statusAnterior = 'falhou';
          return affected;
        };
        const reivindicacao = opcoes.somenteSemTentativa
          ? (await repositorioMensagens.update(
            { id: mensagemId, tenantId, status: 'pendente', tentativaExternaEm: IsNull() },
            { status: 'processando' }
          )).affected
          : opcoes.falhaExigeAutorizacao || avisoDaAgenda
          ? (await repositorioMensagens.update({ id: mensagemId, tenantId, status: 'pendente' }, { status: 'processando' })).affected ||
            (await falhaReivindicada({ reenvioExplicito: true })) || (await falhaReivindicada(SEM_EVIDENCIA_DE_PROVEDOR))
          : (await repositorioMensagens.update(
            { id: mensagemId, tenantId, status: In(['pendente', 'falhou']) },
            { status: 'processando' }
          )).affected;
        if (!reivindicacao) return undefined;
      }

      // CV-03 D6: a trava vale até o commit. No fluxo com reserva própria a reivindicação foi em outra transação, e
      // o `save` abaixo devolveria ao banco o conteúdo eliminado nesse intervalo.
      const mensagem = await repositorioMensagens.findOne({
        where: { id: mensagemId, tenantId },
        lock: { mode: 'pessimistic_write' }
      });
      if (!mensagem) throw new NotFoundException('Mensagem de notificacao nao encontrada.');
      if (reserva) {
        // Entre as duas transações, a eliminação da ficha ou a rodada das reservas vencidas pode ter encerrado a mensagem.
        if (mensagem.status !== 'processando' || mensagem.tentativaExternaEm?.getTime() !== reserva.em.getTime()) return undefined;
        // Enquanto o provedor não é chamado, supressão e falha gravam a linha como ela era antes da reserva.
        Object.assign(mensagem, { tentativaExternaEm: reserva.antes.tentativaExternaEm, reenvioExplicito: reserva.antes.reenvioExplicito });
      }

      try {
        const canal = await gerenciador.getRepository(CanalNotificacaoOrm).findOneByOrFail({
          id: mensagem.canalId,
          tenantId
        });
        const template = await gerenciador.getRepository(TemplateMensagemOrm).findOneByOrFail({
          id: mensagem.templateId,
          tenantId
        });
        if (canal.tipo === 'whatsapp' && !template.aprovado) {
          throw new Error('Template WhatsApp nao aprovado para envio.');
        }
        const payload = lerPayloadMensagem(mensagem, this.criptografia);
        // CV-02a (R4-684-12): a mensagem e o evento da outbox são gravados juntos, então uma mensagem
        // de paciente pode chegar aqui depois que a ficha entrou em eliminação. A ficha é relida antes
        // de qualquer envio; fora da allowlist de escrita, a mensagem é cancelada sem chamar o provedor.
        // Leitura sem lock: o adaptador roda nesta transação e um lock na ficha seguraria a eliminação
        // durante a chamada externa. A janela entre esta leitura e o envio fica aceita até a CV-04.
        if (mensagem.pacienteId && !(await this.fichaAceitaEnvio(gerenciador, tenantId, mensagem.pacienteId))) {
          await this.cancelarPorFichaIndisponivel(gerenciador, tenantId, mensagem, payload);
          return undefined;
        }
        // R4-691-20: aviso de agendamento ou cancelamento gravado com a outbox pode chegar aqui (primeiro envio
        // ou nova tentativa) depois que a consulta mudou. A consulta é lida no mesmo tenant sob lock
        // compartilhado, como no follow-up: uma remarcação ou cancelamento concorrente espera este envio
        // terminar, e o aviso que não corresponde mais à consulta é cancelado sem chamar o provedor.
        const motivoAviso = await this.motivoSupressaoAvisoConsulta(gerenciador, tenantId, mensagem, template, payload);
        if (motivoAviso) {
          mensagem.status = 'cancelado';
          mensagem.erro = motivoAviso;
          await repositorioMensagens.save(mensagem);
          return undefined;
        }
        // R4-691-45: a leitura da consulta sob lock compartilhado pode esperar uma remarcação ou um cancelamento;
        // nesse intervalo a ficha pode ter entrado em eliminação. Para o aviso da agenda, a ficha é relida depois
        // do lock e antes do provedor, ainda sem lock na ficha (o HTTP não pode segurar a eliminação).
        if (mensagem.pacienteId && lerAvisoConsulta(payload) &&
            !(await this.fichaAceitaEnvio(gerenciador, tenantId, mensagem.pacienteId))) {
          await this.cancelarPorFichaIndisponivel(gerenciador, tenantId, mensagem, payload);
          return undefined;
        }
        // R4-691-39 (rodada 23): uma entrega do mesmo aviso lógico pode terminar depois que o caminho automático
        // procurou e criou outro id. Os envios de aviso da mesma consulta e canal são serializados por lock
        // transacional (tomado depois do lock da consulta; só o worker o usa) e, já com o lock, a última saída
        // é relida. No automático, se ela é este mesmo aviso (chave cega igual) por outro id, entregue ou com
        // tentativa externa, a mensagem é cancelada sem chamar o provedor. O reenvio explícito espera o lock mas
        // sai: foi pedido por uma pessoa.
        //
        // Rodada 24: o automático também cede a uma solicitação explícita do mesmo aviso ainda na fila (ela sai de
        // qualquer forma). Depois do lock e das consultas de dedupe, a ficha é relida mais uma vez (explícito e
        // automático), imediatamente antes do provedor e ainda sem lock na ficha: a espera do lock pode durar o
        // envio de outro aviso, e a ficha pode ter entrado em eliminação nesse intervalo.
        let templateEnvio = template;
        if (reservaFollowup === 'legado') {
          const guarda = await this.guardaAvisoConsulta(gerenciador, tenantId, mensagem, canal, template, payload);
          if (guarda.tipo === 'ficha_indisponivel') {
            await this.cancelarPorFichaIndisponivel(gerenciador, tenantId, mensagem, payload);
            return undefined;
          }
          if (guarda.tipo === 'suprimir') {
            mensagem.status = 'cancelado';
            mensagem.erro = guarda.motivo;
            await repositorioMensagens.save(mensagem);
            return undefined;
          }
          templateEnvio = guarda.template;
        }
        if (mensagem.chaveIdempotencia?.startsWith('plano-acompanhamento:') ||
            mensagem.chaveIdempotencia?.startsWith('tarefa-acompanhamento:')) {
          const motivo = await this.motivoSupressaoAcompanhamento(gerenciador, tenantId, mensagem, canal, template, payload);
          if (motivo) {
            mensagem.status = 'cancelado';
            mensagem.erro = motivo;
            await repositorioMensagens.save(mensagem);
            return undefined;
          }
        }
        if (mensagem.payload.evento === 'agenda.consulta.followup') {
          const motivo = await this.motivoSupressaoFollowup(gerenciador, tenantId, mensagem, canal, payload);
          if (motivo) {
            mensagem.status = 'cancelado';
            mensagem.erro = motivo;
            await repositorioMensagens.save(mensagem);
            const ocorrenciaId = payload.followupOcorrenciaId;
            if (typeof ocorrenciaId === 'string') await gerenciador.getRepository(OcorrenciaFollowupAgendaOrm).update({ id: ocorrenciaId, tenantId }, { status: 'suprimida', motivo });
            return undefined;
          }
          if (typeof payload.followupOcorrenciaId === 'string') {
            await gerenciador.getRepository(OcorrenciaFollowupAgendaOrm).update({ id: payload.followupOcorrenciaId, tenantId }, { mensagemId: mensagem.id });
          }
        }
        if (mensagem.payload.evento === 'agenda.consulta.reagendamento_proativo') {
          const motivo = await this.motivoSupressaoReagendamento(gerenciador, tenantId, mensagem, canal, template, payload);
          if (motivo) {
            mensagem.status = 'cancelado';
            mensagem.erro = motivo;
            await repositorioMensagens.save(mensagem);
            return undefined;
          }
        }
        if (mensagem.payload.evento === EVENTO_LEMBRETE_CONSULTA && mensagem.chaveIdempotencia?.startsWith('agenda-followup:')) {
          const motivo = await this.motivoSupressaoLembrete(gerenciador, tenantId, mensagem, canal, payload);
          if (motivo) {
            mensagem.status = 'cancelado';
            mensagem.erro = motivo;
            await repositorioMensagens.save(mensagem);
            return undefined;
          }
        }
        if (mensagem.payload.evento === EVENTO_RETORNO) {
          const motivo = await this.motivoSupressaoRetorno(gerenciador, tenantId, mensagem, canal, template, payload);
          if (motivo) {
            mensagem.status = 'cancelado';
            mensagem.erro = motivo;
            await repositorioMensagens.save(mensagem);
            return undefined;
          }
        }
        const adaptador = this.obterAdaptador(canal.tipo);
        // R4-691-38: a tentativa externa fica gravada junto com o resultado (enviado ou falhou) e sobrevive a uma
        // supressão posterior (que só troca status e erro). A conferência da agenda usa a marca para não criar,
        // sem ação explícita, outro aviso para uma mensagem que pode ter chegado ao provedor. Os fluxos com
        // reserva própria (follow-up, retorno, acompanhamento) já gravam a marca ao reservar.
        const antesDaTentativa = { tentativaExternaEm: mensagem.tentativaExternaEm ?? null, reenvioExplicito: mensagem.reenvioExplicito };
        if (avisoDaAgenda && !reserva) {
          const em = new Date();
          await repositorioMensagens.update({ id: mensagem.id, tenantId }, { tentativaExternaEm: em, reenvioExplicito: false });
          return { em, antes: { ...antesDaTentativa, status: statusAnterior } };
        }
        if (reservaFollowup === 'legado') mensagem.tentativaExternaEm = reserva?.em ?? new Date();
        if (avisoDaAgenda) mensagem.reenvioExplicito = false;
        desfecho = 'incerto';
        // Payload remontado vai so para o adaptador; a entidade continua com o
        // conteudo cifrado a parte, entao o save abaixo nao o escreve em claro.
        const resultado = await adaptador.enviar({
          canal,
          template: templateEnvio,
          payload
        }).catch((erro: unknown) => {
          // R4-788-16: nada saiu; a tentativa não conta, e as repetições continuam permitidas.
          if (avisoDaAgenda && erro instanceof FalhaSemEnvio) {
            Object.assign(mensagem, antesDaTentativa);
            desfecho = 'nada_saiu';
          }
          throw erro;
        });
        desfecho = { resultado };

        mensagem.status = 'enviado';
        mensagem.enviadoEm = new Date();
        mensagem.payload = {
          ...mensagem.payload,
          resultadoEnvio: resultado
        };
        await repositorioMensagens.save(mensagem);
        if (mensagem.payload.evento === 'agenda.consulta.followup' && typeof payload.followupOcorrenciaId === 'string') {
          await gerenciador.getRepository(OcorrenciaFollowupAgendaOrm).update({ id: payload.followupOcorrenciaId, tenantId }, { status: 'enviada' });
        }
      } catch (erro) {
        mensagem.status = 'falhou';
        mensagem.erro = erro instanceof Error ? erro.message : 'Falha desconhecida no envio.';
        await repositorioMensagens.save(mensagem);
        if (mensagem.payload.evento === 'agenda.consulta.followup') {
          const payload = lerPayloadMensagem(mensagem, this.criptografia);
          if (typeof payload.followupOcorrenciaId === 'string') await gerenciador.getRepository(OcorrenciaFollowupAgendaOrm).update({ id: payload.followupOcorrenciaId, tenantId }, { status: 'falhou', motivo: 'entrega_incerta' });
        }
        // Falha de envio era visivel so para quem abrisse a central de falhas
        // (Fase 112). O lembrete que nao chegou vira consulta perdida.
        await registrarNotificacao(gerenciador, tenantId, {
          tipo: 'falha_envio',
          recursoTipo: 'mensagem_notificacao',
          recursoId: mensagem.id,
          pacienteId: mensagem.pacienteId
        });
        erroProcessamento = erro;
      }
      return undefined;
    });

    const reserva = await etapa();
    if (reserva) {
      try {
        await etapa(reserva);
      } catch (erro) {
        // A transação do envio caiu. O que se sabe vai para a linha em outra; se nem isso passar, ela continua reservada até a
        // rodada das reservas vencidas (`ProcessadorOutboxComunicacoes`).
        const registrado = await this.registrarDesfecho(tenantId, mensagemId, reserva, desfecho).catch(() => false);
        if (!registrado || typeof desfecho === 'string') throw erro;
      }
    }

    if (erroProcessamento && opcoes.propagarErro !== false) throw erroProcessamento;
  }

  /** Só escreve se a linha ainda estiver com esta reserva. */
  private async registrarDesfecho(tenantId: string, mensagemId: string, { em, antes }: ReservaDeAviso, desfecho: DesfechoDoProvedor): Promise<boolean> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(MensagemNotificacaoOrm);
      const filtro = { id: mensagemId, tenantId, status: 'processando' as const, tentativaExternaEm: em };
      if (desfecho === 'nada_saiu') return Boolean((await repositorio.update(filtro, antes as never)).affected);
      if (desfecho === 'incerto') {
        if (!(await repositorio.update(filtro, { status: 'falhou', erro: ERRO_ENTREGA_INCERTA })).affected) return false;
        const mensagem = await repositorio.findOne({ select: { id: true, pacienteId: true }, where: { id: mensagemId, tenantId } });
        await registrarNotificacao(gerenciador, tenantId, {
          tipo: 'falha_envio', recursoTipo: 'mensagem_notificacao', recursoId: mensagemId, pacienteId: mensagem?.pacienteId
        });
        return true;
      }
      const { affected } = await repositorio.createQueryBuilder().update()
        .set({ status: 'enviado', enviadoEm: new Date(), payload: () => '"payload" || CAST(:resultado AS jsonb)' })
        .where(filtro).setParameter('resultado', JSON.stringify({ resultadoEnvio: desfecho.resultado })).execute();
      return Boolean(affected);
    });
  }

  /**
   * Guarda do aviso da agenda tomada já com o lock de envio por consulta e canal (rodadas 23 a 25). A espera do
   * lock pode durar o envio de outro aviso, então tudo o que decide a saída é relido aqui, imediatamente antes do
   * provedor, nesta ordem: a última saída (automático), a explícita ainda na fila (automático), o template (R4-691-52,
   * relido depois da deduplicação) e a ficha (R4-691-45). O template relido é o que vai ao adaptador.
   */
  private async guardaAvisoConsulta(
    gerenciador: EntityManager,
    tenantId: string,
    mensagem: MensagemNotificacaoOrm,
    canal: CanalNotificacaoOrm,
    template: TemplateMensagemOrm,
    payload: Record<string, unknown>
  ): Promise<
    | { tipo: 'segue'; template: TemplateMensagemOrm }
    | { tipo: 'suprimir'; motivo: string }
    | { tipo: 'ficha_indisponivel' }
  > {
    const marca = lerAvisoConsulta(payload);
    if (!marca || !mensagem.canalId) return { tipo: 'segue', template };
    await gerenciador.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [
      `aviso-consulta:${tenantId}:${marca.consultaId}:${mensagem.canalId}`
    ]);
    const templates = gerenciador.getRepository(TemplateMensagemOrm);
    if (!mensagem.reenvioExplicito) {
      const repositorio = gerenciador.getRepository(MensagemNotificacaoOrm);
      const chave = this.criptografia.gerarChaveAvisoConsulta(tenantId, marca);
      const filtro = { tenantId, consultaId: marca.consultaId, canalId: mensagem.canalId, excluirId: mensagem.id };
      const ultima = await ultimaSaidaAvisoConsulta(repositorio, { ...filtro, incluirTentativas: true });
      if (ultima && ultima.chaveAvisoLogico === chave) return { tipo: 'suprimir', motivo: 'aviso_ja_entregue' };
      // R4-691-51/54: só cede à explícita que ainda sairia pelo próprio worker: o template dela (que pode ser
      // outro, selecionado pela agenda em outro momento) existe, tem a revisão gravada nela e, no WhatsApp, está
      // aprovado. A versão do conteúdo já é a mesma (chave cega igual). Os candidatos são percorridos em páginas
      // até achar um elegível ou acabar; uma página cheia de obsoletos não é tomada como ausência.
      const templatesVistos = new Map<string, TemplateMensagemOrm | null>();
      const templateDe = async (id: string) => {
        if (!templatesVistos.has(id)) templatesVistos.set(id, await templates.findOne({ where: { id, tenantId } }));
        return templatesVistos.get(id) ?? null;
      };
      const elegivel = async (explicita: Pick<MensagemNotificacaoOrm, 'templateId' | 'payload' | 'conteudoCriptografado'>) => {
        const proprio = explicita.templateId ? await templateDe(explicita.templateId) : null;
        if (!proprio || (canal.tipo === 'whatsapp' && !proprio.aprovado)) return false;
        try {
          return lerPayloadMensagem(explicita, this.criptografia).revisaoTemplate === revisaoTemplateMensagem(proprio);
        } catch {
          return false;
        }
      };
      // Rodada 27: cursor pelo último id lido (não OFFSET). Uma linha já lida que sai da fila durante a busca
      // (a conferência de outro reprocessamento não usa este lock) não desloca as seguintes para trás do cursor.
      for (let depoisDe: string | undefined; ;) {
        const explicitas = await explicitosPendentesDoAviso(repositorio, { ...filtro, chaveAvisoLogico: chave }, depoisDe);
        for (const explicita of explicitas) {
          if (await elegivel(explicita)) return { tipo: 'suprimir', motivo: 'aviso_explicito_pendente' };
        }
        if (explicitas.length < TAMANHO_PAGINA_EXPLICITOS) break;
        depoisDe = explicitas[explicitas.length - 1].id;
      }
    }
    // R4-691-52 (rodadas 25 a 27): o template pode ter sido editado, removido ou ter a aprovação revogada durante a
    // espera do lock ou durante a deduplicação acima; por isso é relido só depois dela, como última leitura antes da
    // ficha e do provedor, sem reaproveitar o cache dos candidatos.
    const templateAtual = await templates.findOne({ where: { id: mensagem.templateId, tenantId } });
    if (!templateAtual || payload.revisaoTemplate !== revisaoTemplateMensagem(templateAtual)) {
      return { tipo: 'suprimir', motivo: 'template_alterado' };
    }
    // A aprovação fica fora da revisão (por desenho). Revogada, vale a mesma regra da checagem inicial: falha
    // operacional, sem chamar o provedor e sem marcar tentativa externa.
    if (canal.tipo === 'whatsapp' && !templateAtual.aprovado) {
      throw new Error('Template WhatsApp nao aprovado para envio.');
    }
    if (mensagem.pacienteId && !(await this.fichaAceitaEnvio(gerenciador, tenantId, mensagem.pacienteId))) {
      return { tipo: 'ficha_indisponivel' };
    }
    const impedimento = await this.impedimentoDoDestino(gerenciador, tenantId, mensagem, canal, payload, marca.consultaId);
    if (impedimento) return { tipo: 'suprimir', motivo: impedimento };
    // R4-788-05: a mensagem pode ter esperado na fila até depois do início. A versão, já conferida com a consulta travada,
    // garante que este é o horário dela.
    if (marca.tipo === 'agendamento' && new Date(String(payload.consultaInicioEm)) <= new Date()) {
      return { tipo: 'suprimir', motivo: 'consulta_passada' };
    }
    return { tipo: 'segue', template: templateAtual };
  }

  private async cancelarPorFichaIndisponivel(
    gerenciador: EntityManager, tenantId: string, mensagem: MensagemNotificacaoOrm, payload: Record<string, unknown>
  ): Promise<void> {
    mensagem.status = 'cancelado';
    mensagem.erro = 'ficha_indisponivel';
    await gerenciador.getRepository(MensagemNotificacaoOrm).save(mensagem);
    if (mensagem.payload.evento === 'agenda.consulta.followup' && typeof payload.followupOcorrenciaId === 'string') {
      await gerenciador.getRepository(OcorrenciaFollowupAgendaOrm).update(
        { id: payload.followupOcorrenciaId, tenantId },
        { status: 'suprimida', motivo: 'ficha_indisponivel' }
      );
    }
  }

  private async fichaAceitaEnvio(gerenciador: EntityManager, tenantId: string, pacienteId: string): Promise<boolean> {
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
      select: { id: true, statusCicloVida: true },
      where: { id: pacienteId, tenantId }
    });
    return fichaAceitaEscrita(paciente?.statusCicloVida);
  }

  /**
   * R4-788-21: o aviso gravado com o contato confirmado na ficha (`destinoDaFicha`) só sai enquanto esse for o contato dela. O
   * destino digitado no agendamento, que ninguém associou a outra ficha, continua valendo como foi informado.
   * R4-788-25: a mensagem gravada antes de a consulta conhecer a origem não tem a marca; vale então a da consulta, já travada.
   * R4-788-28: o paciente que passou a recusar o canal também impede o envio, com motivo próprio.
   * R4-788-32: se nem a consulta tem a origem, ela é desconhecida. O destino igual ao contato da ficha respeita a recusa; o que é
   * outro sai como antes, porque pode ter sido digitado à parte.
   * R4-788-35: o destino que não é um contato (WhatsApp sem número nenhum) não chega ao provedor.
   */
  private async impedimentoDoDestino(
    gerenciador: EntityManager, tenantId: string, mensagem: MensagemNotificacaoOrm, canal: CanalNotificacaoOrm, payload: Record<string, unknown>,
    consultaId: string
  ): Promise<'contato_alterado' | 'preferencia_desativada' | undefined> {
    if (canal.tipo !== 'email' && canal.tipo !== 'whatsapp') return undefined;
    if (normalizarDestino(canal.tipo, payload.destino) === undefined) return 'contato_alterado';
    let origemConhecida = true;
    if (payload.destinoDaFicha !== true) {
      const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({ select: { id: true, payload: true }, where: { id: consultaId, tenantId } });
      if (consulta?.payload?.[`${canal.tipo}ContatoDigitado`] === true) return undefined;
      origemConhecida = !consulta || contatoSegueFicha(consulta, canal.tipo);
    }
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
      select: { id: true, contatoCriptografado: true }, where: { id: mensagem.pacienteId, tenantId }
    });
    const outroContato = origemConhecida ? 'contato_alterado' : undefined;
    if (!paciente?.contatoCriptografado) return outroContato;
    try {
      const preferencias = interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado));
      const contato = preferencias.contatos[canal.tipo];
      if (contato === undefined || contato !== normalizarDestino(canal.tipo, payload.destino)) return outroContato;
      return preferencias[canal.tipo] ? undefined : 'preferencia_desativada';
    } catch {
      return outroContato;
    }
  }

  /**
   * R4-691-20/23/26: o aviso só sai se ainda for exatamente o que a agenda montaria agora.
   * - conteúdo ilegível de mensagem ligada a consulta (fora dos fluxos que já se validam sozinhos) não sai às cegas;
   * - aviso legado, gravado antes da marca de versão, não tem como provar sala, local, nomes e contatos: não sai.
   *   O reprocessamento da agenda gera um substituto versionado quando o resultado da consulta é `falhou`;
   * - aviso versionado confere a versão contra a consulta lida sob lock compartilhado;
   * - a revisão do template gravada precisa ser a do template que o worker vai usar agora.
   */
  private async motivoSupressaoAvisoConsulta(
    gerenciador: EntityManager,
    tenantId: string,
    mensagem: MensagemNotificacaoOrm,
    template: TemplateMensagemOrm,
    payload: Record<string, unknown>
  ): Promise<string | undefined> {
    if (payload.conteudoIlegivel && typeof payload.consultaId === 'string' &&
        !EVENTOS_CONSULTA_COM_VALIDACAO_PROPRIA.includes(String(payload.evento))) return 'conteudo_ilegivel';
    const marca = lerAvisoConsulta(payload);
    if (!marca) return tipoAvisoConsultaLegado(payload) ? 'aviso_sem_versao' : undefined;
    const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
      where: { id: marca.consultaId, tenantId },
      lock: { mode: 'pessimistic_read' }
    });
    if (!avisoConsultaVigente(consulta, mensagem.pacienteId, marca.tipo, marca.versao)) return 'conteudo_obsoleto';
    return payload.revisaoTemplate === revisaoTemplateMensagem(template) ? undefined : 'template_alterado';
  }

  private async motivoSupressaoAcompanhamento(
    gerenciador: EntityManager, tenantId: string, mensagem: MensagemNotificacaoOrm,
    canal: CanalNotificacaoOrm, template: TemplateMensagemOrm, payload: Record<string, unknown>
  ): Promise<string | undefined> {
    const valor = payload.origemAcompanhamento;
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return 'origem_invalida';
    const origem = valor as OrigemLembreteAcompanhamento;
    if ((origem.tipo !== 'plano' && origem.tipo !== 'tarefa') || typeof origem.recursoId !== 'string' ||
        typeof origem.chaveIdempotencia !== 'string' ||
        mensagem.chaveIdempotencia !== `${origem.chaveIdempotencia}:${canal.tipo}`) return 'origem_invalida';
    const codigoEsperado = canal.tipo === 'email'
      ? origem.tipo === 'plano' ? 'octaclin_inicial_lembrete_plano' : 'octaclin_inicial_lembrete_tarefa'
      : origem.tipo === 'plano' ? 'octaclin_lembrete_plano' : 'octaclin_lembrete_tarefa';
    if (!canal.ativo || (canal.tipo !== 'email' && canal.tipo !== 'whatsapp') ||
        template.codigoExterno !== codigoEsperado || template.canal !== canal.tipo) return 'canal_indisponivel';
    const valido = await validarOrigemLembreteAcompanhamento(gerenciador, tenantId, origem);
    if (!valido || valido.pacienteId !== mensagem.pacienteId) return 'origem_indisponivel';
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({ where: { id: mensagem.pacienteId, tenantId } });
    if (!paciente) return 'paciente_indisponivel';
    let preferencias;
    try {
      preferencias = paciente.contatoCriptografado
        ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado))
        : preferenciasComunicacaoPadrao();
    } catch { return 'contato_ilegivel'; }
    if (!canalPermitido(preferencias, canal.tipo) ||
        !dentroHorarioPermitido(new Date(), preferencias.horarioPermitido) ||
        preferencias.contatos[canal.tipo] !== payload.destino) return 'preferencia_alterada';
    return undefined;
  }

  private async motivoSupressaoFollowup(gerenciador: EntityManager, tenantId: string, mensagem: MensagemNotificacaoOrm, canal: CanalNotificacaoOrm, payload: Record<string, unknown>): Promise<string | undefined> {
    const consultaId = payload.consultaId;
    const ocorrenciaId = payload.followupOcorrenciaId;
    if (typeof consultaId !== 'string' || typeof ocorrenciaId !== 'string' || typeof payload.consultaInicioEm !== 'string') return 'payload_invalido';
    const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({ where: { id: consultaId, tenantId }, lock: { mode: 'pessimistic_read' } });
    if (!consulta || consulta.pacienteId !== mensagem.pacienteId || !['agendada', 'reagendada'].includes(consulta.status) || consulta.inicioEm <= new Date() || !lembreteAtual(consulta, payload)) return 'consulta_alterada';
    const ocorrencia = await gerenciador.getRepository(OcorrenciaFollowupAgendaOrm).findOne({ where: { id: ocorrenciaId, tenantId, consultaId } });
    if (!ocorrencia || !['processando', 'enfileirada'].includes(ocorrencia.status) || ocorrencia.chaveIdempotencia !== mensagem.chaveIdempotencia) return 'etapa_alterada';
    const politica = await gerenciador.getRepository(PoliticaFollowupAgendaOrm).findOne({ where: { id: consulta.followupPoliticaId, tenantId } });
    if (!politica?.ativo || politica.id !== ocorrencia.politicaId || politica.versao !== ocorrencia.politicaVersao) return 'politica_alterada';
    if (ocorrencia.condicao === 'somente_se_nao_confirmada' && (consulta.notificacoes?.confirmacaoPaciente as { status?: string } | undefined)?.status === 'confirmada') return 'consulta_confirmada';
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({ where: { id: consulta.pacienteId, tenantId } });
    if (!paciente) return 'paciente_indisponivel';
    let preferencias;
    try {
      preferencias = paciente.contatoCriptografado ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado)) : preferenciasComunicacaoPadrao();
    } catch { return 'contato_ilegivel'; }
    if (canal.tipo !== 'email' && canal.tipo !== 'whatsapp') return 'canal_indisponivel';
    if (!canal.ativo || !canalPermitido(preferencias, canal.tipo) || !dentroHorarioPermitido(new Date(), preferencias.horarioPermitido) || preferencias.contatos[canal.tipo] !== payload.destino) return 'preferencia_alterada';
    return undefined;
  }

  /**
   * R4-788-26: o lembrete de 24 horas pode esperar na fila. Imediatamente antes do provedor, a consulta (travada como no follow-up)
   * precisa ser a mesma, com o horário, a modalidade e a sala que ele informa (R4-788-29), a ficha precisa aceitar envio e o canal,
   * estar autorizado. O contato que veio da ficha precisa continuar nela. O digitado na consulta vale como foi informado. A mensagem gravada antes de existir a marca `destinoDaFicha` é da ficha
   * se a consulta segue a ficha ou se o destino não é o contato guardado na consulta.
   */
  private async motivoSupressaoLembrete(
    gerenciador: EntityManager, tenantId: string, mensagem: MensagemNotificacaoOrm, canal: CanalNotificacaoOrm, payload: Record<string, unknown>
  ): Promise<string | undefined> {
    const { tipo } = canal;
    if ((tipo !== 'email' && tipo !== 'whatsapp') || typeof payload.consultaId !== 'string') return 'payload_invalido';
    const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({ where: { id: payload.consultaId, tenantId }, lock: { mode: 'pessimistic_read' } });
    if (!consulta || consulta.pacienteId !== mensagem.pacienteId || !['agendada', 'reagendada'].includes(consulta.status) ||
        consulta.inicioEm <= new Date() || !lembreteAtual(consulta, payload)) return 'consulta_alterada';
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
      select: { id: true, statusCicloVida: true, contatoCriptografado: true }, where: { id: consulta.pacienteId, tenantId }
    });
    if (!fichaAceitaEscrita(paciente?.statusCicloVida)) return 'ficha_indisponivel';
    let preferencias;
    try {
      preferencias = paciente?.contatoCriptografado
        ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado)) : preferenciasComunicacaoPadrao();
    } catch { return 'contato_ilegivel'; }
    if (!canalAutorizado(preferencias, tipo)) return 'preferencia_alterada';
    const destino = normalizarDestino(tipo, payload.destino);
    const daFicha = payload.destinoDaFicha === true || contatoSegueFicha(consulta, tipo) ||
      destino !== normalizarDestino(tipo, consulta.payload?.[`${tipo}Contato`]);
    return destino === undefined || (daFicha && destino !== preferencias.contatos[tipo]) ? 'contato_alterado' : undefined;
  }

  private async motivoSupressaoReagendamento(
    gerenciador: EntityManager,
    tenantId: string,
    mensagem: MensagemNotificacaoOrm,
    canal: CanalNotificacaoOrm,
    template: TemplateMensagemOrm,
    payload: Record<string, unknown>
  ): Promise<string | undefined> {
    if (typeof payload.consultaId !== 'string') return 'payload_invalido';
    const agora = new Date();
    const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
      where: { id: payload.consultaId, tenantId, pacienteId: mensagem.pacienteId, status: 'falta' },
      lock: { mode: 'pessimistic_read' }
    });
    const decisao = lerReagendamentoAposFalta(consulta?.payload);
    if (!consulta || !['aprovado', 'enfileirado'].includes(decisao?.estado ?? '') ||
        consulta.fimEm > agora || prazoReagendamentoVencido(consulta.fimEm, agora)) return 'decisao_expirada';
    const retorno = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
      where: { tenantId, pacienteId: mensagem.pacienteId, status: In(['agendada', 'reagendada']), inicioEm: MoreThanOrEqual(agora) }
    });
    if (retorno) return 'consulta_futura';
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({ where: { id: mensagem.pacienteId, tenantId } });
    if (!paciente || paciente.arquivadoEm || ['inativo', 'pausado', 'encerrado', 'fechado'].includes(paciente.statusAdesao)) return 'paciente_indisponivel';
    if (!canal.ativo || (canal.tipo !== 'email' && canal.tipo !== 'whatsapp') ||
        template.conteudo?.evento !== 'agenda.consulta.reagendamento_proativo') return 'canal_indisponivel';
    let preferencias;
    try {
      preferencias = paciente.contatoCriptografado
        ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado))
        : preferenciasComunicacaoPadrao();
    } catch { return 'contato_ilegivel'; }
    if (!canalPermitido(preferencias, canal.tipo) || !dentroHorarioPermitido(agora, preferencias.horarioPermitido) ||
        preferencias.contatos[canal.tipo] !== payload.destino) return 'preferencia_alterada';
    return undefined;
  }

  private async motivoSupressaoRetorno(
    gerenciador: EntityManager,
    tenantId: string,
    mensagem: MensagemNotificacaoOrm,
    canal: CanalNotificacaoOrm,
    template: TemplateMensagemOrm,
    payload: Record<string, unknown>
  ): Promise<string | undefined> {
    if (!mensagem.pacienteId) return 'paciente_indisponivel';
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({ where: { id: mensagem.pacienteId, tenantId } });
    if (!paciente || paciente.arquivadoEm || ['inativo', 'pausado', 'encerrado', 'fechado'].includes(paciente.statusAdesao)) return 'paciente_indisponivel';
    const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
      select: { id: true },
      where: { tenantId, pacienteId: mensagem.pacienteId, status: In(['agendada', 'reagendada']), inicioEm: MoreThanOrEqual(new Date()) }
    });
    if (consulta) return 'consulta_futura';
    if (!canal.ativo || (canal.tipo !== 'email' && canal.tipo !== 'whatsapp') ||
        template.conteudo?.evento !== EVENTO_RETORNO || (canal.tipo === 'whatsapp' && !template.aprovado)) return 'canal_indisponivel';
    let preferencias;
    try {
      preferencias = paciente.contatoCriptografado
        ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado))
        : preferenciasComunicacaoPadrao();
    } catch { return 'contato_ilegivel'; }
    if (!canalPermitido(preferencias, canal.tipo) || !dentroHorarioPermitido(new Date(), preferencias.horarioPermitido) ||
        preferencias.contatos[canal.tipo] !== payload.destino) return 'preferencia_alterada';
    return undefined;
  }

  private obterAdaptador(tipo: CanalNotificacaoOrm['tipo']): AdaptadorNotificacao {
    if (tipo === 'whatsapp') return this.whatsapp;
    if (tipo === 'email') return this.email;
    // Push nao tem envio real (ver AdaptadorPushPlaceholder): antes disto,
    // qualquer canal com tipo nao reconhecido caia aqui e a mensagem virava
    // "enviada" sem sair do banco. Falhar explicitamente evita que a central
    // de falhas minta sobre uma entrega que nao aconteceu.
    throw new Error(`Canal de notificacao "${tipo}" nao possui envio real configurado.`);
  }
}
