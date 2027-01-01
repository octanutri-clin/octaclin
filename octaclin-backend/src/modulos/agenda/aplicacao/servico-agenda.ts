import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EntityManager, In, IsNull, LessThan, MoreThan, MoreThanOrEqual, Not, QueryFailedError } from 'typeorm';
import {
  CanalDoPedido,
  devolverOuEncerrarPedido,
  listarFalhasComEnvio,
  manterSoAsFalhas,
  PedidoDeAvisos,
  pedirAvisos,
  travarPedidoDeAvisos,
  travarPedidoEmFalha
} from './conferencia-avisos';
import {
  EstadoFichaParaEfeitos,
  fichaAceitaEfeitosExternos,
  FinalidadeEscritaConsulta,
  lerConsultaSemGravar,
  lerEstadoFichaParaEfeitos,
  podeCompensarEventoCriado,
  travarConsultaComFicha
} from './ficha-da-consulta';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { montarCsv } from '../../../infraestrutura/exportacao/csv';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { resolverPacienteIdDoUsuario } from '../../../infraestrutura/seguranca/escopo-paciente';
import { resolverProfissionalIdDoUsuario } from '../../../infraestrutura/seguranca/escopo-profissional';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ContatoNaoConfirmado, ehConflitoIdempotenciaMensagem, OrigemDoDestino, ServicoComunicacoes } from '../../comunicacoes/aplicacao/servico-comunicacoes';
import { CanalNotificacaoOrm } from '../../comunicacoes/infraestrutura/canal-notificacao.orm';
import { TemplateMensagemOrm } from '../../comunicacoes/infraestrutura/template-mensagem.orm';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { AgendaBloqueioExternoOrm } from '../infraestrutura/agenda-bloqueio-externo.orm';
import { AgendaBloqueioManualOrm, TipoBloqueioManualAgenda } from '../infraestrutura/agenda-bloqueio-manual.orm';
import { AgendaConsultaOrm, StatusAgendaConsulta } from '../infraestrutura/agenda-consulta.orm';
import {
  ASSUNTO_AVISO_CONSULTA,
  contatoSegueFicha,
  linkTeleconsultaDoAviso,
  STATUS_CONSULTA_TERMINAIS as STATUS_TERMINAIS_DO_AVISO,
  TipoAvisoConsulta,
  versaoAvisoConsulta
} from '../dominio/aviso-consulta';
import { normalizarDestino } from '../../comunicacoes/dominio/preferencias-comunicacao';
import { lerPayloadMensagem } from '../../comunicacoes/aplicacao/cripto-conteudo-mensagem';
import { ultimaSaidaAvisoConsulta } from '../../comunicacoes/aplicacao/saida-aviso-consulta';
import { chaveMensagemSubstituta, revisaoTemplateMensagem } from '../../comunicacoes/dominio/revisao-mensagem';
import { AgendaRecorrenciaOrm } from '../infraestrutura/agenda-recorrencia.orm';
import { PacoteSessaoOrm } from '../infraestrutura/pacote-sessao.orm';
import { calcularConsumoPacote, pacoteVencido } from '../dominio/financeiro-consulta';
import {
  ModalidadeConsulta,
  normalizarLinkTeleconsulta,
  normalizarModalidadeConsulta
} from '../dominio/teleconsulta';
import {
  CancelarConsultaAgendaDto,
  ConsultarFeedAgendaDto,
  ConsultaAgendaRespostaDto,
  ConsultaRecorrenteRespostaDto,
  CriarBloqueioManualAgendaDto,
  CriarConsultaAgendaDto,
  CriarConsultaRecorrenteDto,
  DuplicarConsultaAgendaDto,
  ItemFeedAgendaRespostaDto,
  NotificacoesConsultaAgenda,
  OcorrenciaPuladaRecorrenciaDto,
  RegistrarDesfechoConsultaAgendaDto,
  RemarcarConsultaAgendaDto,
  ResultadoNotificacaoAgenda
} from './dtos';
import { exigirPacienteAgendavel } from './exigir-paciente-agendavel';
import { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import {
  alocarSeqEscritaGoogle,
  decidirEscritaGoogle,
  envioGoogleIncerto,
  envioIncertoDesdeDaConsulta,
  eventoGoogleExcluido,
  gravarVinculoGoogle,
  EscritaGoogle,
  iniciarCancelamentoGoogle,
  iniciarEscritaGoogle,
  prepararCancelamentoDoEventoVinculado,
  observarEventoDoResultado,
  registrarResultadoGoogle,
  reconhecerVinculoAdotadoGoogle,
  resultadoGoogleSemVinculo,
  resumoGoogleDaConsulta
} from './escrita-google';
import { comSituacaoDosAvisos } from './situacao-avisos';
import { ServicoFollowupsAgenda } from './servico-followups-agenda';
import { CredenciaisGoogleCalendar, ResultadoGoogleCalendar, ServicoGoogleCalendar } from './servico-google-calendar';
import { registrarEventoWebhook } from '../../integracoes/aplicacao/registrar-evento-webhook';
import { lerReagendamentoAposFalta, prazoReagendamentoVencido } from '../dominio/reagendamento-apos-falta';

const EVENTO_CONSULTA_AGENDADA = 'agenda.consulta.agendada';
const EVENTO_CONSULTA_CANCELADA = 'agenda.consulta.cancelada';
/** Voltas de conferência e substituição por reprocessamento de um aviso (R4-691-27). */
const LIMITE_SUBSTITUICOES_AVISO = 5;
/** Quantos avisos anteriores a gravação lê, um substituto depois do outro, até achar o que vale agora (ou criar um). */
const LIMITE_AVISOS_LIDOS = 20;
const ERRO_CONTATO_A_CONFERIR =
  'O contato deste aviso não está mais na ficha ou foi associado a outro paciente. Confira o contato na ficha antes de tentar de novo.';
const ERRO_CONTATO_INVALIDO =
  'O WhatsApp informado nesta consulta não tem número. Avise o paciente de outro modo ou agende de novo com o contato certo.';
/** O que a agenda mostra quando o aviso não pode nascer por causa do contato. Os outros casos têm motivo próprio ou nenhum. */
const ERRO_DO_CONTATO: Partial<Record<OrigemDoDestino, string>> = { perdido: ERRO_CONTATO_A_CONFERIR, invalido: ERRO_CONTATO_INVALIDO };
const ehErroDoContato = (resultado: ResultadoNotificacaoAgenda) => resultado.status === 'falhou' && Object.values(ERRO_DO_CONTATO).includes(resultado.erro);
/** Motivos que podem deixar de valer: o reprocessamento confere de novo. Os outros são definitivos. */
const IGNORADOS_REAVALIAVEIS: ReadonlySet<string> = new Set([
  'canal_ausente', 'template_ausente', 'consulta_passada', 'preferencia_desativada', 'contato_ausente'
]);
/** R4-788-28: o contato é o da ficha, e o paciente recusa o canal. */
const CANAL_RECUSADO: ResultadoNotificacaoAgenda = { status: 'ignorado', motivo: 'preferencia_desativada' };

type CanalAvisoAgenda = 'email' | 'whatsapp' | 'cancelamentoEmail' | 'cancelamentoWhatsapp';
/** Template com que o resultado de um canal foi produzido (R4-691-30). */
interface TemplateDoAviso {
  id: string;
  revisao: string;
}
/** Resultado por canal do reprocessamento; null preserva o que está gravado (R4-691-29). */
interface ResultadoAvisosReprocessados {
  tipo: TipoAvisoConsulta;
  versao: string;
  canais: Partial<Record<CanalAvisoAgenda, ResultadoNotificacaoAgenda | null>>;
  templates?: Partial<Record<CanalAvisoAgenda, TemplateDoAviso>>;
  /**
   * R4-691-46: id da mensagem que estava no resumo quando a operação leu o canal. Na gravação, sob o lock, um
   * id diferente deste e do resultado foi gravado por uma operação concorrente (um sucessor mais recente) e
   * não é sobrescrito.
   */
  origens?: Partial<Record<CanalAvisoAgenda, string | undefined>>;
}

function idMensagemResultado(resultado: ResultadoNotificacaoAgenda | null | undefined): string | undefined {
  return resultado && 'mensagemId' in resultado ? resultado.mensagemId : undefined;
}

/** O que o resumo da consulta mostra de uma mensagem que já está no banco. */
function resultadoDaMensagem({ id, status }: Pick<MensagemNotificacaoOrm, 'id' | 'status'>): ResultadoNotificacaoAgenda {
  if (status === 'enviado') return { status, mensagemId: id };
  if (status === 'falhou' || status === 'cancelado') {
    return { status: 'falhou', mensagemId: id, erro: 'Envio anterior falhou; reprocesse para tentar de novo.' };
  }
  return { status: 'pendente', mensagemId: id };
}

/** R4-691-37 / R4-703-01: resultado não enviado da mesma mensagem não substitui o envio já gravado. */
function naoRebaixaEnvio(
  gravado: ResultadoNotificacaoAgenda | undefined,
  resultado: ResultadoNotificacaoAgenda
): boolean {
  return gravado?.status === 'enviado' && resultado.status !== 'enviado' && gravado.mensagemId === idMensagemResultado(resultado);
}
/** R4-703-11: estados da mensagem que provam que a retomada a devolveu à fila (ou ela já saiu). */
const ESTADOS_QUE_PROVAM_RETOMADA: ReadonlySet<string> = new Set(['pendente', 'processando', 'enviado']);

/** R4-703-07: pendente desta operação e falha gravada para a mesma mensagem; decide-se pelo estado da mensagem. */
function pendenteContraFalha(
  gravado: ResultadoNotificacaoAgenda | null | undefined,
  resultado: ResultadoNotificacaoAgenda | null | undefined
): string | undefined {
  if (gravado?.status !== 'falhou' || resultado?.status !== 'pendente' || !gravado.mensagemId) return undefined;
  return gravado.mensagemId === resultado.mensagemId ? gravado.mensagemId : undefined;
}

/** R4-691-35: só o reprocessamento explícito (reprocessarIntegracoes) pode retomar job de aviso esgotado. */
type IntencaoPublicacaoAviso = 'reprocessamento' | 'automatica';

interface NotificacoesReprocessadas {
  email: ResultadoNotificacaoAgenda | null;
  whatsapp: ResultadoNotificacaoAgenda | null;
  templates: { email?: TemplateDoAviso; whatsapp?: TemplateDoAviso };
}

type OrigemCancelamentoConsulta = 'profissional' | 'paciente' | 'google';
const CONSTRAINT_SOBREPOSICAO_AGENDA = 'ex_agenda_consultas_profissional_horario_ativo';
const CONSTRAINT_REFERENCIA_EXTERNA_AGENDA = 'ux_agenda_consultas_referencia_externa';
const MENSAGEM_CONFLITO_HORARIO = 'Ja existe consulta agendada neste horario para o profissional.';
const STATUS_CONSULTA_ATIVOS: StatusAgendaConsulta[] = ['agendada', 'reagendada'];
/** PB-19 (Fase 277): teto de ocorrencias por serie, independente do criterio de termino escolhido. */
const MAX_OCORRENCIAS_RECORRENCIA = 52;
export const STATUS_CONSULTA_TERMINAIS: StatusAgendaConsulta[] = [...STATUS_TERMINAIS_DO_AVISO];

/** Início da referência das consultas nascidas de um pedido público. Só a aprovação do pedido a usa (R4-758-09). */
export const PREFIXO_REFERENCIA_PEDIDO = 'agenda-publica:';

interface ContextoConsultaCriada {
  consulta: AgendaConsultaOrm;
  pacienteNome: string;
  profissionalNome?: string;
  emailContato?: string;
  whatsappContato?: string;
  textoMensagem: string;
  reutilizada?: boolean;
  /** R4-709-13: número da escrita no Google da criação, alocado na transação que cria a consulta. */
  seqEscritaGoogle?: string;
  /** CV-04 fatia 4a: pedido de avisar o paciente, gravado com a consulta e atendido depois do Google. */
  pedidoDeAvisos?: PedidoDeAvisos;
}

type ContatosPorCanal = Partial<Record<'email' | 'whatsapp', string>>;

/** `novo`: a mensagem nasceu agora. `emEnvio`: o worker a reservou, e o desfecho ainda não é conhecido (R4-788-24). */
interface AvisoDoCanal {
  resultado: ResultadoNotificacaoAgenda;
  novo: boolean;
  emEnvio?: boolean;
}

interface JanelaConsulta {
  inicioEm: Date;
  fimEm: Date;
}

interface ContatoPacienteAgenda {
  email?: string;
  whatsapp?: string;
  preferencias: {
    email: boolean;
    whatsapp: boolean;
  };
}

function dataValida(valor: string): Date {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) throw new BadRequestException('Data de agendamento invalida.');
  return data;
}

function textoOpcional(valor?: string): string | undefined {
  return valor?.trim() || undefined;
}

/**
 * Invariante unica da teleconsulta: consulta presencial nunca carrega link. Sem isso
 * um toggle de modalidade deixaria sala de video pendurada em consulta de consultorio,
 * e o painel do paciente exibiria botao de entrar em consulta que nao e online.
 */
function resolverTeleconsulta(
  dados: { modalidade?: ModalidadeConsulta; linkTeleconsulta?: string },
  atual?: { modalidade?: ModalidadeConsulta | string; linkTeleconsulta?: string }
): { modalidade: ModalidadeConsulta; linkTeleconsulta?: string } {
  const modalidade =
    dados.modalidade !== undefined
      ? normalizarModalidadeConsulta(dados.modalidade)
      : normalizarModalidadeConsulta(atual?.modalidade);
  if (modalidade !== 'online') return { modalidade, linkTeleconsulta: undefined };

  const link =
    dados.linkTeleconsulta !== undefined
      ? normalizarLinkTeleconsulta(dados.linkTeleconsulta)
      : normalizarLinkTeleconsulta(atual?.linkTeleconsulta);
  return { modalidade, linkTeleconsulta: link };
}

@Injectable()
export class ServicoAgenda {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis,
    private readonly googleCalendar: ServicoGoogleCalendar,
    private readonly comunicacoes: ServicoComunicacoes,
    private readonly servicoConexao: ServicoConexaoGoogleCalendar,
    private readonly followups: ServicoFollowupsAgenda
  ) {}

  async listarConsultas(tenantId: string, usuario: UsuarioAutenticado): Promise<ConsultaAgendaRespostaDto[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const consultas = await gerenciador.getRepository(AgendaConsultaOrm).find({
        where: {
          tenantId,
          inicioEm: MoreThanOrEqual(new Date(Date.now() - 1000 * 60 * 60 * 24 * 30)),
          ...(profissionalId ? { profissionalId } : {})
        },
        order: { inicioEm: 'ASC' },
        take: 200
      });
      return (await comSituacaoDosAvisos(gerenciador, tenantId, consultas)).map((consulta) => this.mapearResposta(consulta));
    });
  }

  /**
   * Exportacao da agenda do periodo. Sai do feed ja filtrado por escopo e
   * descarta tudo que nao for consulta — bloqueio do Google entra no feed como
   * "Indisponivel" justamente para nao vazar o compromisso pessoal do
   * profissional, e num CSV isso seria permanente.
   */
  async exportarConsultasCsv(
    tenantId: string,
    dados: ConsultarFeedAgendaDto,
    usuario: UsuarioAutenticado
  ): Promise<string> {
    const itens = await this.listarFeed(tenantId, dados, usuario);
    const consultas = itens.filter(
      (item): item is Extract<ItemFeedAgendaRespostaDto, { tipo: 'consulta' }> => item.tipo === 'consulta'
    );

    return montarCsv(
      [
        'id',
        'pacienteId',
        'pacienteNome',
        'profissionalId',
        'titulo',
        'inicioEm',
        'fimEm',
        'timezone',
        'status',
        'modalidade',
        'local',
        'valorCentavos'
      ],
      consultas.map((consulta) => [
        consulta.id,
        consulta.pacienteId ?? '',
        consulta.pacienteNome ?? '',
        consulta.profissionalId,
        consulta.titulo ?? '',
        consulta.inicioEm.toISOString(),
        consulta.fimEm.toISOString(),
        consulta.timezone ?? '',
        consulta.status,
        consulta.modalidade ?? '',
        consulta.local ?? '',
        consulta.valorCentavos ?? 0
      ])
    );
  }

  async listarFeed(
    tenantId: string,
    dados: ConsultarFeedAgendaDto,
    usuario: UsuarioAutenticado
  ): Promise<ItemFeedAgendaRespostaDto[]> {
    const inicioEm = dataValida(dados.inicioEm);
    const fimEm = dataValida(dados.fimEm);
    if (fimEm <= inicioEm) throw new BadRequestException('Horario final deve ser posterior ao inicio do periodo.');

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdDoUsuario = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const profissionalId = profissionalIdDoUsuario ?? dados.profissionalId;
      const filtroProfissional = profissionalId ? { profissionalId } : {};
      const sobrepoe = (item: JanelaConsulta) => item.inicioEm < fimEm && item.fimEm > inicioEm;

      const [consultas, bloqueiosExternos, bloqueiosManuais] = await Promise.all([
        gerenciador.getRepository(AgendaConsultaOrm).find({
          where: {
            tenantId,
            ...filtroProfissional,
            status: In(STATUS_CONSULTA_ATIVOS),
            inicioEm: LessThan(fimEm),
            fimEm: MoreThan(inicioEm)
          },
          order: { inicioEm: 'ASC' }
        }),
        gerenciador.getRepository(AgendaBloqueioExternoOrm).find({
          where: { tenantId, ...filtroProfissional, inicioEm: LessThan(fimEm), fimEm: MoreThan(inicioEm) },
          order: { inicioEm: 'ASC' }
        }),
        gerenciador.getRepository(AgendaBloqueioManualOrm).find({
          where: { tenantId, ...filtroProfissional, inicioEm: LessThan(fimEm), fimEm: MoreThan(inicioEm) },
          order: { inicioEm: 'ASC' }
        })
      ]);

      return [
        ...(await comSituacaoDosAvisos(gerenciador, tenantId, consultas.filter(sobrepoe))).map((consulta) => ({ ...this.mapearResposta(consulta), tipo: 'consulta' as const })),
        ...bloqueiosExternos.filter(sobrepoe).map((bloqueio) => ({
          id: bloqueio.id,
          tipo: 'google_indisponivel' as const,
          profissionalId: bloqueio.profissionalId,
          inicioEm: bloqueio.inicioEm,
          fimEm: bloqueio.fimEm,
          rotulo: 'Indisponivel' as const
        })),
        ...bloqueiosManuais.filter(sobrepoe).map((bloqueio) => ({
          id: bloqueio.id,
          tipo: 'bloqueio_manual' as const,
          profissionalId: bloqueio.profissionalId,
          inicioEm: bloqueio.inicioEm,
          fimEm: bloqueio.fimEm,
          rotulo: this.rotuloBloqueioManual(bloqueio.tipo)
        }))
      ].sort((a, b) => a.inicioEm.getTime() - b.inicioEm.getTime());
    });
  }

  async criarBloqueioManual(
    tenantId: string,
    dados: CriarBloqueioManualAgendaDto,
    usuario: UsuarioAutenticado
  ) {
    const inicioEm = dataValida(dados.inicioEm);
    const fimEm = dataValida(dados.fimEm);
    if (fimEm <= inicioEm) throw new BadRequestException('Horario final deve ser posterior ao inicio do bloqueio.');

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdDoUsuario = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const profissionalId = profissionalIdDoUsuario ?? dados.profissionalId;
      if (!profissionalId) throw new BadRequestException('Selecione um profissional para bloquear o horario.');

      const profissional = await gerenciador.getRepository(ProfissionalOrm).findOne({
        where: { id: profissionalId, tenantId, arquivadoEm: IsNull() }
      });
      if (!profissional) throw new NotFoundException('Profissional nao encontrado.');

      await this.bloquearAgendaProfissional(gerenciador, tenantId, profissionalId);
      await this.validarConflitoHorario(gerenciador, tenantId, profissionalId, { inicioEm, fimEm });
      const repositorio = gerenciador.getRepository(AgendaBloqueioManualOrm);
      const bloqueio = await repositorio.save(
        repositorio.create({ tenantId, profissionalId, tipo: dados.tipo, inicioEm, fimEm })
      );
      return {
        id: bloqueio.id,
        tipo: 'bloqueio_manual' as const,
        profissionalId: bloqueio.profissionalId,
        inicioEm: bloqueio.inicioEm,
        fimEm: bloqueio.fimEm,
        rotulo: this.rotuloBloqueioManual(bloqueio.tipo)
      };
    });
  }

  async removerBloqueioManual(
    tenantId: string,
    bloqueioId: string,
    usuario: UsuarioAutenticado
  ): Promise<{ id: string }> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const repositorio = gerenciador.getRepository(AgendaBloqueioManualOrm);
      const bloqueio = await repositorio.findOne({
        where: { id: bloqueioId, tenantId, ...(profissionalId ? { profissionalId } : {}) }
      });
      if (!bloqueio) throw new NotFoundException('Bloqueio de agenda nao encontrado.');
      await this.bloquearAgendaProfissional(gerenciador, tenantId, bloqueio.profissionalId);
      await repositorio.remove(bloqueio);
      return { id: bloqueio.id };
    });
  }

  /**
   * `antesDeGravar` roda na transação que grava, com a ficha travada e antes da trava da agenda do profissional. Se ele
   * lançar, nada é criado (R4-758-08). A consulta que já existe com a mesma referência é devolvida sem chamá-lo.
   */
  async criarConsulta(
    tenantId: string,
    dados: CriarConsultaAgendaDto,
    usuario: UsuarioAutenticado,
    recorrenciaId?: string,
    antesDeGravar?: (gerenciador: EntityManager) => Promise<void>
  ): Promise<ConsultaAgendaRespostaDto> {
    const referenciaExterna = dados.referenciaExterna?.trim();
    if (!antesDeGravar && referenciaExterna?.startsWith(PREFIXO_REFERENCIA_PEDIDO)) {
      throw new BadRequestException('Esta referencia externa e reservada para os pedidos da agenda publica.');
    }
    if (referenciaExterna) {
      const existente = await this.executorTenant.executar(tenantId, async (gerenciador) => {
        const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({ where: { tenantId, referenciaExterna } });
        if (consulta) await this.exigirConsultaNaCarteira(gerenciador, tenantId, usuario, consulta);
        return consulta;
      });
      if (existente) return this.mapearResposta(existente);
    }
    let contexto: ContextoConsultaCriada;
    try {
      contexto = await this.criarRegistroInterno(tenantId, { ...dados, referenciaExterna }, usuario, recorrenciaId, antesDeGravar);
    } catch (erro) {
      if (!referenciaExterna || !this.ehConflitoReferenciaExterna(erro)) throw erro;
      const existente = await this.executorTenant.executar(tenantId, async (gerenciador) => {
        const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({ where: { tenantId, referenciaExterna } });
        if (consulta) await this.exigirConsultaNaCarteira(gerenciador, tenantId, usuario, consulta);
        return consulta;
      });
      if (!existente) throw erro;
      return this.mapearResposta(existente);
    }
    if (contexto.reutilizada) return this.mapearResposta(contexto.consulta);
    const credenciais = contexto.consulta.profissionalId
      ? await this.servicoConexao.obterConexaoAtiva(tenantId, contexto.consulta.profissionalId)
      : undefined;
    // R4-691-44: a ficha é relida depois de carregar a conexão (a busca pode durar o bastante para ela mudar) e de
    // novo dentro do adaptador, depois do token OAuth, imediatamente antes do POST.
    const estadoAntes = await this.estadoFichaParaEfeitos(tenantId, contexto.consulta.pacienteId);
    if (estadoAntes !== 'aceita') return this.responderSemEfeito(contexto.consulta, estadoAntes);
    // R4-709-11/42: a criação é uma escrita como as outras (sem vínculo no início), montada antes do POST. Depois do
    // token OAuth, sob o lock ficha → consulta, o POST só sai se a consulta continua sem vínculo, não cancelada e com
    // o mesmo conteúdo; o resultado passa pela mesma precedência.
    const escritaCriacao = iniciarEscritaGoogle(
      contexto.consulta,
      (atual) => this.conteudoEventoGoogle(atual),
      contexto.seqEscritaGoogle as string
    );
    const google = await this.googleCalendar.criarEvento({
      resumo: `Consulta OctaClin - ${contexto.pacienteNome}`,
      descricao: this.montarDescricaoEvento(contexto),
      inicioEm: contexto.consulta.inicioEm,
      fimEm: contexto.consulta.fimEm,
      timezone: contexto.consulta.timezone,
      local: contexto.consulta.local,
      emailConvidado: contexto.emailContato,
      consultaId: contexto.consulta.id,
      credenciais,
      confirmarNoEnvio: () => this.fichaAindaAceitaEfeitos(tenantId, contexto.consulta.pacienteId),
      confirmarVigencia: this.decisaoEscritaGoogle(tenantId, contexto.consulta.id, escritaCriacao)
    });
    // CV-02a (R4-684-06, opção C): a ficha é relida antes de cada efeito externo. Se ela entrou em
    // eliminação durante a chamada ao Google, as notificações não saem e o evento recém-criado é removido.
    if (!(await this.fichaAindaAceitaEfeitos(tenantId, contexto.consulta.pacienteId))) {
      await this.observarSemGravar(tenantId, contexto.consulta.id, google);
      await this.compensarEventoGoogleCriado(tenantId, contexto.consulta, google, credenciais);
      return this.responderEstadoAtual(tenantId, contexto.consulta.id);
    }
    const { consulta: gravada, gravado } = await this.persistirResultadoIntegracoes(
      tenantId, contexto.consulta.id, google, undefined, escritaCriacao
    ).catch((erro: unknown) => {
      // R4-788-02: a eliminação pode já ter apagado a consulta. O evento criado agora ainda precisa sair.
      if (erro instanceof NotFoundException) return { consulta: undefined, gravado: false };
      throw erro;
    });
    // Resultado descartado porque a ficha entrou em eliminação depois da leitura acima: o id do evento
    // não chega ao banco, então ele é removido agora, enquanto o id ainda está em memória.
    if (!gravado) await this.compensarEventoGoogleCriado(tenantId, contexto.consulta, google, credenciais);
    if (gravado && gravada) {
      // R4-709-42: o POST saiu antes de um cancelamento concorrente (que não tinha evento para cancelar). O evento
      // ficou vinculado à consulta cancelada e é cancelado no Google pelo fluxo de cancelamento.
      await this.cancelarEventoVinculadoAposCancelamento(tenantId, gravada, google, credenciais, escritaCriacao);
      // CV-04 fatia 4a: a falha aqui não derruba a criação. O pedido continua no banco, e a rodada o retoma.
      if (contexto.pedidoDeAvisos) {
        await this.emitirAvisosPedidos(tenantId, gravada.id, contexto.pedidoDeAvisos).catch(() => undefined);
      }
    }
    return this.responderEstadoAtual(tenantId, contexto.consulta.id);
  }

  /**
   * R4-709-42: cancela no Google o evento que um POST (já enviado) vinculou a uma consulta cancelada no meio. Sob o
   * lock ficha → consulta (finalidade de cancelamento), confere que a consulta está cancelada e vinculada ao evento
   * deste resultado e aloca o número da escrita; o DELETE decide o aviso aos convidados pela ficha relida
   * imediatamente antes do envio, como o cancelamento. Devolve a consulta gravada, ou `undefined` sem efeito.
   */
  private async cancelarEventoVinculadoAposCancelamento(
    tenantId: string,
    consulta: AgendaConsultaOrm,
    google: ResultadoGoogleCalendar,
    credenciais: CredenciaisGoogleCalendar | undefined,
    escritaDoPost: EscritaGoogle
  ): Promise<AgendaConsultaOrm | undefined> {
    if (!google.sincronizado || consulta.status !== 'cancelada') return undefined;
    const escrita = await this.executorTenant.executar(tenantId, (gerenciador) =>
      prepararCancelamentoDoEventoVinculado(gerenciador, tenantId, consulta.id, google, escritaDoPost)
    );
    if (!escrita) return undefined;
    const resultado = await this.googleCalendar.cancelarEvento({
      consultaId: consulta.id,
      calendarId: google.calendarId,
      eventId: google.eventId,
      credenciais,
      decidirAvisoNoEnvio: async () => {
        const estado = await this.estadoFichaParaEfeitos(tenantId, consulta.pacienteId);
        if (estado === 'indisponivel') return 'abortar';
        return estado === 'aceita' ? 'notificar' : 'silencioso';
      }
    });
    return this.aplicarResultadoGoogle(tenantId, consulta.id, resultado, 'cancelamento', escrita);
  }

  /**
   * CV-02a (R4-684-06, opção C): remove o evento criado no Google quando a ficha deixou de aceitar
   * efeitos depois da criação. Melhor esforço e sem lançar: a falha da remoção é a janela residual
   * aceita pelo proprietário até o envio durável da CV-04 (registrada no documento da tarefa).
   */
  private async compensarEventoGoogleCriado(
    tenantId: string,
    consulta: Pick<AgendaConsultaOrm, 'id' | 'pacienteId'>,
    google: ResultadoGoogleCalendar,
    credenciais: CredenciaisGoogleCalendar | undefined
  ): Promise<void> {
    // R4-691-07/10: só o evento criado por esta tentativa, com a ficha DELETED (terminal: ninguém mais o adota) e
    // ainda não vinculado. Em DELETION_PENDING não há remoção síncrona; o evento fica para a reconciliação.
    if (!google.sincronizado || !google.criadoAgora) return;
    try {
      const podeRemover = await this.executorTenant.executar(tenantId, (gerenciador) =>
        podeCompensarEventoCriado(gerenciador, tenantId, consulta.pacienteId, consulta.id, google.eventId)
      );
      if (!podeRemover) return;
      // R4-691-01: a remoção compensatória não avisa os convidados (a ficha já está em eliminação).
      await this.googleCalendar.cancelarEvento({
        calendarId: google.calendarId,
        eventId: google.eventId,
        credenciais,
        notificarConvidados: false
      });
    } catch {
      // Sem log: o evento carrega o nome do paciente; a janela residual está documentada.
    }
  }

  /**
   * CV-02a (R4-684-06): a consulta já foi gravada com a ficha travada, mas as integrações rodam depois
   * do commit. Antes de despachar, a ficha é relida; se ela entrou em eliminação, nada externo sai.
   * A janela entre esta leitura e a chamada externa é residual e fica com a eliminação (cancelar
   * consultas futuras e eventos externos), registrada no documento da tarefa.
   */
  private async fichaAindaAceitaEfeitos(tenantId: string, pacienteId: string): Promise<boolean> {
    return this.executorTenant.executar(tenantId, (gerenciador) =>
      fichaAceitaEfeitosExternos(gerenciador, tenantId, pacienteId)
    );
  }

  private async estadoFichaParaEfeitos(tenantId: string, pacienteId: string): Promise<EstadoFichaParaEfeitos> {
    return this.executorTenant.executar(tenantId, (gerenciador) =>
      lerEstadoFichaParaEfeitos(gerenciador, tenantId, pacienteId)
    );
  }

  /**
   * CV-02b lote 2 (R4-691-11): saída sem efeito externo. DELETION_PENDING devolve a consulta (leitura sem efeitos);
   * DELETED ou ausente responde o 404 uniforme, sem o payload anterior.
   */
  private responderSemEfeito(consulta: AgendaConsultaOrm, estado: EstadoFichaParaEfeitos): ConsultaAgendaRespostaDto {
    if (estado === 'indisponivel') throw new NotFoundException('Consulta nao encontrada.');
    return this.mapearResposta(consulta);
  }

  /**
   * R4-788-02: último passo de quem esperou por algo depois de gravar. Relê a consulta e a ficha e monta a resposta só com
   * o que está no banco: ficha eliminada nesse meio-tempo (ou consulta já apagada) responde o 404 uniforme.
   */
  private async responderEstadoAtual(tenantId: string, consultaId: string): Promise<ConsultaAgendaRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const atual = await lerConsultaSemGravar(gerenciador, tenantId, consultaId);
      if (!atual) throw new NotFoundException('Consulta nao encontrada.');
      // Quem acabou de pôr o aviso na fila não o vê como parado: o worker ainda vai pegá-lo.
      return this.mapearResposta((await comSituacaoDosAvisos(gerenciador, tenantId, [atual], { mostrarParado: false }))[0]);
    });
  }

  private async exigirConsultaNaCarteira(
    gerenciador: EntityManager,
    tenantId: string,
    usuario: UsuarioAutenticado,
    consulta: AgendaConsultaOrm
  ): Promise<void> {
    const profissionalId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
    if (profissionalId && consulta.profissionalId !== profissionalId) throw new NotFoundException('Consulta nao encontrada.');
    // CV-02a (R4-684-05): o replay de qualquer papel nunca devolve consulta de ficha DELETED (404 uniforme).
    // DELETION_PENDING segue como leitura sem efeitos; a restrição de carteira do Professional continua.
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
      select: { id: true },
      where: {
        id: consulta.pacienteId,
        tenantId,
        statusCicloVida: Not('DELETED'),
        ...(profissionalId ? { profissionalResponsavelId: profissionalId, arquivadoEm: IsNull() } : {})
      }
    });
    if (!paciente) throw new NotFoundException('Consulta nao encontrada.');
  }

  /**
   * PB-19 (Fase 277): cria uma serie recorrente reutilizando `criarConsulta` uma vez por
   * ocorrencia -- preserva de graca lock, constraint de exclusao, evento no Google e
   * notificacao/webhook de cada ocorrencia, sem duplicar essa logica aqui.
   *
   * Best-effort: conflito de horario (`BadRequestException`) numa ocorrencia nao aborta a serie,
   * so a pula e segue para a proxima. Qualquer outro erro (paciente/profissional invalido, por
   * exemplo) e um erro de entrada genuino e aborta a serie inteira, sem criar nada.
   */
  async criarConsultasRecorrentes(
    tenantId: string,
    dados: CriarConsultaRecorrenteDto,
    usuario: UsuarioAutenticado
  ): Promise<ConsultaRecorrenteRespostaDto> {
    const temContagem = typeof dados.totalOcorrencias === 'number';
    const temData = typeof dados.terminaEm === 'string' && dados.terminaEm.trim().length > 0;
    if (temContagem === temData) {
      throw new BadRequestException('Informe totalOcorrencias ou terminaEm, exatamente um dos dois.');
    }
    // Aqui, e não em cada ocorrência: lá seria tomado por conflito de horário, e a série ficaria vazia.
    this.exigirWhatsappComNumero(dados.whatsappContato);

    const inicioPrimeiraOcorrencia = dataValida(dados.inicioEm);
    const datas = this.gerarDatasOcorrencia(
      inicioPrimeiraOcorrencia,
      dados.frequencia,
      temContagem ? { criterio: 'contagem', totalOcorrencias: dados.totalOcorrencias! } : { criterio: 'data', terminaEm: dataValida(dados.terminaEm!) }
    );

    const fimPrimeiraOcorrencia = this.calcularFim(inicioPrimeiraOcorrencia, dados);
    const duracaoMinutos = Math.round((fimPrimeiraOcorrencia.getTime() - inicioPrimeiraOcorrencia.getTime()) / 60000);

    const recorrencia = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      // CV-02a (R4-684-02): a série só nasce para ficha agendável, na mesma transação e sob o mesmo lock.
      const profissionalIdDoUsuario = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      await exigirPacienteAgendavel(gerenciador, tenantId, dados.pacienteId, profissionalIdDoUsuario);
      const repositorio = gerenciador.getRepository(AgendaRecorrenciaOrm);
      return repositorio.save(
        repositorio.create({
          tenantId,
          pacienteId: dados.pacienteId,
          profissionalId: dados.profissionalId,
          frequencia: dados.frequencia,
          inicioPrimeiraOcorrencia,
          duracaoMinutos,
          criterioTermino: temContagem ? 'contagem' : 'data',
          totalOcorrencias: temContagem ? dados.totalOcorrencias : undefined,
          terminaEm: temData ? dataValida(dados.terminaEm!) : undefined
        })
      );
    });

    const criadas: ConsultaAgendaRespostaDto[] = [];
    const puladas: OcorrenciaPuladaRecorrenciaDto[] = [];

    for (const data of datas) {
      try {
        const consulta = await this.criarConsulta(
          tenantId,
          { ...dados, inicioEm: data.toISOString() },
          usuario,
          recorrencia.id
        );
        criadas.push(consulta);
      } catch (erro) {
        if (!(erro instanceof BadRequestException)) {
          // CV-02a (R4-684-09): a série é gravada antes das ocorrências; se a ficha entrou em eliminação
          // (ou outro erro aborta) antes da primeira ocorrência, a série vazia não fica para trás.
          await this.removerSerieSemOcorrencias(tenantId, recorrencia.id);
          throw erro;
        }
        const resposta = erro.getResponse();
        const motivo = typeof resposta === 'string' ? resposta : (resposta as { message?: string }).message ?? erro.message;
        puladas.push({ inicioEm: data.toISOString(), motivo });
      }
    }

    if (criadas.length === 0) {
      await this.removerSerieSemOcorrencias(tenantId, recorrencia.id);
      throw new BadRequestException('Nenhuma ocorrencia pode ser criada: todos os horarios da serie estao indisponiveis.');
    }

    return { recorrenciaId: recorrencia.id, criadas, puladas };
  }

  /**
   * Remove a série só se nenhuma ocorrência foi gravada com ela (CV-02a, R4-684-09). A série é travada
   * com FOR UPDATE antes de conferir as ocorrências: o INSERT de uma ocorrência pega FOR KEY SHARE na
   * série pela FK, então a conferência e a remoção não disputam com uma ocorrência sendo vinculada.
   * Melhor esforço: a falha da limpeza nunca substitui o erro original de quem chamou.
   */
  private async removerSerieSemOcorrencias(tenantId: string, recorrenciaId: string): Promise<void> {
    try {
      await this.executorTenant.executar(tenantId, async (gerenciador) => {
        const serie = await gerenciador.getRepository(AgendaRecorrenciaOrm).findOne({
          select: { id: true },
          where: { id: recorrenciaId, tenantId },
          lock: { mode: 'pessimistic_write' }
        });
        if (!serie) return;
        const ocorrencia = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
          select: { id: true },
          where: { tenantId, recorrenciaId }
        });
        if (ocorrencia) return;
        await gerenciador.getRepository(AgendaRecorrenciaOrm).delete({ id: recorrenciaId, tenantId });
      });
    } catch {
      // Sem log nem efeito externo: a série vazia que sobra só guarda metadados de agendamento e fica
      // como resíduo registrado no documento da tarefa (R4-684-09).
    }
  }

  /**
   * Datas de cada ocorrencia (incluindo a primeira), respeitando o teto de seguranca
   * `MAX_OCORRENCIAS_RECORRENCIA` independente do criterio de termino escolhido.
   */
  private gerarDatasOcorrencia(
    inicioPrimeiraOcorrencia: Date,
    frequencia: 'diaria' | 'semanal',
    termino: { criterio: 'contagem'; totalOcorrencias: number } | { criterio: 'data'; terminaEm: Date }
  ): Date[] {
    const passoDias = frequencia === 'semanal' ? 7 : 1;
    const datas: Date[] = [];
    let atual = inicioPrimeiraOcorrencia;

    while (datas.length < MAX_OCORRENCIAS_RECORRENCIA) {
      if (termino.criterio === 'data' && atual.getTime() > termino.terminaEm.getTime()) break;
      datas.push(atual);
      if (termino.criterio === 'contagem' && datas.length >= termino.totalOcorrencias) break;
      atual = new Date(atual.getTime() + passoDias * 24 * 60 * 60 * 1000);
    }

    return datas;
  }

  /**
   * PB-19 (Fase 277): repete uma consulta existente uma unica vez, numa nova data/hora,
   * reutilizando `criarConsulta` com os campos copiados da consulta de origem.
   * `referenciaExterna` nunca e copiada: e chave de idempotencia de um sistema externo, e
   * colidiria com a origem ou herdaria identidade indevida de outro sistema.
   */
  async duplicarConsulta(
    tenantId: string,
    consultaId: string,
    dados: DuplicarConsultaAgendaDto,
    usuario: UsuarioAutenticado
  ): Promise<ConsultaAgendaRespostaDto> {
    const origem = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdDoUsuario = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const encontrada = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
        where: { id: consultaId, tenantId, ...(profissionalIdDoUsuario ? { profissionalId: profissionalIdDoUsuario } : {}) }
      });
      if (!encontrada) return null;
      // CV-02b lote 2: origem de ficha DELETED responde o mesmo 404 da consulta. DELETION_PENDING segue para
      // `criarConsulta`, que trava a ficha e responde 409.
      const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
        select: { id: true },
        where: { id: encontrada.pacienteId, tenantId, statusCicloVida: Not('DELETED') }
      });
      return ficha ? encontrada : null;
    });
    if (!origem) throw new NotFoundException('Consulta nao encontrada.');

    const duracaoMinutos = Math.round((origem.fimEm.getTime() - origem.inicioEm.getTime()) / 60000);
    return this.criarConsulta(
      tenantId,
      {
        pacienteId: origem.pacienteId,
        profissionalId: origem.profissionalId,
        inicioEm: dataValida(dados.inicioEm).toISOString(),
        duracaoMinutos,
        modalidade: origem.modalidade,
        linkTeleconsulta: origem.linkTeleconsulta,
        local: origem.local,
        observacoes: origem.observacoes,
        enviarNotificacoes: true,
        valorCentavos: origem.pacoteId ? undefined : origem.valorCentavos,
        formaPagamento: origem.pacoteId ? undefined : origem.formaPagamento,
        pacoteId: origem.pacoteId
      },
      usuario
    );
  }

  async reprocessarIntegracoes(
    tenantId: string,
    consultaId: string,
    usuario: UsuarioAutenticado
  ): Promise<ConsultaAgendaRespostaDto> {
    const profissionalIdDoUsuario = await this.executorTenant.executar(tenantId, (gerenciador) =>
      resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario)
    );
    // CV-02b lote 2: reprocessar dispara efeitos externos; ficha DELETED responde 404 e DELETION_PENDING, 409.
    const { consulta, seqEscrita } = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const atual = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'escrita',
        escopo: { profissionalId: profissionalIdDoUsuario }
      });
      if (!atual) throw new NotFoundException('Consulta nao encontrada.');
      await this.adotarContatoDaFicha(gerenciador, tenantId, atual);
      // R4-709-13: o número desta escrita é alocado sob o lock da consulta, antes de qualquer chamada ao Google.
      return { consulta: atual, seqEscrita: await alocarSeqEscritaGoogle(gerenciador, tenantId, atual.id) };
    });

    const credenciais = consulta.profissionalId
      ? await this.servicoConexao.obterConexaoAtiva(tenantId, consulta.profissionalId)
      : undefined;
    // CV-02b lote 2 (opção C, R4-691-02): o lock da decisão foi liberado no commit acima. A ficha é relida
    // antes do Google e antes de cada canal (criação e republicação).
    const podeDespachar = () => this.fichaAindaAceitaEfeitos(tenantId, consulta.pacienteId);
    const estadoAntes = await this.estadoFichaParaEfeitos(tenantId, consulta.pacienteId);
    if (estadoAntes !== 'aceita') return this.responderSemEfeito(consulta, estadoAntes);
    // R4-709-11/12: todo ramo é uma escrita (cancelamento, PATCH ou criação), inclusive consulta encerrada.
    const escritaReprocessamento = consulta.status === 'cancelada'
      ? iniciarCancelamentoGoogle(consulta, seqEscrita)
      : iniciarEscritaGoogle(consulta, (atual) => this.conteudoEventoGoogle(atual), seqEscrita);
    const google = consulta.status === 'cancelada'
      ? consulta.googleCalendarId && consulta.googleEventId
        ? await this.googleCalendar.cancelarEvento({
            consultaId: consulta.id,
            calendarId: consulta.googleCalendarId,
            eventId: consulta.googleEventId,
            credenciais,
            // R4-691-44: reprocessar é escrita; ficha que deixou de aceitá-la durante o OAuth não chega ao DELETE.
            decidirAvisoNoEnvio: async () => ((await podeDespachar()) ? 'notificar' : 'abortar')
          })
        : envioGoogleIncerto(consulta)
          // R4-709-49: um POST sem resposta pode ter criado o evento: confere o id da consulta e apaga o ativo.
          ? await this.googleCalendar.cancelarEventoDaConsultaSemVinculo({
              consultaId: consulta.id,
              envioIncertoDesde: envioIncertoDesdeDaConsulta(consulta),
              credenciais,
              decidirAvisoNoEnvio: async () => ((await podeDespachar()) ? 'notificar' : 'abortar')
            })
          : { sincronizado: false as const, motivo: 'evento_google_ausente' }
      : consulta.googleCalendarId && consulta.googleEventId
        ? await this.googleCalendar.atualizarEvento({
            calendarId: consulta.googleCalendarId,
            eventId: consulta.googleEventId,
            consultaId: consulta.id,
            ...this.conteudoEventoGoogle(consulta),
            credenciais,
            confirmarNoEnvio: podeDespachar,
            // R4-691-43: o reprocessamento leu a consulta antes; não reenvia conteúdo superado.
            confirmarVigencia: this.decisaoEscritaGoogle(tenantId, consulta.id, escritaReprocessamento)
          })
        : eventoGoogleExcluido(consulta)
          // R4-709-33: o evento foi excluído no Google; tentar de novo (por causa de um aviso) não o recria.
          ? resultadoGoogleSemVinculo(consulta)
          : await this.googleCalendar.criarEvento({
              resumo: consulta.titulo,
              descricao: this.montarDescricaoEvento({
                consulta,
                pacienteNome: this.nomePacientePayload(consulta),
                profissionalNome: this.nomeProfissionalPayload(consulta),
                textoMensagem: ''
              }),
              inicioEm: consulta.inicioEm,
              fimEm: consulta.fimEm,
              timezone: consulta.timezone,
              local: consulta.local,
              emailConvidado: this.emailContatoPayload(consulta),
              consultaId: consulta.id,
              credenciais,
              confirmarNoEnvio: podeDespachar,
              // R4-709-38: depois do OAuth, sob o lock ficha → consulta, o POST só sai se a consulta continua sem
              // vínculo, com o mesmo conteúdo e sem exclusão confirmada por outra tentativa.
              confirmarVigencia: this.decisaoEscritaGoogle(tenantId, consulta.id, escritaReprocessamento)
            });

    const cancelamento = consulta.status === 'cancelada';
    // Evento criado por esta tentativa: se o resultado não for gravado, o id só existe em memória e o evento
    // é removido (a compensação confere `criadoAgora` e se outra operação já o vinculou).
    if (!(await podeDespachar())) {
      await this.observarSemGravar(tenantId, consulta.id, google);
      await this.compensarEventoGoogleCriado(tenantId, consulta, google, credenciais);
      return this.responderEstadoAtual(tenantId, consulta.id);
    }

    // R4-691-15: a consulta é relida depois do Google. O aviso usa o horário atual e só sai se a situação ainda
    // é a que esta operação tratou (cancelada ↔ cancelamento; aberta ↔ agendamento). Mudou no meio: sem aviso, e
    // os resultados de notificação gravados por quem mudou são preservados.
    const atual = await this.executorTenant.executar(tenantId, (gerenciador) =>
      gerenciador.getRepository(AgendaConsultaOrm).findOne({ where: { id: consulta.id, tenantId } })
    );
    if (!atual) throw new NotFoundException('Consulta nao encontrada.');
    const avisoAindaCabe = cancelamento
      ? atual.status === 'cancelada'
      : !STATUS_CONSULTA_TERMINAIS.includes(atual.status);
    const notificacoesAtuais = (atual.notificacoes ?? {}) as NotificacoesConsultaAgenda;
    const anteriores = cancelamento
      ? { email: notificacoesAtuais.cancelamentoEmail, whatsapp: notificacoesAtuais.cancelamentoWhatsapp }
      : { email: notificacoesAtuais.email, whatsapp: notificacoesAtuais.whatsapp };
    const notificacoesReprocessadas = avisoAindaCabe
      ? await this.reprocessarNotificacoes(
          tenantId,
          this.contextoDeConsultaExistente(atual, cancelamento),
          cancelamento ? EVENTO_CONSULTA_CANCELADA : EVENTO_CONSULTA_AGENDADA,
          anteriores,
          'reprocessamento',
          podeDespachar
        )
      : { email: null, whatsapp: null, templates: {} };
    const tipoAviso: TipoAvisoConsulta = cancelamento ? 'cancelamento' : 'agendamento';
    const { consulta: atualizada, gravado } = await this.persistirResultadoIntegracoes(
      tenantId,
      consulta.id,
      google,
      {
        tipo: tipoAviso,
        versao: versaoAvisoConsulta(atual, tipoAviso),
        canais: cancelamento
          ? { cancelamentoEmail: notificacoesReprocessadas.email, cancelamentoWhatsapp: notificacoesReprocessadas.whatsapp }
          : { email: notificacoesReprocessadas.email, whatsapp: notificacoesReprocessadas.whatsapp },
        templates: cancelamento
          ? {
              cancelamentoEmail: notificacoesReprocessadas.templates.email,
              cancelamentoWhatsapp: notificacoesReprocessadas.templates.whatsapp
            }
          : notificacoesReprocessadas.templates,
        origens: cancelamento
          ? { cancelamentoEmail: idMensagemResultado(anteriores.email), cancelamentoWhatsapp: idMensagemResultado(anteriores.whatsapp) }
          : { email: idMensagemResultado(anteriores.email), whatsapp: idMensagemResultado(anteriores.whatsapp) }
      },
      escritaReprocessamento
    );
    if (!gravado) await this.compensarEventoGoogleCriado(tenantId, consulta, google, credenciais);
    if (!atualizada) throw new NotFoundException('Consulta nao encontrada.');
    // R4-709-42: POST do reprocessamento já enviado quando a consulta foi cancelada: o evento vinculado é cancelado.
    if (gravado && escritaReprocessamento.tipo === 'evento') {
      await this.cancelarEventoVinculadoAposCancelamento(tenantId, atualizada, google, credenciais, escritaReprocessamento);
    }
    return this.responderEstadoAtual(tenantId, consulta.id);
  }

  async remarcarConsulta(
    tenantId: string,
    consultaId: string,
    dados: RemarcarConsultaAgendaDto,
    usuario: UsuarioAutenticado
  ): Promise<ConsultaAgendaRespostaDto> {
    const profissionalIdDoUsuario = await this.executorTenant.executar(tenantId, (gerenciador) =>
      resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario)
    );
    const remarcada = await this.executarRemarcacao(tenantId, consultaId, dados, profissionalIdDoUsuario);
    if (!remarcada) throw new NotFoundException('Consulta nao encontrada.');
    return remarcada;
  }

  /**
   * CV-02b lote 2 (R4-691-14): a sincronização de entrada adota o evento que o OctaClin criou para a consulta quando a
   * importação chega antes do commit do vínculo. Trava ficha → consulta (escopo do profissional) e só grava o vínculo
   * se a ficha aceitar a finalidade; DELETED nunca grava (a compensação da R4-691-10 continua exclusiva). Devolve
   * `true` quando a consulta fica vinculada a este evento.
   */
  async adotarEventoGoogleComoSistema(
    tenantId: string,
    consultaId: string,
    profissionalId: string,
    googleEventId: string,
    googleCalendarId: string,
    finalidade: FinalidadeEscritaConsulta,
    googleEventHtmlLink?: string,
    /** R4-779-11: a agenda em que o evento foi visto. Sem ela, um evento ativo deixa a lista de destinos incompleta. */
    destino?: string
  ): Promise<boolean> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const consulta = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade,
        escopo: { profissionalId },
        ignorarFichaBloqueada: true
      });
      if (!consulta) return false;
      if (consulta.googleEventId) return consulta.googleEventId === googleEventId;
      // R4-691-17: consulta encerrada não ganha vínculo novo; o evento é inaplicável e a importação segue.
      if (STATUS_CONSULTA_TERMINAIS.includes(consulta.status)) return false;
      // R4-709-10: o vínculo só é gravado por SQL explícito, sob este lock.
      await gravarVinculoGoogle(gerenciador, tenantId, consulta, {
        calendarId: googleCalendarId,
        eventId: googleEventId,
        htmlLink: googleEventHtmlLink
      }, { destino, excluido: finalidade === 'cancelamento' });
      // R4-709-16: com o vínculo, "evento ausente" deixa de ser verdade; o conteúdo do evento não foi confirmado.
      // R4-709-47: evento ativo adotado também desmente a exclusão (evento restaurado no Google).
      await reconhecerVinculoAdotadoGoogle(gerenciador, tenantId, consulta, { eventoAtivo: finalidade === 'escrita' });
      return true;
    });
  }

  /**
   * Remarcação pelo OctaClin. Desde a decisão de 2026-12-15 (R4-691-43 / R4-709), não existe remarcação vinda do
   * Google: o OctaClin é a fonte do horário do evento de uma consulta.
   */
  private async executarRemarcacao(
    tenantId: string,
    consultaId: string,
    dados: RemarcarConsultaAgendaDto,
    profissionalIdEscopo: string | undefined
  ): Promise<ConsultaAgendaRespostaDto | undefined> {
    const inicioEm = dataValida(dados.inicioEm);
    const fimEm = this.calcularFim(inicioEm, dados);
    if (fimEm <= inicioEm) throw new BadRequestException('Horario final deve ser posterior ao inicio da consulta.');

    const remarcacao = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(AgendaConsultaOrm);
      // CV-02b lote 2: ficha antes da consulta.
      const atual = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'escrita',
        escopo: { profissionalId: profissionalIdEscopo }
      });
      if (!atual) return undefined;
      await this.bloquearAgendaProfissional(gerenciador, tenantId, atual.profissionalId);
      if (STATUS_CONSULTA_TERMINAIS.includes(atual.status)) {
        throw new BadRequestException('Consulta encerrada nao pode ser remarcada.');
      }

      await this.validarConflitoHorario(gerenciador, tenantId, atual.profissionalId, { inicioEm, fimEm }, atual.id);
      const inicioAnterior = atual.inicioEm;
      const fimAnterior = atual.fimEm;
      atual.inicioEm = inicioEm;
      atual.fimEm = fimEm;
      atual.status = 'reagendada';
      const teleconsulta = resolverTeleconsulta(dados, atual);
      atual.modalidade = teleconsulta.modalidade;
      // Nulo, e não indefinido: o ORM não grava campo indefinido, e o banco recusa sala em consulta presencial.
      atual.linkTeleconsulta = teleconsulta.linkTeleconsulta ?? (null as never);
      atual.local = dados.local !== undefined ? textoOpcional(dados.local) : atual.local;
      atual.observacoes = dados.observacoes !== undefined ? textoOpcional(dados.observacoes) : atual.observacoes;
      atual.payload = this.adicionarHistorico(atual.payload, {
        acao: 'remarcada',
        origem: 'octaclin',
        inicioAnteriorEm: inicioAnterior.toISOString(),
        fimAnteriorEm: fimAnterior.toISOString(),
        inicioNovoEm: inicioEm.toISOString(),
        fimNovoEm: fimEm.toISOString()
      });
      const salva = await this.salvarConsultaProtegidaContraSobreposicao(() => repositorio.save(atual));
      await this.followups.reconciliarConsultaNaTransacao(gerenciador, tenantId, salva);
      // R4-709-13: o número da escrita no Google desta remarcação é alocado sob o mesmo lock.
      return { consulta: salva, seqEscrita: await alocarSeqEscritaGoogle(gerenciador, tenantId, salva.id) };
    });

    if (!remarcacao) return undefined;
    const { consulta, seqEscrita } = remarcacao;
    // CV-02b lote 2 (opção C): a ficha é relida antes do efeito externo; se entrou em eliminação depois do
    // commit, o Google não recebe a remarcação.
    const credenciais = consulta.profissionalId
      ? await this.servicoConexao.obterConexaoAtiva(tenantId, consulta.profissionalId)
      : undefined;
    const estadoFicha = await this.estadoFichaParaEfeitos(tenantId, consulta.pacienteId);
    if (estadoFicha !== 'aceita') return this.responderSemEfeito(consulta, estadoFicha);
    // R4-709-11: remarcação sem evento também é escrita; se um evento for vinculado antes do registro, o registro
    // relê o vínculo sob lock e o evento (com o horário anterior) vira falha reprocessável.
    const escrita = iniciarEscritaGoogle(consulta, (atual) => this.conteudoEventoGoogle(atual), seqEscrita);
    const google = consulta.googleCalendarId && consulta.googleEventId
      ? await this.googleCalendar.atualizarEvento({
          calendarId: consulta.googleCalendarId,
          eventId: consulta.googleEventId,
          consultaId: consulta.id,
          ...this.conteudoEventoGoogle(consulta),
          credenciais,
          // R4-691-44: releitura da ficha imediatamente antes do PATCH (depois da decisão, R4-709-03).
          confirmarNoEnvio: () => this.fichaAindaAceitaEfeitos(tenantId, consulta.pacienteId),
          // R4-691-43: PATCH condicional; a remarcação mais nova vence o PATCH atrasado desta.
          confirmarVigencia: this.decisaoEscritaGoogle(tenantId, consulta.id, escrita)
        })
      // R4-709-34: sem vínculo, não houve chamada ao Google; "evento excluído" é preservado.
      : resultadoGoogleSemVinculo(consulta);

    // R4-709-02: o resultado só substitui o gravado se esta escrita ainda é a vigente.
    const remarcadaFinal = await this.aplicarResultadoGoogle(tenantId, consulta.id, google, 'escrita', escrita);
    if (!remarcadaFinal) throw new NotFoundException('Consulta nao encontrada.');
    return this.executorTenant.executar(tenantId, (gerenciador) => this.mapearRespostaAtual(gerenciador, remarcadaFinal));
  }

  async registrarDesfecho(
    tenantId: string,
    consultaId: string,
    dados: RegistrarDesfechoConsultaAgendaDto,
    usuario: UsuarioAutenticado
  ): Promise<ConsultaAgendaRespostaDto> {
    const profissionalIdDoUsuario = await this.executorTenant.executar(tenantId, (gerenciador) =>
      resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario)
    );

    if (dados.status === 'cancelada') {
      return this.exigirConsultaCancelada(
        await this.executarCancelamento(
          tenantId,
          consultaId,
          {},
          { profissionalId: profissionalIdDoUsuario },
          'profissional',
          true,
          false
        )
      );
    }

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(AgendaConsultaOrm);
      // CV-02b lote 2: desfecho é escrita na ficha (409 em DELETION_PENDING, 404 em DELETED).
      const consulta = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'escrita',
        escopo: { profissionalId: profissionalIdDoUsuario }
      });
      if (!consulta) throw new NotFoundException('Consulta nao encontrada.');
      await this.bloquearAgendaProfissional(gerenciador, tenantId, consulta.profissionalId);
      if (STATUS_CONSULTA_TERMINAIS.includes(consulta.status)) {
        throw new BadRequestException('Consulta encerrada nao pode receber novo desfecho.');
      }
      if (dados.status === 'falta' && consulta.fimEm > new Date()) {
        throw new BadRequestException('A consulta ainda nao terminou.');
      }

      consulta.status = dados.status;
      consulta.payload = this.adicionarHistorico(consulta.payload, {
        acao: 'desfecho_registrado',
        status: dados.status,
        registradoEm: new Date().toISOString()
      });
      if (dados.status === 'falta') {
        const estado = prazoReagendamentoVencido(consulta.fimEm, new Date()) ? 'expirado' : 'pendente';
        consulta.payload = {
          ...consulta.payload,
          reagendamentoAposFalta: { estado, registradoEm: new Date().toISOString() }
        };
      }
      const salva = await repositorio.save(consulta);
      await this.followups.reconciliarConsultaNaTransacao(gerenciador, tenantId, salva);
      return this.mapearRespostaAtual(gerenciador, salva);
    });
  }

  async decidirReagendamentoAposFalta(
    tenantId: string,
    consultaId: string,
    decisao: 'aprovar' | 'reprovar',
    usuario: UsuarioAutenticado
  ): Promise<{ estado: string }> {
    if (usuario.tenantId !== tenantId || !['Professional', 'SuperAdmin'].includes(usuario.papel)) {
      throw new ForbiddenException('Decisao de contato restrita ao profissional ou administrador.');
    }
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const repositorio = gerenciador.getRepository(AgendaConsultaOrm);
      // CV-02b lote 2: aprovar dispara contato automático; é escrita na ficha.
      const consulta = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'escrita',
        escopo: { profissionalId },
        mensagemNaoEncontrada: 'Falta nao encontrada.'
      });
      if (!consulta || consulta.status !== 'falta') throw new NotFoundException('Falta nao encontrada.');
      if (consulta.fimEm > new Date()) throw new ConflictException('A consulta ainda nao terminou.');
      const atual = lerReagendamentoAposFalta(consulta.payload);
      if (!atual) throw new NotFoundException('Pendencia de reagendamento nao encontrada.');
      const esperado = decisao === 'aprovar' ? 'aprovado' : 'reprovado';
      if (atual.estado === esperado) return { estado: atual.estado };
      if (atual.estado !== 'pendente') throw new ConflictException('A decisao de reagendamento ja foi registrada.');
      if (prazoReagendamentoVencido(consulta.fimEm, new Date())) {
        throw new ConflictException('O prazo do contato automatico terminou.');
      }
      if (decisao === 'aprovar') {
        const retorno = await repositorio.findOne({
          where: { tenantId, pacienteId: consulta.pacienteId, status: In(STATUS_CONSULTA_ATIVOS), inicioEm: MoreThan(new Date()) }
        });
        if (retorno) throw new ConflictException('O paciente ja possui consulta futura.');
      }
      consulta.payload = {
        ...consulta.payload,
        reagendamentoAposFalta: { ...atual, estado: esperado, decididoEm: new Date().toISOString() }
      };
      await repositorio.save(consulta);
      return { estado: esperado };
    });
  }

  async cancelarConsulta(
    tenantId: string,
    consultaId: string,
    dados: CancelarConsultaAgendaDto,
    usuario: UsuarioAutenticado
  ): Promise<ConsultaAgendaRespostaDto> {
    return this.exigirConsultaCancelada(await this.cancelarPelaEquipe(tenantId, consultaId, dados, usuario));
  }

  /**
   * Cancela a consulta criada para um pedido que não foi concluído. `aindaCabe` responde na mesma transação, com a ficha
   * e a consulta travadas; `false` deixa tudo como está (R4-758-05).
   */
  async desfazerConsultaCriada(
    tenantId: string,
    consultaId: string,
    usuario: UsuarioAutenticado,
    aindaCabe: (gerenciador: EntityManager) => Promise<boolean>
  ): Promise<void> {
    await this.cancelarPelaEquipe(tenantId, consultaId, {}, usuario, aindaCabe);
  }

  private async cancelarPelaEquipe(
    tenantId: string,
    consultaId: string,
    dados: CancelarConsultaAgendaDto,
    usuario: UsuarioAutenticado,
    aindaCabe?: (gerenciador: EntityManager) => Promise<boolean>
  ): Promise<ConsultaAgendaRespostaDto | undefined> {
    const profissionalIdDoUsuario = await this.executorTenant.executar(tenantId, (gerenciador) =>
      resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario)
    );
    return this.executarCancelamento(
      tenantId,
      consultaId,
      dados,
      {
        profissionalId: profissionalIdDoUsuario,
        pacienteResponsavelId: usuario.papel === 'Professional' ? profissionalIdDoUsuario : undefined,
        aindaCabe
      },
      'profissional',
      true
    );
  }

  private exigirConsultaCancelada(consulta: ConsultaAgendaRespostaDto | undefined): ConsultaAgendaRespostaDto {
    // Só o caminho do Google ignora ficha bloqueada; os caminhos humanos recebem 404/409 antes de chegar aqui.
    if (!consulta) throw new NotFoundException('Consulta nao encontrada.');
    return consulta;
  }

  /**
   * Unico caminho de agenda exposto ao paciente. Devolve so id e status: a resposta
   * completa e do console (payload com contatos, nomes, ids do Google e link de sala)
   * e nao passa pela janela de exibicao da teleconsulta.
   */
  async desmarcarConsultaPeloPaciente(
    tenantId: string,
    consultaId: string,
    usuarioId: string
  ): Promise<{ id: string; status: StatusAgendaConsulta }> {
    const pacienteId = await this.executorTenant.executar(tenantId, (gerenciador) =>
      resolverPacienteIdDoUsuario(gerenciador, tenantId, usuarioId)
    );
    const consulta = this.exigirConsultaCancelada(
      await this.executarCancelamento(tenantId, consultaId, {}, { pacienteId }, 'paciente', true)
    );
    return { id: consulta.id, status: consulta.status };
  }

  async cancelarConsultaComoSistema(
    tenantId: string,
    consultaId: string,
    dados: CancelarConsultaAgendaDto,
    profissionalId: string,
    googleEventId: string
  ): Promise<ConsultaAgendaRespostaDto | undefined> {
    return this.executarCancelamento(tenantId, consultaId, dados, { profissionalId, googleEventId }, 'google', false);
  }

  private async executarCancelamento(
    tenantId: string,
    consultaId: string,
    dados: CancelarConsultaAgendaDto,
    escopo: {
      profissionalId?: string; pacienteId?: string; googleEventId?: string; pacienteResponsavelId?: string;
      aindaCabe?: (gerenciador: EntityManager) => Promise<boolean>;
    },
    origem: OrigemCancelamentoConsulta,
    propagarParaGoogle: boolean,
    permitirCancelamentoIdempotente = true
  ): Promise<ConsultaAgendaRespostaDto | undefined> {
    // R4-709-13: o número da escrita do cancelamento no Google é alocado sob o lock que cancela.
    let seqEscrita: string | undefined;
    const consulta = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(AgendaConsultaOrm);
      // CV-02b lote 2: cancelar continua em DELETION_PENDING (decisão de 2026-12-11) e responde 404 em DELETED.
      // A carteira do Professional (responsável, não arquivada) segue na mesma leitura travada da ficha. O
      // cancelamento vindo do Google não falha em ficha DELETED: não há nada a aplicar.
      const atual = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'cancelamento',
        escopo: { profissionalId: escopo.profissionalId, pacienteId: escopo.pacienteId, googleEventId: escopo.googleEventId },
        pacienteResponsavelId: escopo.pacienteResponsavelId,
        ignorarFichaBloqueada: origem === 'google'
      });
      if (!atual || (escopo.aindaCabe && !(await escopo.aindaCabe(gerenciador)))) return undefined;
      await this.bloquearAgendaProfissional(gerenciador, tenantId, atual.profissionalId);
      if (atual.status === 'cancelada' && permitirCancelamentoIdempotente) {
        if (propagarParaGoogle) seqEscrita = await alocarSeqEscritaGoogle(gerenciador, tenantId, atual.id);
        // R4-788-41: repetir o cancelamento ainda pode criar o primeiro aviso dele, para o contato de agora.
        if (origem === 'profissional' && (await fichaAceitaEfeitosExternos(gerenciador, tenantId, atual.pacienteId))) {
          await this.seguirContatosDaFicha(gerenciador, tenantId, atual);
        }
        return atual;
      }
      // R4-691-17: cancelamento vindo do Google para consulta concluída ou com falta é inaplicável, sem falhar.
      if (origem === 'google' && STATUS_CONSULTA_TERMINAIS.includes(atual.status)) return atual;
      if (STATUS_CONSULTA_TERMINAIS.includes(atual.status)) {
        throw new BadRequestException(
          permitirCancelamentoIdempotente
            ? 'Consulta encerrada nao pode ser cancelada.'
            : 'Consulta encerrada nao pode receber novo desfecho.'
        );
      }

      const motivo = textoOpcional(dados.motivo);
      atual.status = 'cancelada';
      atual.payload = this.adicionarHistorico(atual.payload, {
        acao: 'cancelada',
        origem,
        motivoRegistrado: Boolean(motivo),
        canceladaEm: new Date().toISOString()
      });
      atual.motivoCancelamentoCriptografado = motivo ? this.criptografia.criptografar(motivo) : undefined;
      const cancelada = await repositorio.save(atual);
      if (propagarParaGoogle) seqEscrita = await alocarSeqEscritaGoogle(gerenciador, tenantId, cancelada.id);
      await this.followups.reconciliarConsultaNaTransacao(gerenciador, tenantId, cancelada);
      await registrarEventoWebhook(gerenciador, tenantId, {
        evento: 'consulta.cancelada',
        recursoTipo: 'agenda_consulta',
        recursoId: cancelada.id,
        dados: {
          consultaId: cancelada.id,
          pacienteId: cancelada.pacienteId,
          profissionalId: cancelada.profissionalId,
          referenciaExterna: cancelada.referenciaExterna,
          inicioEm: cancelada.inicioEm.toISOString(),
          status: cancelada.status
        }
      });
      if (origem !== 'profissional') return cancelada;
      return this.gravarAvisosDoCancelamento(gerenciador, tenantId, cancelada);
    });

    if (!consulta) return undefined;
    if (!propagarParaGoogle) return this.mapearResposta(consulta);

    const credenciais = consulta.profissionalId
      ? await this.servicoConexao.obterConexaoAtiva(tenantId, consulta.profissionalId)
      : undefined;
    // CV-02b lote 2 (R4-691-01/09): estado da ficha relido na fronteira do Google, depois do commit.
    // - DELETION_PENDING (inclusive a que entrou nele depois do commit): remove o evento sem o aviso do Google
    //   aos convidados, como na notificação OctaClin;
    // - DELETED ou ausente: nenhum efeito externo e o 404 uniforme (sem devolver dados da ficha eliminada).
    const estadoFicha = await this.executorTenant.executar(tenantId, (gerenciador) =>
      lerEstadoFichaParaEfeitos(gerenciador, tenantId, consulta.pacienteId)
    );
    if (estadoFicha === 'indisponivel') return undefined;
    const notificarConvidados = estadoFicha === 'aceita';
    // R4-691-44: a espera pelo token OAuth pode durar o bastante para a ficha mudar. A decisão final
    // (avisar, remover sem aviso ou não chamar o Google) usa a leitura feita imediatamente antes do DELETE.
    const decidirAvisoNoEnvio = async (): Promise<'notificar' | 'silencioso' | 'abortar'> => {
      const estadoNoEnvio = await this.executorTenant.executar(tenantId, (gerenciador) =>
        lerEstadoFichaParaEfeitos(gerenciador, tenantId, consulta.pacienteId)
      );
      if (estadoNoEnvio === 'indisponivel') return 'abortar';
      return estadoNoEnvio === 'aceita' ? 'notificar' : 'silencioso';
    };
    const google = consulta.googleCalendarId && consulta.googleEventId
      ? await this.googleCalendar.cancelarEvento({
          consultaId: consulta.id,
          calendarId: consulta.googleCalendarId,
          eventId: consulta.googleEventId,
          credenciais,
          ...(notificarConvidados ? {} : { notificarConvidados: false }),
          decidirAvisoNoEnvio
        })
      : envioGoogleIncerto(consulta)
        // R4-709-49: um POST anterior sem resposta pode ter criado o evento: confere o id da consulta e apaga o ativo.
        ? await this.googleCalendar.cancelarEventoDaConsultaSemVinculo({
            consultaId: consulta.id,
            envioIncertoDesde: envioIncertoDesdeDaConsulta(consulta),
            credenciais,
            decidirAvisoNoEnvio
          })
        : { sincronizado: false as const, motivo: 'evento_google_ausente' };

    // R4-691-11: ficha eliminada durante a chamada ao Google → undefined (404 uniforme no chamador).
    let consultaFinal = await this.aplicarResultadoGoogle(
      tenantId,
      consulta.id,
      google,
      'cancelamento',
      iniciarCancelamentoGoogle(consulta, seqEscrita as string)
    );
    if (!consultaFinal) return undefined;

    if (origem === 'profissional') {
      consultaFinal = await this.notificarCancelamentoAoPaciente(tenantId, consultaFinal, google);
      if (!consultaFinal) return undefined;
    }

    return this.responderEstadoAtual(tenantId, consulta.id);
  }

  private async notificarCancelamentoAoPaciente(
    tenantId: string,
    consulta: AgendaConsultaOrm,
    google: ResultadoGoogleCalendar
  ): Promise<AgendaConsultaOrm | undefined> {
    // CV-02b lote 2 (opção C; R4-691-12): o estado da ficha é lido antes de qualquer retorno antecipado.
    // - DELETED ou ausente: undefined (404 uniforme no chamador, sem o DTO anterior);
    // - DELETION_PENDING: o cancelamento continua valendo e a consulta é devolvida, sem aviso ao paciente.
    const estadoFicha = await this.estadoFichaParaEfeitos(tenantId, consulta.pacienteId);
    if (estadoFicha === 'indisponivel') return undefined;
    if (estadoFicha !== 'aceita') return consulta;
    const contexto = this.contextoDeConsultaExistente(consulta, true);
    if (!contexto.emailContato && !contexto.whatsappContato) return consulta;
    const atuais = (consulta.notificacoes ?? {}) as NotificacoesConsultaAgenda;
    // R4-691-05: a ficha é relida antes de criar e antes de publicar cada canal, não só uma vez para o bloco.
    const resultados = await this.conferirAvisosGravados(
      tenantId,
      contexto,
      EVENTO_CONSULTA_CANCELADA,
      { email: atuais.cancelamentoEmail, whatsapp: atuais.cancelamentoWhatsapp }
    );
    // O resultado do Google já foi registrado pelo cancelamento; aqui só os avisos.
    const { consulta: gravada } = await this.persistirResultadoIntegracoes(tenantId, consulta.id, google, {
      tipo: 'cancelamento',
      versao: versaoAvisoConsulta(consulta, 'cancelamento'),
      canais: { cancelamentoEmail: resultados.email, cancelamentoWhatsapp: resultados.whatsapp },
      templates: { cancelamentoEmail: resultados.templates.email, cancelamentoWhatsapp: resultados.templates.whatsapp },
      origens: {
        cancelamentoEmail: idMensagemResultado(atuais.cancelamentoEmail),
        cancelamentoWhatsapp: idMensagemResultado(atuais.cancelamentoWhatsapp)
      }
    });
    if (gravada) await this.publicarAvisosGravados(tenantId, gravada, ['cancelamentoEmail', 'cancelamentoWhatsapp']);
    return gravada;
  }

  /** CV-04 fatia 4a: como na criação. Ficha em eliminação cancela sem avisar, e o resumo não muda. */
  private async gravarAvisosDoCancelamento(
    gerenciador: EntityManager,
    tenantId: string,
    consulta: AgendaConsultaOrm
  ): Promise<AgendaConsultaOrm> {
    if (!(await fichaAceitaEfeitosExternos(gerenciador, tenantId, consulta.pacienteId))) return consulta;
    await this.seguirContatosDaFicha(gerenciador, tenantId, consulta);
    const contexto = this.contextoDeConsultaExistente(consulta, true);
    if (!contexto.emailContato && !contexto.whatsappContato) return consulta;
    const gravar = async (tipo: 'email' | 'whatsapp') =>
      (await this.gravarAvisoNaTransacao(gerenciador, tenantId, tipo, contexto, EVENTO_CONSULTA_CANCELADA)).resultado;
    consulta.notificacoes = { ...(consulta.notificacoes ?? {}), cancelamentoEmail: await gravar('email'), cancelamentoWhatsapp: await gravar('whatsapp') };
    return gerenciador.getRepository(AgendaConsultaOrm).save(consulta);
  }

  private async criarRegistroInterno(
    tenantId: string,
    dados: CriarConsultaAgendaDto,
    usuario: UsuarioAutenticado,
    recorrenciaId?: string,
    antesDeGravar?: (gerenciador: EntityManager) => Promise<void>
  ): Promise<ContextoConsultaCriada> {
    const inicioEm = dataValida(dados.inicioEm);
    const fimEm = this.calcularFim(inicioEm, dados);
    if (fimEm <= inicioEm) throw new BadRequestException('Horario final deve ser posterior ao inicio da consulta.');
    this.exigirWhatsappComNumero(dados.whatsappContato);

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdDoUsuario = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const paciente = await exigirPacienteAgendavel(gerenciador, tenantId, dados.pacienteId, profissionalIdDoUsuario);
      await antesDeGravar?.(gerenciador);

      const profissionalId = profissionalIdDoUsuario ?? dados.profissionalId ?? paciente.profissionalResponsavelId;
      const profissional = profissionalId
        ? await gerenciador.getRepository(ProfissionalOrm).findOne({
            where: { id: profissionalId, tenantId, arquivadoEm: IsNull() }
          })
        : null;
      if (profissionalId && !profissional) throw new NotFoundException('Profissional nao encontrado.');
      await this.bloquearAgendaProfissional(gerenciador, tenantId, profissionalId);
      await this.validarConflitoHorario(gerenciador, tenantId, profissionalId, { inicioEm, fimEm });

      const pacienteNome = this.criptografia.descriptografar(paciente.nomeCriptografado);
      const profissionalNome = profissional ? this.criptografia.descriptografar(profissional.nomeCriptografado) : undefined;
      const daFicha = this.obterContatoPaciente(paciente);
      const emailContato = textoOpcional(dados.emailContato) ?? (daFicha.preferencias.email ? daFicha.email : undefined);
      const whatsappContato = textoOpcional(dados.whatsappContato) ?? (daFicha.preferencias.whatsapp ? daFicha.whatsapp : undefined);
      const teleconsulta = resolverTeleconsulta(dados);
      const financeiro = await this.resolverFinanceiroDaConsulta(gerenciador, tenantId, paciente.id, dados);
      const textoMensagem = this.montarTextoMensagem(pacienteNome, inicioEm, teleconsulta.linkTeleconsulta);
      const repositorio = gerenciador.getRepository(AgendaConsultaOrm);
      if (dados.referenciaExterna) {
        const existente = await repositorio.findOne({ where: { tenantId, referenciaExterna: dados.referenciaExterna } });
        if (existente) {
          await this.exigirConsultaNaCarteira(gerenciador, tenantId, usuario, existente);
          return {
            consulta: existente,
            pacienteNome: this.nomePacientePayload(existente),
            profissionalNome: this.nomeProfissionalPayload(existente),
            emailContato: this.emailContatoPayload(existente),
            whatsappContato: this.whatsappContatoPayload(existente),
            textoMensagem: typeof existente.payload?.textoMensagem === 'string' ? existente.payload.textoMensagem : '',
            reutilizada: true
          };
        }
      }
      const consulta = await this.salvarConsultaProtegidaContraSobreposicao(() =>
        repositorio.save(
          repositorio.create({
            tenantId,
            pacienteId: paciente.id,
            profissionalId,
            titulo: `Consulta - ${pacienteNome}`,
            inicioEm,
            fimEm,
            timezone: process.env.GOOGLE_CALENDAR_TIMEZONE ?? 'America/Sao_Paulo',
            status: 'agendada',
            modalidade: teleconsulta.modalidade,
            linkTeleconsulta: teleconsulta.linkTeleconsulta,
            local: textoOpcional(dados.local),
            observacoes: textoOpcional(dados.observacoes),
            referenciaExterna: dados.referenciaExterna?.trim(),
            recorrenciaId,
            ...financeiro,
            // Ainda sem escrita no Google: a marca cai se alguma ficar sem resposta (R4-756-01).
            googleEscritasRespondidas: true,
            googleDestinos: [],
            googleDestinosSeq: '0',
            notificacoes: {},
            payload: {
              pacienteNome,
              profissionalNome,
              emailContato,
              whatsappContato,
              ...this.origemDosContatos(daFicha, { email: this.normalizarEmail(emailContato), whatsapp: this.normalizarWhatsapp(whatsappContato) }),
              textoMensagem
            }
          })
        )
      );

      await this.followups.reconciliarConsultaNaTransacao(gerenciador, tenantId, consulta);

      await registrarEventoWebhook(gerenciador, tenantId, {
        evento: 'consulta.criada',
        recursoTipo: 'agenda_consulta',
        recursoId: consulta.id,
        dados: {
          consultaId: consulta.id,
          pacienteId: consulta.pacienteId,
          profissionalId: consulta.profissionalId,
          referenciaExterna: consulta.referenciaExterna,
          inicioEm: consulta.inicioEm.toISOString(),
          fimEm: consulta.fimEm.toISOString(),
          status: consulta.status
        }
      });

      const seqEscritaGoogle = await alocarSeqEscritaGoogle(gerenciador, tenantId, consulta.id);
      const contexto = { consulta, pacienteNome, profissionalNome, emailContato, whatsappContato, textoMensagem, seqEscritaGoogle };
      const desativada: ResultadoNotificacaoAgenda = { status: 'ignorado', motivo: 'notificacoes_desativadas' };
      if (dados.enviarNotificacoes === false) {
        consulta.notificacoes = { email: desativada, whatsapp: desativada };
        return { ...contexto, consulta: await repositorio.save(consulta) };
      }
      // R4-788-01: só o pedido. A consulta ainda pode mudar enquanto o Google responde.
      return { ...contexto, pedidoDeAvisos: await pedirAvisos(gerenciador, tenantId, consulta.id) };
    });
  }

  /**
   * Financeiro da consulta no momento em que ela nasce.
   *
   * Consulta vinculada a pacote entra com **valor zero** e forma `pacote`: o
   * dinheiro ja foi cobrado no pacote e contar de novo aqui inflaria o
   * faturamento do mes com atendimento que ninguem pagou duas vezes. A mesma
   * invariante esta no `check` da tabela — o servico so devolve mensagem melhor.
   */
  private async resolverFinanceiroDaConsulta(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    dados: CriarConsultaAgendaDto
  ): Promise<
    Pick<AgendaConsultaOrm, 'valorCentavos' | 'formaPagamento' | 'statusPagamento' | 'pagoEm' | 'pacoteId'>
  > {
    if (!dados.pacoteId) {
      return {
        valorCentavos: dados.valorCentavos ?? 0,
        formaPagamento: dados.formaPagamento,
        statusPagamento: 'pendente',
        pagoEm: undefined,
        pacoteId: undefined
      };
    }

    const pacote = await gerenciador.getRepository(PacoteSessaoOrm).findOne({
      where: { id: dados.pacoteId, tenantId, pacienteId, canceladoEm: IsNull() }
    });
    if (!pacote) throw new NotFoundException('Pacote de sessoes nao encontrado para este paciente.');
    if (pacoteVencido(pacote.validadeEm, new Date())) {
      throw new BadRequestException('Pacote de sessoes vencido. Contrate um novo pacote antes de agendar.');
    }

    const consultasDoPacote = await gerenciador.getRepository(AgendaConsultaOrm).find({
      where: { tenantId, pacoteId: pacote.id },
      select: { status: true },
      take: 500
    });
    const consumo = calcularConsumoPacote(
      pacote.sessoesContratadas,
      consultasDoPacote.map((consulta) => consulta.status)
    );
    if (consumo.esgotado) {
      throw new BadRequestException(
        `Pacote sem sessoes disponiveis (${consumo.consumidas} usadas e ${consumo.reservadas} agendadas de ${consumo.contratadas}).`
      );
    }

    // O status vem do pacote: quem deve, deve o pacote inteiro, nao a sessao.
    return {
      valorCentavos: 0,
      formaPagamento: 'pacote',
      statusPagamento: pacote.statusPagamento === 'pago' ? 'pago' : 'pendente',
      pagoEm: pacote.statusPagamento === 'pago' ? (pacote.pagoEm ?? new Date()) : undefined,
      pacoteId: pacote.id
    };
  }

  /**
   * CV-02b lote 2 (R4-691-03): gravar o resultado do Google trava ficha → consulta. Na remarcação (`escrita`), não
   * grava se a ficha deixou de aceitar escrita durante a chamada; no cancelamento (finalidade protetiva), grava
   * em DELETION_PENDING e não grava em DELETED. Sem gravar, devolve a consulta como está.
   */
  private async aplicarResultadoGoogle(
    tenantId: string,
    consultaId: string,
    google: ResultadoGoogleCalendar,
    finalidade: FinalidadeEscritaConsulta,
    escrita: EscritaGoogle
  ): Promise<AgendaConsultaOrm | undefined> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const consulta = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade,
        ignorarFichaBloqueada: true
      });
      // R4-691-11: sem gravar. DELETION_PENDING devolve a consulta; DELETED ou ausente, undefined.
      if (!consulta) {
        await observarEventoDoResultado(gerenciador, tenantId, consultaId, google);
        return lerConsultaSemGravar(gerenciador, tenantId, consultaId);
      }
      // R4-709-02/07/10/13: vínculo e resumo só por SQL explícito e com a precedência da escrita.
      await registrarResultadoGoogle(gerenciador, tenantId, consulta, google, escrita);
      return consulta;
    });
  }

  /** R4-779-11: o resultado não será gravado, mas o evento foi visto ativo. */
  private async observarSemGravar(tenantId: string, consultaId: string, google: ResultadoGoogleCalendar): Promise<void> {
    if (google.destinoComEvento === undefined) return;
    await this.executorTenant.executar(tenantId, (gerenciador) => observarEventoDoResultado(gerenciador, tenantId, consultaId, google));
  }

  private async validarConflitoHorario(
    gerenciador: EntityManager,
    tenantId: string,
    profissionalId: string | undefined,
    janela: JanelaConsulta,
    ignorarConsultaId?: string
  ) {
    if (!profissionalId) return;
    const consultas = await gerenciador.getRepository(AgendaConsultaOrm).find({
      where: { tenantId, profissionalId, status: In(STATUS_CONSULTA_ATIVOS) },
      take: 500
    });
    const conflitoConsulta = consultas.some(
      (consulta) =>
        consulta.id !== ignorarConsultaId &&
        consulta.inicioEm < janela.fimEm &&
        consulta.fimEm > janela.inicioEm
    );
    if (conflitoConsulta) throw new BadRequestException(MENSAGEM_CONFLITO_HORARIO);

    const conflitoExterno = await gerenciador.getRepository(AgendaBloqueioExternoOrm).exists({
      where: {
        tenantId,
        profissionalId,
        inicioEm: LessThan(janela.fimEm),
        fimEm: MoreThan(janela.inicioEm)
      }
    });
    if (conflitoExterno) throw new BadRequestException(MENSAGEM_CONFLITO_HORARIO);

    const conflitoManual = await gerenciador.getRepository(AgendaBloqueioManualOrm).exists({
      where: {
        tenantId,
        profissionalId,
        inicioEm: LessThan(janela.fimEm),
        fimEm: MoreThan(janela.inicioEm)
      }
    });
    if (conflitoManual) throw new BadRequestException(MENSAGEM_CONFLITO_HORARIO);
  }

  private async persistirResultadoIntegracoes(
    tenantId: string,
    consultaId: string,
    google: ResultadoGoogleCalendar,
    avisos: ResultadoAvisosReprocessados | undefined,
    escrita?: EscritaGoogle
  ): Promise<{ consulta: AgendaConsultaOrm | undefined; gravado: boolean }> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(AgendaConsultaOrm);
      // CV-02b lote 2 (como R4-684-06): gravar o resultado é escrita na ficha. Se ela entrou em eliminação
      // durante as chamadas externas, o resultado não é gravado.
      const consulta = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'escrita',
        ignorarFichaBloqueada: true
      });
      // R4-691-11: sem gravar, a consulta só volta se a ficha não foi eliminada (undefined → 404 no chamador).
      if (!consulta) {
        await observarEventoDoResultado(gerenciador, tenantId, consultaId, google);
        return { consulta: await lerConsultaSemGravar(gerenciador, tenantId, consultaId), gravado: false };
      }
      // R4-709-02/07/10/13: sem escrita (avisos do cancelamento), o Google já foi registrado por quem o chamou.
      if (escrita) await registrarResultadoGoogle(gerenciador, tenantId, consulta, google, escrita);
      if (avisos) {
        consulta.notificacoes = {
          ...this.mesclarAvisosReprocessados(
            consulta,
            avisos,
            await this.canaisComTemplateSuperado(gerenciador, tenantId, avisos),
            await this.canaisComFalhaVigente(gerenciador, tenantId, (consulta.notificacoes ?? {}) as NotificacoesConsultaAgenda, avisos.canais)
          )
        };
      }
      return { consulta: await repositorio.save(consulta), gravado: true };
    });
  }

  /**
   * R4-691-29: o resultado do reprocessamento é aplicado sobre os resultados lidos sob o lock de escrita, não
   * sobre a leitura anterior às chamadas externas. Canal sem resultado (conferência obsoleta) mantém o gravado, e
   * se a consulta mudou desde que esta operação montou o aviso, nenhum canal desta operação sobrescreve o
   * resultado mais recente: fica para o próximo reprocessamento.
   */
  private mesclarAvisosReprocessados(
    consulta: AgendaConsultaOrm,
    avisos: ResultadoAvisosReprocessados,
    superados: ReadonlySet<CanalAvisoAgenda>,
    falhasVigentes: ReadonlySet<CanalAvisoAgenda> = new Set()
  ): NotificacoesConsultaAgenda {
    const mescladas: NotificacoesConsultaAgenda = { ...((consulta.notificacoes ?? {}) as NotificacoesConsultaAgenda) };
    if (versaoAvisoConsulta(consulta, avisos.tipo) !== avisos.versao) return mescladas;
    for (const [canal, resultado] of Object.entries(avisos.canais) as Array<[CanalAvisoAgenda, ResultadoNotificacaoAgenda | null]>) {
      if (!resultado || superados.has(canal)) continue;
      // R4-691-37 / R4-703-01: falha ou pendente observado antes não rebaixa o envio já gravado (sob este lock)
      // para a mesma mensagem (duas operações que partiram do canal vazio compartilham o id pela chave).
      const gravado = mescladas[canal];
      if (naoRebaixaEnvio(gravado, resultado) || falhasVigentes.has(canal)) continue;
      // R4-691-46: sucessor gravado por outra operação depois da leitura desta não é sobrescrito.
      if (avisos.origens && canal in avisos.origens) {
        const gravadoId = idMensagemResultado(gravado);
        if (gravadoId && gravadoId !== avisos.origens[canal] && gravadoId !== idMensagemResultado(resultado)) continue;
      }
      mescladas[canal] = resultado;
    }
    return mescladas;
  }

  /**
   * R4-703-07: canais em que esta operação traz `pendente` para a mesma mensagem que o resumo, sob o lock da
   * consulta, registra em falha, e a mensagem continua em falha. O estado efetivo decide, não a falha lida antes:
   * uma retomada antiga não esconde uma falha posterior (F1 → retomada → F2), e a retomada que de fato devolveu a
   * mensagem à fila (`pendente`, `processando` ou já `enviado`) grava o resultado desta operação.
   * R4-703-11: lista explícita. `cancelado` (suprimida pelo worker), `falhou`, ausente ou qualquer outro estado
   * mantêm o resumo gravado. Leitura sem lock na linha da mensagem (o worker trava a mensagem antes da consulta;
   * travar aqui inverteria a ordem): o resultado é um retrato sob o lock da consulta.
   */
  private async canaisComFalhaVigente<C extends string>(
    gerenciador: EntityManager,
    tenantId: string,
    gravados: Partial<Record<C, ResultadoNotificacaoAgenda | undefined>>,
    resultados: Partial<Record<C, ResultadoNotificacaoAgenda | null | undefined>>
  ): Promise<Set<C>> {
    const falhas = new Set<C>();
    for (const canal of Object.keys(resultados) as C[]) {
      const mensagemId = pendenteContraFalha(gravados[canal], resultados[canal]);
      if (!mensagemId) continue;
      const mensagem = await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({
        select: { id: true, status: true },
        where: { id: mensagemId, tenantId }
      });
      if (!mensagem || !ESTADOS_QUE_PROVAM_RETOMADA.has(mensagem.status)) falhas.add(canal);
    }
    return falhas;
  }

  /**
   * R4-691-30: canais cujo resultado foi produzido com um template que mudou (ou sumiu) depois da conferência.
   * O worker vai suprimir esse aviso (template_alterado), então ele não é gravado: o canal mantém o que está
   * gravado, reprocessável, e não sobrescreve o resultado de uma operação que já usou o template atual. O
   * template é lido sob FOR SHARE depois do lock da consulta, como na conferência (consulta → template); a
   * edição de template não trava a consulta depois, então a ordem não forma ciclo.
   */
  private async canaisComTemplateSuperado(
    gerenciador: EntityManager,
    tenantId: string,
    avisos: ResultadoAvisosReprocessados
  ): Promise<Set<CanalAvisoAgenda>> {
    const superados = new Set<CanalAvisoAgenda>();
    for (const [canal, usado] of Object.entries(avisos.templates ?? {}) as Array<[CanalAvisoAgenda, TemplateDoAviso | undefined]>) {
      if (!usado || !avisos.canais[canal]) continue;
      const atual = await gerenciador.getRepository(TemplateMensagemOrm).findOne({
        where: { id: usado.id, tenantId },
        lock: { mode: 'pessimistic_read' }
      });
      if (!atual || revisaoTemplateMensagem(atual) !== usado.revisao) superados.add(canal);
    }
    return superados;
  }

  private async bloquearAgendaProfissional(
    gerenciador: EntityManager,
    tenantId: string,
    profissionalId: string | undefined
  ): Promise<void> {
    if (!profissionalId) return;
    await gerenciador.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [
      `octaclin:agenda:${tenantId}:${profissionalId}`
    ]);
  }

  private async salvarConsultaProtegidaContraSobreposicao(
    operacao: () => Promise<AgendaConsultaOrm>
  ): Promise<AgendaConsultaOrm> {
    try {
      return await operacao();
    } catch (erro) {
      if (this.ehViolacaoDaConstraintDeSobreposicao(erro)) {
        throw new BadRequestException(MENSAGEM_CONFLITO_HORARIO);
      }
      throw erro;
    }
  }

  private ehViolacaoDaConstraintDeSobreposicao(erro: unknown): boolean {
    if (!(erro instanceof QueryFailedError)) return false;

    const erroPostgres: unknown = erro.driverError;
    if (typeof erroPostgres !== 'object' || erroPostgres === null) return false;
    if (!('code' in erroPostgres) || !('constraint' in erroPostgres)) return false;

    return (
      erroPostgres.code === '23P01' &&
      erroPostgres.constraint === CONSTRAINT_SOBREPOSICAO_AGENDA
    );
  }

  private calcularFim(inicioEm: Date, dados: { fimEm?: string; duracaoMinutos?: number }) {
    return dados.fimEm
      ? dataValida(dados.fimEm)
      : new Date(inicioEm.getTime() + (dados.duracaoMinutos ?? 50) * 60 * 1000);
  }

  /** R4-709-03: decisão única sob o lock ficha → consulta, logo antes do PATCH (o adaptador relê a ficha depois). */
  private decisaoEscritaGoogle(tenantId: string, consultaId: string, escrita: EscritaGoogle) {
    return (destino?: string | null) =>
      this.executorTenant.executar(tenantId, (gerenciador) => decidirEscritaGoogle(gerenciador, tenantId, consultaId, escrita, destino));
  }

  /** R4-691-43: campos do evento do Google derivados da consulta (o mesmo conteúdo em PATCH e na vigência). */
  private conteudoEventoGoogle(consulta: AgendaConsultaOrm) {
    return {
      resumo: consulta.titulo,
      descricao: this.montarDescricaoEvento({
        consulta,
        pacienteNome: this.nomePacientePayload(consulta),
        profissionalNome: this.nomeProfissionalPayload(consulta),
        textoMensagem: ''
      }),
      inicioEm: consulta.inicioEm,
      fimEm: consulta.fimEm,
      timezone: consulta.timezone,
      local: consulta.local,
      emailConvidado: this.emailContatoPayload(consulta)
    };
  }

  private adicionarHistorico(payload: Record<string, unknown> | undefined, evento: Record<string, unknown>) {
    const historico = Array.isArray(payload?.historico) ? payload.historico : [];
    return {
      ...(payload ?? {}),
      historico: [...historico, evento]
    };
  }

  /**
   * CV-04 fatia 4a: grava o aviso de um canal na transação de quem chama, que já travou a ficha. Roda em um savepoint: um
   * erro desfaz só este aviso e deixa `falhou` sem id. Todas as leituras usam a mesma transação; nada externo é chamado, e
   * a publicação na fila fica para depois do commit. `novo`: a mensagem nasceu aqui.
   *
   * R4-788-06: a chave pode devolver um aviso que um reenvio manual já criou. Ele só vale com o conteúdo de agora; senão,
   * vale o substituto dele, e assim por diante. O aviso que não vale fica como está: o worker o confere e não o envia.
   * R4-788-18: antes de criar outro no lugar de um aviso que passou para outra ficha, o destino é conferido.
   * R4-788-09: se a chave aparecer entre a busca e a gravação, ela é procurada de novo e o aviso passa pela mesma conferência.
   */
  private async gravarAvisoNaTransacao(
    gerenciador: EntityManager,
    tenantId: string,
    tipo: 'email' | 'whatsapp',
    contexto: ContextoConsultaCriada,
    evento: string,
    /** Aviso do resumo que não vale mais. */
    anterior?: MensagemNotificacaoOrm
  ): Promise<AvisoDoCanal> {
    try {
      return await gerenciador.transaction(async (savepoint) => {
        const canais = await this.comunicacoes.listarCanais(tenantId, savepoint);
        const templates = await this.comunicacoes.listarTemplates(tenantId, savepoint);
        const preparado = this.prepararAviso(tipo, contexto, canais, templates, evento);
        if ('ignorado' in preparado) {
          return { resultado: await this.motivoSemContato(savepoint, tenantId, contexto.consulta, tipo, preparado.ignorado), novo: false };
        }
        const { dados } = preparado;
        let origem = await this.origemDoDestino(savepoint, tenantId, contexto.consulta, tipo, anterior);
        let mensagemId = anterior?.id;
        const mensagens = savepoint.getRepository(MensagemNotificacaoOrm);
        let chaveIdempotencia = await this.chaveAvisoInicial(tenantId, contexto.consulta, this.tipoAviso(evento), dados.canalId, savepoint);
        for (let lidos = 0; lidos < LIMITE_AVISOS_LIDOS; lidos += 1) {
          const existente = await mensagens.findOne({ where: { tenantId, chaveIdempotencia } });
          if (!existente) {
            if (origem === 'recusado') return { resultado: CANAL_RECUSADO, novo: false };
            const erro = ERRO_DO_CONTATO[origem];
            if (erro) return { resultado: { status: 'falhou', ...(mensagemId ? { mensagemId } : {}), erro }, novo: false };
            const conferirDestino = async () => origem;
            const criada = await savepoint
              .transaction((transacao) => this.comunicacoes.dispararAvisoAgenda(tenantId, { ...dados, chaveIdempotencia }, { transacao, conferirDestino }))
              .catch((erro: unknown) => {
                if (ehConflitoIdempotenciaMensagem(erro)) return undefined;
                throw erro;
              });
            if (criada === undefined) continue;
            if (!criada) return { resultado: { status: 'ignorado', motivo: 'ficha_indisponivel' }, novo: false };
            return { resultado: resultadoDaMensagem(criada), novo: true };
          }
          const vigente = await this.resultadoSeAindaVale(savepoint, tenantId, existente, contexto.consulta, this.tipoAviso(evento), templates);
          if (vigente) return { ...vigente, novo: false };
          origem = await this.origemDoDestino(savepoint, tenantId, contexto.consulta, tipo, existente);
          mensagemId = existente.id;
          chaveIdempotencia = chaveMensagemSubstituta(existente.id);
        }
        return { resultado: { status: 'falhou', erro: 'Avisos anteriores demais para conferir; reprocesse para tentar de novo.' }, novo: false };
      });
    } catch {
      // Texto fixo: o erro do banco pode citar o conteúdo da linha.
      return { resultado: { status: 'falhou', erro: 'Falha ao gravar o aviso; reprocesse para tentar de novo.' }, novo: false };
    }
  }

  /**
   * CV-04 fatia 4a (R4-788-06/08): o que o resumo deve mostrar de um aviso que já existe, ou `undefined` se ele não serve
   * mais. O conteúdo precisa ser o de agora. O aviso que saiu, ou pode ter saído, vale enquanto for o último que o paciente
   * recebeu no canal: nada é reenviado sem novo pedido, nem se ele foi cancelado depois. O que ainda não saiu vale se não
   * foi cancelado e se o modelo dele não mudou nem perdeu a aprovação (R4-788-10; a revisão do modelo não inclui a
   * aprovação, e o worker recusa WhatsApp sem ela), e se a mensagem ainda é da ficha da consulta: a associação manual de um
   * contato pode tê-la passado para outra, e o worker a recusaria (R4-788-18). Consulta que já começou ou foi encerrada não recebe mais agendamento
   * (R4-788-15). `emEnvio` (R4-788-24): o worker reservou o aviso e ainda não se sabe se ele saiu.
   */
  private async resultadoSeAindaVale(
    gerenciador: EntityManager,
    tenantId: string,
    mensagem: MensagemNotificacaoOrm,
    consulta: AgendaConsultaOrm,
    tipo: TipoAvisoConsulta,
    templates: TemplateMensagemOrm[]
  ): Promise<{ resultado: ResultadoNotificacaoAgenda; emEnvio: boolean } | undefined> {
    const doAviso = (aviso: Pick<MensagemNotificacaoOrm, 'id' | 'status'>) => ({ resultado: resultadoDaMensagem(aviso), emEnvio: aviso.status === 'processando' });
    const chaveVigente = this.criptografia.gerarChaveAvisoConsulta(tenantId, { consultaId: consulta.id, tipo, versao: versaoAvisoConsulta(consulta, tipo) });
    if (mensagem.chaveAvisoLogico !== chaveVigente) return undefined;
    if (mensagem.canalId && (mensagem.status === 'enviado' || mensagem.tentativaExternaEm)) {
      const ultima = await ultimaSaidaAvisoConsulta(gerenciador.getRepository(MensagemNotificacaoOrm), {
        tenantId, consultaId: consulta.id, canalId: mensagem.canalId, incluirTentativas: true
      });
      return ultima?.chaveAvisoLogico === chaveVigente ? doAviso(ultima) : undefined;
    }
    if (mensagem.status === 'cancelado' || mensagem.pacienteId !== consulta.pacienteId) return undefined;
    if (tipo === 'agendamento' && (consulta.inicioEm <= new Date() || STATUS_CONSULTA_TERMINAIS.includes(consulta.status))) return undefined;
    const modelo = templates.find(({ id }) => id === mensagem.templateId);
    if (!modelo || (modelo.canal === 'whatsapp' && !modelo.aprovado)) return undefined;
    const { revisaoTemplate, destino } = lerPayloadMensagem(mensagem, this.criptografia);
    if (revisaoTemplate !== revisaoTemplateMensagem(modelo)) return undefined;
    // R4-788-22/25: o contato da consulta já é o de agora (`seguirContatosDaFicha`). Aviso gravado para outro, com ou sem a marca de
    // origem, não serve mais: o worker o recusaria.
    if (modelo.canal === 'email' || modelo.canal === 'whatsapp') {
      const contato = modelo.canal === 'email' ? this.emailContatoPayload(consulta) : this.whatsappContatoPayload(consulta);
      if (normalizarDestino(modelo.canal, destino) !== normalizarDestino(modelo.canal, contato)) return undefined;
    }
    return doAviso(mensagem);
  }

  /**
   * R4-788-18: o aviso passou para outra ficha porque alguém associou o contato dele a ela. Antes de avisar de novo, o
   * destino guardado na consulta precisa ser o contato que a ficha da consulta tem agora: famílias dividem o número, e ele
   * pode continuar certo. Senão, nada sai para quem pode ser outra pessoa.
   *
   * R4-788-21/22: a partir daí, o aviso depende do contato da ficha até sair (`da_ficha`), e os próximos também: os que substituem
   * um aviso assim e os de uma consulta com o contato confirmado. A confirmação fica na consulta, por canal, desde que o contato
   * é copiado da ficha ou conferido nela, mesmo que seja igual ao que já estava guardado. Quem grava chama isto com a ficha travada.
   * R4-788-28: o contato que é o da ficha também respeita a recusa do canal pelo paciente (`recusado`).
   * R4-788-35: a consulta antiga pode guardar um valor que não é contato (`invalido`). Ele não é um campo vazio: a clínica quis outro
   * destino, e o da ficha não entra no lugar.
   * R4-788-41: consulta sem marca pergunta também aos avisos dela (`avisoDizDaFicha`). Toda gravação de aviso passa por aqui, então
   * nenhum caminho trata como digitado um contato que veio da ficha.
   */
  private async origemDoDestino(
    gerenciador: EntityManager,
    tenantId: string,
    consulta: AgendaConsultaOrm,
    tipo: 'email' | 'whatsapp',
    anterior?: MensagemNotificacaoOrm | null
  ): Promise<OrigemDoDestino> {
    const usado = this.contatoNormalizado(consulta, tipo);
    if (!usado && this.contatoInformado(consulta, tipo)) return 'invalido';
    const deOutraFicha = Boolean(anterior?.pacienteId) && anterior!.pacienteId !== consulta.pacienteId;
    const confirmado = contatoSegueFicha(consulta, tipo);
    const avisoDaFicha = async () => (Boolean(anterior) && lerPayloadMensagem(anterior!, this.criptografia).destinoDaFicha === true) ||
      (consulta.payload?.[`${tipo}ContatoDigitado`] !== true && Boolean(usado) && this.avisoDizDaFicha(gerenciador, tenantId, consulta, tipo, usado!));
    if (!deOutraFicha && !confirmado && !(await avisoDaFicha())) return 'livre';
    const naFicha = await this.contatoDaFicha(gerenciador, tenantId, consulta.pacienteId, tipo);
    if (!naFicha.contato || naFicha.contato !== usado) return 'perdido';
    if (!confirmado) await this.confirmarContato(gerenciador, tenantId, consulta, tipo, naFicha.contato);
    return naFicha.aceita ? 'da_ficha' : 'recusado';
  }

  /**
   * R4-788-22/23: a origem de cada contato, gravada com a consulta. O que veio da ficha, ou é igual ao dela agora, passa a segui-la.
   * O que foi digitado à parte fica marcado, e uma coincidência posterior não muda isso. Consulta sem nenhuma das duas marcas é
   * anterior a esta regra. R4-788-28: o contato da ficha é o que está gravado lá, mesmo que o paciente recuse o canal; o formulário
   * da agenda o preenche assim mesmo.
   */
  private origemDosContatos(daFicha: ContatosPorCanal, usados: ContatosPorCanal): Record<string, string | true> {
    const origem: Record<string, string | true> = {};
    for (const tipo of ['email', 'whatsapp'] as const) {
      const [naFicha, usado] = [daFicha[tipo], usados[tipo]];
      if (naFicha && usado === naFicha) origem[`${tipo}ContatoConfirmado`] = naFicha;
      else if (usado) origem[`${tipo}ContatoDigitado`] = true;
    }
    return origem;
  }

  /**
   * Fica em campo próprio: `emailContato` e `whatsappContato` entram na versão dos avisos, e trocá-los faria um aviso já enviado
   * sair de novo. Grava só esse campo: quem chama pode ter lido a consulta antes, sem lock. R4-788-30: a origem é uma só; a marca
   * de digitado sai junto.
   */
  private async confirmarContato(
    gerenciador: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, tipo: 'email' | 'whatsapp', contato: string
  ): Promise<void> {
    const [campo, digitado] = [`${tipo}ContatoConfirmado`, `${tipo}ContatoDigitado`];
    const { [digitado]: _digitado, ...payload } = consulta.payload ?? {};
    consulta.payload = { ...payload, [campo]: contato };
    await gerenciador.query(
      `update agenda_consultas set payload = (coalesce(payload, '{}'::jsonb) - $5::text) || jsonb_build_object($3::text, $4::text) where id = $1 and tenant_id = $2`,
      [consulta.id, tenantId, campo, contato, digitado]
    );
  }

  /**
   * R4-788-22: a consulta que usa o contato da ficha acompanha a troca dele antes de cada aviso novo, como os lembretes já fazem.
   * O contato digitado à parte fica como está, mesmo que a ficha venha a ter um igual (R4-788-23). Só na consulta anterior a essa
   * marca a igualdade com a ficha decide a origem. Sem contato na ficha, nada muda aqui; nesse caso e no do canal
   * recusado pelo paciente, `origemDoDestino` não deixa o aviso sair. Roda com a ficha e a consulta travadas.
   *
   * R4-788-31: canal sem contato na consulta é campo que a clínica deixou vazio, porque o digitado sempre fica guardado. Vale o da
   * ficha, assim que ela tiver um e o paciente aceitar o canal. Até lá a consulta continua sem ele, e o convite do Google também.
   * R4-788-35: vazio é não ter nada escrito. O valor que não é contato continua lá, e não abre caminho para o da ficha.
   *
   * R4-788-39: na consulta sem marca, a origem pode estar só no aviso já gravado para o mesmo contato (`avisoDizDaFicha`). Ela passa para
   * a consulta mesmo que a ficha não tenha contato agora: sem isso, o cancelamento sairia para o contato que o paciente tirou.
   */
  private async seguirContatosDaFicha(
    gerenciador: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, tipos: readonly CanalDoPedido[] = ['email', 'whatsapp']
  ): Promise<void> {
    for (const tipo of tipos) {
      const confirmado = consulta.payload?.[`${tipo}ContatoConfirmado`];
      const usado = this.contatoNormalizado(consulta, tipo);
      const { contato: naFicha, aceita } = await this.contatoDaFicha(gerenciador, tenantId, consulta.pacienteId, tipo);
      const semMarca = confirmado === undefined && consulta.payload?.[`${tipo}ContatoDigitado`] !== true;
      if (usado && semMarca && naFicha !== usado && (await this.avisoDizDaFicha(gerenciador, tenantId, consulta, tipo, usado))) {
        await this.confirmarContato(gerenciador, tenantId, consulta, tipo, naFicha ?? usado);
        continue;
      }
      const daFicha = !this.contatoInformado(consulta, tipo) ? aceita : confirmado === undefined
        ? semMarca && naFicha === usado
        : naFicha !== confirmado;
      if (naFicha && daFicha) await this.confirmarContato(gerenciador, tenantId, consulta, tipo, naFicha);
    }
  }

  /** R4-788-39: um aviso desta consulta, ainda desta ficha, foi gravado para este contato porque ele era o da ficha. */
  private async avisoDizDaFicha(
    gerenciador: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, tipo: 'email' | 'whatsapp', contato: string
  ): Promise<boolean> {
    const canais = await gerenciador.getRepository(CanalNotificacaoOrm).find({ select: { id: true }, where: { tenantId, tipo } });
    if (!canais.length) return false;
    const avisos = await gerenciador.getRepository(MensagemNotificacaoOrm).find({
      where: { tenantId, avisoConsultaId: consulta.id, pacienteId: consulta.pacienteId, canalId: In(canais.map(({ id }) => id)) }
    });
    return avisos.some((aviso) => {
      const { destino, destinoDaFicha } = lerPayloadMensagem(aviso, this.criptografia);
      return destinoDaFicha === true && normalizarDestino(tipo, destino) === contato;
    });
  }

  /** O que está escrito no contato da consulta, mesmo que não seja um contato (R4-788-35). */
  private contatoInformado(consulta: AgendaConsultaOrm, tipo: 'email' | 'whatsapp'): string | undefined {
    return textoOpcional(tipo === 'email' ? this.emailContatoPayload(consulta) : this.whatsappContatoPayload(consulta));
  }

  private contatoNormalizado(consulta: AgendaConsultaOrm, tipo: 'email' | 'whatsapp'): string | undefined {
    return normalizarDestino(tipo, this.contatoInformado(consulta, tipo));
  }

  /** R4-788-35: o WhatsApp sem número nenhum é erro de preenchimento, e não um campo vazio. */
  private exigirWhatsappComNumero(whatsapp?: string): void {
    if (textoOpcional(whatsapp) && !this.normalizarWhatsapp(whatsapp)) {
      throw new BadRequestException('O WhatsApp informado não tem número. Corrija ou deixe o campo em branco.');
    }
  }

  /** O contato gravado na ficha, e se o paciente aceita o canal. */
  private async contatoDaFicha(gerenciador: EntityManager, tenantId: string, pacienteId: string, tipo: 'email' | 'whatsapp') {
    const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
      select: { id: true, contatoCriptografado: true },
      where: { id: pacienteId, tenantId }
    });
    if (!ficha) return { aceita: false };
    const { preferencias, ...contatos } = this.obterContatoPaciente(ficha);
    return { contato: contatos[tipo], aceita: preferencias[tipo] };
  }

  /** R4-788-31: sem contato na consulta porque o paciente recusa o canal: o motivo que a agenda mostra é a recusa. */
  private async motivoSemContato(
    gerenciador: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, tipo: 'email' | 'whatsapp', ignorado: ResultadoNotificacaoAgenda
  ): Promise<ResultadoNotificacaoAgenda> {
    if (ignorado.status !== 'ignorado' || ignorado.motivo !== 'contato_ausente') return ignorado;
    const { contato, aceita } = await this.contatoDaFicha(gerenciador, tenantId, consulta.pacienteId, tipo);
    return contato && !aceita ? CANAL_RECUSADO : ignorado;
  }

  /**
   * R4-788-18: no reenvio pedido pela clínica, o WhatsApp da ficha passa a ser o da consulta quando o aviso não enviado passou
   * para outra ficha. A consulta que já usava o contato da ficha acompanha a troca, tenha ou não saído um aviso antes
   * (R4-788-21/22). Sem contato na ficha, nada muda, e o canal continua em falha. Roda com a ficha e a consulta travadas.
   */
  private async adotarContatoDaFicha(gerenciador: EntityManager, tenantId: string, consulta: AgendaConsultaOrm): Promise<void> {
    await this.seguirContatosDaFicha(gerenciador, tenantId, consulta);
    const resumo = (consulta.notificacoes ?? {}) as NotificacoesConsultaAgenda;
    const mensagemId = idMensagemResultado(consulta.status === 'cancelada' ? resumo.cancelamentoWhatsapp : resumo.whatsapp);
    const mensagem = mensagemId ? await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({ where: { id: mensagemId, tenantId } }) : null;
    if (mensagem?.status === 'enviado' || (await this.origemDoDestino(gerenciador, tenantId, consulta, 'whatsapp', mensagem)) !== 'perdido') return;
    const { contato: naFicha } = await this.contatoDaFicha(gerenciador, tenantId, consulta.pacienteId, 'whatsapp');
    if (naFicha) await this.confirmarContato(gerenciador, tenantId, consulta, 'whatsapp', naFicha);
  }

  /**
   * CV-04 fatia 4a (R4-788-01/04/05): atende o pedido de avisos de uma consulta criada. Numa transação só, com a ficha, a
   * consulta e o pedido travados: relê a consulta, grava as mensagens com o conteúdo de agora e encerra o pedido. Quem
   * remarca, cancela ou elimina vem inteiro antes ou inteiro depois. O canal que falhar continua no pedido, sozinho; os
   * outros não são refeitos. R4-788-24: o canal com um aviso nas mãos do worker também continua, até se saber se ele saiu; o que não
   * saiu pode precisar de outro, e a espera não gasta tentativa. Se outra tentativa assumiu o pedido, não faz nada. R4-788-08: depois do commit, só vai para a
   * fila o aviso que nasceu aqui; o que já existia tem a própria outbox (e, se a fila o perdeu, a recuperação de
   * `ProcessadorOutboxComunicacoes`), e o que falhou espera um novo pedido da clínica.
   */
  async emitirAvisosPedidos(tenantId: string, consultaId: string, pedido: PedidoDeAvisos): Promise<void> {
    const emitida = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const consulta = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'escrita',
        ignorarFichaBloqueada: true
      }).catch((erro: unknown) => {
        if (erro instanceof NotFoundException) return undefined;
        throw erro;
      });
      const canais = await travarPedidoDeAvisos(gerenciador, tenantId, pedido);
      if (!canais) return undefined;
      const faltam: CanalDoPedido[] = [];
      const emEspera: CanalDoPedido[] = [];
      const novos: CanalDoPedido[] = [];
      if (consulta) {
        await this.seguirContatosDaFicha(gerenciador, tenantId, consulta);
        const resumo: NotificacoesConsultaAgenda = { ...((consulta.notificacoes ?? {}) as NotificacoesConsultaAgenda) };
        for (const canal of canais) {
          const { resultado, novo, emEnvio } = await this.conferirContatoDoAviso(gerenciador, tenantId, consulta, canal,
            await this.emitirAvisoDoCanal(gerenciador, tenantId, consulta, canal, resumo[canal]));
          // R4-788-34: a falha por contato perdido também fica no pedido. O worker cancela a mensagem dela, que não aparece na central.
          if (resultado.status === 'falhou' && (!resultado.mensagemId || ehErroDoContato(resultado))) {
            // O reenvio pela tela continua do último aviso conhecido; a falha não apaga essa referência.
            const mensagemId = resultado.mensagemId ?? idMensagemResultado(resumo[canal]);
            resumo[canal] = mensagemId ? { ...resultado, mensagemId } : resultado;
            faltam.push(canal);
          } else resumo[canal] = resultado;
          if (emEnvio) emEspera.push(canal);
          if (novo) novos.push(canal);
        }
        consulta.notificacoes = { ...resumo };
        await gerenciador.getRepository(AgendaConsultaOrm).save(consulta);
      }
      await devolverOuEncerrarPedido(gerenciador, tenantId, pedido, { faltam, emEspera });
      return consulta && { consulta, novos };
    });
    if (emitida) await this.publicarAvisosGravados(tenantId, emitida.consulta, emitida.novos);
  }

  /**
   * R4-788-34: o aviso que já estava na fila só serve ao pedido se a ficha ainda tem o contato dele; senão, o worker vai cancelá-lo.
   * A mensagem fica como está, e o resumo continua apontando para ela: se o contato voltar antes da entrega, é ela que sai.
   * R4-788-36: a origem pode estar só na mensagem, gravada antes de a consulta guardá-la.
   */
  private async conferirContatoDoAviso(
    gerenciador: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, canal: CanalDoPedido, aviso: AvisoDoCanal
  ): Promise<AvisoDoCanal> {
    if (aviso.novo || aviso.emEnvio || aviso.resultado.status !== 'pendente') return aviso;
    const { mensagemId } = aviso.resultado;
    const mensagem = await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({ where: { id: mensagemId, tenantId } });
    const erro = ERRO_DO_CONTATO[await this.origemDoDestino(gerenciador, tenantId, consulta, canal, mensagem)];
    return erro ? { resultado: { status: 'falhou', mensagemId, erro }, novo: false } : aviso;
  }

  /**
   * R4-788-37: o pedido que falhou não é mais atendido, mas a mensagem dele pode sair depois, se o contato voltar a tempo. O canal que
   * já tem o aviso de agora entregue sai do pedido; o que ainda precisa de tratamento continua lá, e a central só mostra esse.
   */
  async baixarFalhasEntregues(tenantId: string): Promise<void> {
    const candidatos = await this.executorTenant.executar(tenantId, (gerenciador) => listarFalhasComEnvio(gerenciador, tenantId));
    for (const { id, consultaId } of candidatos) {
      await this.executorTenant.executar(tenantId, async (gerenciador) => {
        // Consulta e depois pedido, na ordem de quem o atende. Quem remarca espera, e grava os próprios avisos.
        const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({ where: { id: consultaId, tenantId }, lock: { mode: 'pessimistic_read' } });
        const canais = consulta && await travarPedidoEmFalha(gerenciador, tenantId, id);
        if (!canais) return;
        const resumo = (consulta.notificacoes ?? {}) as NotificacoesConsultaAgenda;
        const faltam: CanalDoPedido[] = [];
        for (const canal of canais) {
          const mensagemId = idMensagemResultado(resumo[canal]);
          const mensagem = mensagemId && await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({ where: { id: mensagemId, tenantId } });
          const vigente = mensagem ? await this.resultadoSeAindaVale(gerenciador, tenantId, mensagem, consulta, 'agendamento', []) : undefined;
          if (vigente?.resultado.status !== 'enviado') faltam.push(canal);
        }
        if (faltam.length < canais.length) await manterSoAsFalhas(gerenciador, tenantId, id, faltam);
      });
    }
  }

  private async emitirAvisoDoCanal(
    gerenciador: EntityManager,
    tenantId: string,
    consulta: AgendaConsultaOrm,
    canal: CanalDoPedido,
    atual: ResultadoNotificacaoAgenda | undefined
  ): Promise<AvisoDoCanal> {
    // Com o pedido aberto, a clínica pode ter reenviado pela tela. O aviso que ainda vale fica, com a situação dele agora.
    const mensagemId = idMensagemResultado(atual);
    const mensagem = mensagemId &&
      await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({ where: { id: mensagemId, tenantId } });
    if (mensagem) {
      const templates = await this.comunicacoes.listarTemplates(tenantId, gerenciador);
      const vigente = await this.resultadoSeAindaVale(gerenciador, tenantId, mensagem, consulta, 'agendamento', templates);
      if (vigente) return { ...vigente, novo: false };
    }
    if (STATUS_CONSULTA_TERMINAIS.includes(consulta.status)) return { resultado: { status: 'ignorado', motivo: 'consulta_encerrada' }, novo: false };
    return this.gravarAvisoNaTransacao(gerenciador, tenantId, canal, this.contextoDeConsultaExistente(consulta, false), EVENTO_CONSULTA_AGENDADA, mensagem || undefined);
  }

  /**
   * CV-04 fatia 4a: publica na fila os avisos que o resumo gravado mostra pendentes. É só um adiantamento: a mensagem
   * tem outbox, e a rodada dela publica o que faltar. Por isso a falha não vira erro nem muda o resumo.
   */
  private async publicarAvisosGravados(tenantId: string, consulta: AgendaConsultaOrm, canais: CanalAvisoAgenda[]): Promise<void> {
    const resumo = (consulta.notificacoes ?? {}) as NotificacoesConsultaAgenda;
    try {
      for (const canal of canais) {
        const mensagemId = resumo[canal]?.status === 'pendente' ? idMensagemResultado(resumo[canal]) : undefined;
        if (!mensagemId) continue;
        if (!(await this.fichaAindaAceitaEfeitos(tenantId, consulta.pacienteId))) return;
        await this.comunicacoes.publicarEventoNotificacao(tenantId, mensagemId);
      }
    } catch {
      // Sem log: a rodada da outbox publica.
    }
  }

  /**
   * CV-04 fatia 4a: confere, depois das chamadas externas, os avisos gravados com o cancelamento. R4-691-35: cancelar
   * (inclusive de novo) não é reprocessamento explícito. A falha aqui não derruba a operação: a consulta e
   * os avisos já estão no banco, o resumo fica como está e o worker confere cada mensagem antes de enviar.
   */
  private async conferirAvisosGravados(
    tenantId: string,
    contexto: ContextoConsultaCriada,
    evento: string,
    atuais: { email?: ResultadoNotificacaoAgenda; whatsapp?: ResultadoNotificacaoAgenda }
  ): Promise<NotificacoesReprocessadas> {
    try {
      return await this.reprocessarNotificacoes(tenantId, contexto, evento, atuais, 'automatica', () =>
        this.fichaAindaAceitaEfeitos(tenantId, contexto.consulta.pacienteId)
      );
    } catch {
      return { email: null, whatsapp: null, templates: {} };
    }
  }

  private async reprocessarNotificacoes(
    tenantId: string,
    contexto: ContextoConsultaCriada,
    evento: string,
    atuais: { email?: ResultadoNotificacaoAgenda; whatsapp?: ResultadoNotificacaoAgenda },
    intencao: IntencaoPublicacaoAviso,
    podeDespachar?: () => Promise<boolean>
  ): Promise<NotificacoesReprocessadas> {
    const [canais, templates] = await Promise.all([
      this.comunicacoes.listarCanais(tenantId),
      this.comunicacoes.listarTemplates(tenantId)
    ]);
    return {
      templates: this.templatesDoAviso(templates, evento),
      email: await this.reprocessarNotificacao(
        tenantId,
        'email',
        contexto,
        canais,
        templates,
        evento,
        atuais.email,
        intencao,
        podeDespachar
      ),
      whatsapp: await this.reprocessarNotificacao(
        tenantId,
        'whatsapp',
        contexto,
        canais,
        templates,
        evento,
        atuais.whatsapp,
        intencao,
        podeDespachar
      )
    };
  }

  /**
   * R4-788-38: o contato pode mudar na ficha depois que a consulta foi lida. Se o canal ficou sem aviso por causa dele, a consulta e a
   * ficha são relidas sob trava. Com outro contato, o canal é refeito, uma vez, no mesmo pedido. R4-788-40/42: a recusa e a falta do
   * contato também mudam; se o de antes voltou à ficha ou o paciente aceita agora, o canal é refeito mesmo com o contato igual.
   */
  private async reprocessarNotificacao(
    tenantId: string,
    tipo: 'email' | 'whatsapp',
    contexto: ContextoConsultaCriada,
    ...resto: [CanalNotificacaoOrm[], TemplateMensagemOrm[], string, ResultadoNotificacaoAgenda | undefined, IntencaoPublicacaoAviso, (() => Promise<boolean>)?]
  ): Promise<ResultadoNotificacaoAgenda | null> {
    const resultado = await this.reprocessarCanal(tenantId, tipo, contexto, ...resto);
    const motivo = resultado?.status === 'ignorado' ? resultado.motivo : undefined;
    if (!resultado || !(motivo === 'preferencia_desativada' || motivo === 'contato_ausente' || ehErroDoContato(resultado))) return resultado;
    const consulta = await this.consultaComContatoDeAgora(tenantId, contexto.consulta, tipo);
    if (!consulta) return resultado;
    const contatos = { emailContato: this.emailContatoPayload(consulta), whatsappContato: this.whatsappContatoPayload(consulta) };
    return this.reprocessarCanal(tenantId, tipo, { ...contexto, consulta, ...contatos }, ...resto);
  }

  /**
   * A consulta relida com o contato que a ficha tem agora, se ele for outro ou se for o de antes, já autorizado. O conteúdo do aviso
   * precisa continuar igual.
   */
  private async consultaComContatoDeAgora(
    tenantId: string, lida: AgendaConsultaOrm, tipo: 'email' | 'whatsapp'
  ): Promise<AgendaConsultaOrm | undefined> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const consulta = await travarConsultaComFicha(gerenciador, tenantId, lida.id, { finalidade: 'escrita', ignorarFichaBloqueada: true });
      if (!consulta || consulta.status !== lida.status) return undefined;
      const aviso: TipoAvisoConsulta = consulta.status === 'cancelada' ? 'cancelamento' : 'agendamento';
      if (versaoAvisoConsulta(consulta, aviso) !== versaoAvisoConsulta(lida, aviso)) return undefined;
      await this.seguirContatosDaFicha(gerenciador, tenantId, consulta, [tipo]);
      if (this.contatoNormalizado(consulta, tipo) !== this.contatoNormalizado(lida, tipo)) return consulta;
      return (await this.origemDoDestino(gerenciador, tenantId, consulta, tipo)) === 'da_ficha' ? consulta : undefined;
    });
  }

  private async reprocessarCanal(
    tenantId: string,
    tipo: 'email' | 'whatsapp',
    contexto: ContextoConsultaCriada,
    canais: CanalNotificacaoOrm[],
    templates: TemplateMensagemOrm[],
    evento: string,
    atual: ResultadoNotificacaoAgenda | undefined,
    intencao: IntencaoPublicacaoAviso,
    podeDespachar?: () => Promise<boolean>
  ): Promise<ResultadoNotificacaoAgenda | null> {
    // R4-691-31: resultado só preservado (já enviado ou ignorado em definitivo) não volta como resultado novo:
    // null mantém o que estiver gravado sob o lock da gravação, inclusive um resultado mais recente.
    if (atual?.status === 'enviado') return null;
    if (atual?.status === 'ignorado' && !IGNORADOS_REAVALIAVEIS.has(atual.motivo)) return null;
    if (atual?.status === 'pendente' && !atual.mensagemId) return null;
    // R4-691-31: o pendente também passa pela conferência. O worker pode ter suprimido a mensagem (template ou
    // consulta mudaram), e então o canal é recuperado com um aviso atual em vez de ficar pendente para sempre.
    if ((atual?.status === 'falhou' || atual?.status === 'pendente') && atual.mensagemId) {
      // R4-691-02/05: republicar também é efeito; ficha que deixou de aceitar efeitos mantém o resultado atual.
      if (podeDespachar && !(await podeDespachar())) return null;
      return this.percorrerCadeiaDoAviso(
        tenantId, tipo, contexto, canais, templates, evento, atual.mensagemId, atual, intencao, podeDespachar
      );
    }
    return this.criarPrimeiroAviso(tenantId, tipo, contexto, canais, templates, evento, podeDespachar);
  }

  /**
   * R4-691-42: primeira criação automática do aviso de um canal. A chave de idempotência é estável por tenant
   * (índice único), consulta, aviso lógico (tipo e versão) e canal: duas operações que leem o canal vazio pedem a
   * mesma mensagem. A mensagem devolvida pela chave pode ser de outra operação (já enviada, em envio, em falha), então
   * passa pela mesma conferência do caminho automático antes de ser publicada (como o substituto, R4-691-27).
   */
  private async criarPrimeiroAviso(
    tenantId: string,
    tipo: 'email' | 'whatsapp',
    contexto: ContextoConsultaCriada,
    canais: CanalNotificacaoOrm[],
    templates: TemplateMensagemOrm[],
    evento: string,
    podeDespachar?: () => Promise<boolean>
  ): Promise<ResultadoNotificacaoAgenda | null> {
    const criado = await this.enviarNotificacao(
      tenantId, tipo, contexto, canais, templates, evento, podeDespachar,
      (canalId) => this.chaveAvisoInicial(tenantId, contexto.consulta, this.tipoAviso(evento), canalId),
      false
    );
    if (criado.status !== 'pendente' || !criado.mensagemId) return criado;
    try {
      // R4-703-01: conferência obsoleta (consulta ou template mudaram no meio) ou ficha bloqueada volta null: nada
      // foi publicado e o canal mantém o que estiver gravado sob o lock da gravação, inclusive um resultado mais
      // recente. A mensagem criada fica com a outbox, e o worker a confere de novo antes de enviar.
      return await this.percorrerCadeiaDoAviso(
        tenantId, tipo, contexto, canais, templates, evento, criado.mensagemId, undefined, 'automatica', podeDespachar
      );
    } catch {
      // R4-703-02: a mensagem e a outbox já foram gravadas. Falha da conferência não derruba a operação (a consulta
      // ou o cancelamento já foram gravados): o id fica em falha, e o reprocessamento confere o mesmo id.
      return { status: 'falhou', mensagemId: criado.mensagemId, erro: 'Conferência do aviso falhou; reprocesse para tentar de novo.' };
    }
  }

  /**
   * R4-691-42: chave da primeira mensagem do aviso. Deriva só do índice cego HMAC do aviso lógico (a versão é hash
   * de PII e nunca entra em claro) e do id do canal; o resultado é um hash, sem id de consulta.
   * R4-703-04: e da âncora da ocorrência, a última saída no canal de outro aviso lógico da consulta. No A → B → A,
   * a volta a A não reaproveita a mensagem do primeiro A (já enviada): ganha outra. Operações concorrentes da mesma
   * volta leem a mesma âncora e pedem a mesma mensagem; o A que sai depois não muda a âncora da própria ocorrência.
   * Corrida residual (a âncora muda entre a leitura e a criação): o worker continua suprimindo o aviso cuja última
   * saída já é o mesmo aviso lógico.
   */
  private async chaveAvisoInicial(
    tenantId: string,
    consulta: AgendaConsultaOrm,
    tipoAviso: TipoAvisoConsulta,
    canalId: string,
    transacao?: EntityManager
  ): Promise<string> {
    const versao = versaoAvisoConsulta(consulta, tipoAviso);
    const indice = this.criptografia.gerarChaveAvisoConsulta(tenantId, { consultaId: consulta.id, tipo: tipoAviso, versao });
    const ancora = await this.comunicacoes.ancoraOcorrenciaAvisoConsulta(tenantId, {
      consultaId: consulta.id, canalId, tipo: tipoAviso, versao
    }, transacao);
    return `aviso-inicial:${createHash('sha256').update(`aviso-inicial:v2\0${canalId}\0${indice}\0${ancora ?? '-'}`).digest('hex')}`;
  }

  /**
   * R4-691-18/21/24/27: segue a cadeia de substitutos a partir de `eloInicial` e decide o que fazer com o elo atual
   * (republicar, substituir, preservar a falha, registrar o envio). `atual` é o resultado gravado no canal, se houver.
   */
  private async percorrerCadeiaDoAviso(
    tenantId: string,
    tipo: 'email' | 'whatsapp',
    contexto: ContextoConsultaCriada,
    canais: CanalNotificacaoOrm[],
    templates: TemplateMensagemOrm[],
    evento: string,
    eloInicial: string,
    atual: ResultadoNotificacaoAgenda | undefined,
    intencao: IntencaoPublicacaoAviso,
    podeDespachar?: () => Promise<boolean>
  ): Promise<ResultadoNotificacaoAgenda | null> {
    const pendenteGravado = atual?.status === 'pendente' ? atual.mensagemId : undefined;
    // R4-691-18: o worker envia o payload gravado na mensagem. Se a consulta mudou (horário, tipo de aviso)
    // desde então, a mensagem antiga é cancelada e sai uma nova com o conteúdo atual.
    const template = this.selecionarTemplateNotificacao(templates, tipo, evento);
    const esperado = this.camposConferidosDoAviso(contexto, evento, template);
    let elo = eloInicial;
    for (let tentativa = 0; tentativa < LIMITE_SUBSTITUICOES_AVISO; tentativa += 1) {
      const { decisao, mensagemId, situacao } = await this.comunicacoes.conferirMensagemParaRepublicar(tenantId, elo, esperado, template?.id, {
        preservarFalha: intencao !== 'reprocessamento',
        pacienteId: contexto.consulta.pacienteId,
        contato: {
          tipo, destino: tipo === 'email' ? contexto.emailContato : contexto.whatsappContato
        }
      });
      // R4-691-36: no caminho automático, o elo em falha com conteúdo divergente não é substituído; o canal
      // fica em falha, reprocessável pela ação explícita.
      if (decisao === 'falha_preservada') {
        if (atual?.status === 'falhou' && atual.mensagemId === mensagemId) return null;
        return { status: 'falhou', mensagemId, erro: 'Envio anterior falhou; reprocesse para tentar de novo.' };
      }
      // R4-691-29: esta operação ficou para trás (consulta ou template mudaram). Nada é criado nem cancelado,
      // e o resultado gravado (possivelmente por uma operação mais recente) é preservado (null).
      if (decisao === 'obsoleto') return null;
      // R4-691-21: o worker já está enviando um elo da cadeia; nada novo agora, a próxima conferência decide.
      if (decisao === 'em_envio') {
        // O pendente gravado já está com o worker: nada muda no resultado.
        if (pendenteGravado) return null;
        return { status: 'falhou', mensagemId, erro: 'Envio anterior ainda em andamento.' };
      }
      // R4-691-24: o elo atual da cadeia já saiu com o conteúdo de agora.
      if (decisao === 'enviada') return { status: 'enviado', mensagemId };
      // R4-691-39/46: um elo anterior da mesma cadeia já foi entregue. O automático não cria outro aviso, e o
      // resumo continua no elo atual (em falha, reprocessável): a ação explícita confere esse id.
      if (decisao === 'entrega_anterior') {
        if (atual?.status === 'falhou' && atual.mensagemId === mensagemId) return null;
        return { status: 'falhou', mensagemId, erro: 'Aviso anterior já entregue; reprocesse para enviar de novo.' };
      }
      if (decisao === 'republicar') {
        const explicito = intencao === 'reprocessamento';
        const pendenteVigente = mensagemId === pendenteGravado && situacao !== 'falhou';
        // O pendente gravado continua valendo e ainda aguarda o worker: o automático não publica de novo nem regrava.
        if (pendenteVigente && !explicito) return null;
        // R4-691-35: fora do reprocessamento explícito, mensagem em falha final não volta à fila (evita nova
        // tentativa externa após falha ambígua); o canal fica em falha, reprocessável pela ação explícita.
        if (situacao === 'falhou' && !explicito) {
          if (atual?.status === 'falhou' && atual.mensagemId === mensagemId) return null;
          return { status: 'falhou', mensagemId, erro: 'Envio anterior falhou; reprocesse para tentar de novo.' };
        }
        // R4-691-41: a conferência leu consulta, template e cadeia; a ficha pode ter mudado nesse meio-tempo.
        // Releitura imediatamente antes de mexer na fila; ficha bloqueada mantém o resultado gravado.
        if (podeDespachar && !(await podeDespachar())) return null;
        try {
          // R4-691-32/33: só o reprocessamento explícito retoma o job retido; o resto publica de forma idempotente.
          if (explicito && pendenteVigente) {
            // R4-703-03/05: o reprocessamento explícito recupera o pendente vigente pelo mesmo id (a outbox pode ter
            // esgotado as tentativas sem enfileirar), sem autorizar reenvio: o worker continua tratando a mensagem
            // como automática e a suprime se outro id do mesmo aviso lógico já saiu. Indisponível: confere de novo
            // o mesmo elo; em envio: o worker está com ela e o gravado fica.
            const recuperacao = await this.comunicacoes.recuperarEventoNotificacao(tenantId, mensagemId);
            if (recuperacao === 'indisponivel') {
              elo = mensagemId;
              continue;
            }
            if (recuperacao === 'em_envio') return null;
          } else if (explicito) {
            // R4-691-49 (rodada 25): entre a conferência e a marca explícita o worker pode ter suprimido ou
            // enviado o id. Indisponível: confere de novo o mesmo elo (vira `substituir` ou `enviada`). Em envio:
            // o worker está com ele, nada foi retomado.
            const retomada = await this.comunicacoes.retomarEventoNotificacao(tenantId, mensagemId);
            if (retomada === 'indisponivel') {
              elo = mensagemId;
              continue;
            }
            if (retomada === 'em_envio') {
              if (pendenteGravado === mensagemId) return null;
              return { status: 'falhou', mensagemId, erro: 'Envio anterior ainda em andamento.' };
            }
          } else await this.comunicacoes.publicarEventoNotificacao(tenantId, mensagemId);
          return { status: 'pendente', mensagemId };
        } catch (erro) {
          return {
            status: 'falhou',
            mensagemId,
            erro: erro instanceof Error ? erro.message : 'Falha ao republicar notificacao.'
          };
        }
      }
      // R4-691-21/24/25: cada mensagem tem no máximo um substituto, com chave opaca derivada só do id dela.
      // R4-691-27: a chave pode devolver um substituto gravado por outra operação com outro conteúdo; ele
      // não é publicado nem gravado como pendente sem passar de novo pela conferência (próxima volta).
      const criado = await this.enviarNotificacao(
        tenantId, tipo, contexto, canais, templates, evento, podeDespachar, chaveMensagemSubstituta(mensagemId), false,
        // R4-691-39 (rodada 23): o worker não suprime o substituto pedido pela ação explícita.
        intencao === 'reprocessamento', mensagemId
      );
      if (criado.status !== 'pendente' || !criado.mensagemId) return criado;
      elo = criado.mensagemId;
    }
    return { status: 'falhou', mensagemId: elo, erro: 'Envio anterior ainda em andamento.' };
  }

  /**
   * R4-691-30/31: a revisão que vai na mensagem (payload e conferência) acompanha o resultado até a gravação.
   * Só é conferida para resultado novo ou conferido nesta operação; resultado preservado volta como null.
   */
  private templatesDoAviso(
    templates: TemplateMensagemOrm[],
    evento: string
  ): { email?: TemplateDoAviso; whatsapp?: TemplateDoAviso } {
    const doCanal = (tipo: 'email' | 'whatsapp'): TemplateDoAviso | undefined => {
      const template = this.selecionarTemplateNotificacao(templates, tipo, evento);
      return template ? { id: template.id, revisao: revisaoTemplateMensagem(template) } : undefined;
    };
    return { email: doCanal('email'), whatsapp: doCanal('whatsapp') };
  }

  private tipoAviso(evento: string): TipoAvisoConsulta {
    return evento === EVENTO_CONSULTA_CANCELADA ? 'cancelamento' : 'agendamento';
  }

  private assuntoDoAviso(evento: string): string {
    return ASSUNTO_AVISO_CONSULTA[this.tipoAviso(evento)];
  }

  /**
   * R4-691-18/22: o que precisa bater com o estado atual para republicar o mesmo aviso. A versão cobre o
   * conteúdo inteiro usado pelos canais (horário, link de sala, local, nomes, contatos), com a mesma
   * normalização da montagem do payload e da conferência do worker.
   */
  private camposConferidosDoAviso(
    contexto: ContextoConsultaCriada,
    evento: string,
    template: TemplateMensagemOrm | undefined
  ): Record<string, string> {
    const tipo = this.tipoAviso(evento);
    return {
      consultaId: contexto.consulta.id,
      avisoConsulta: tipo,
      versaoAviso: versaoAvisoConsulta(contexto.consulta, tipo),
      // R4-691-26: sem template atual nada confere (revisão vazia), e o aviso antigo é substituído/ignorado.
      revisaoTemplate: template ? revisaoTemplateMensagem(template) : ''
    };
  }

  private contextoDeConsultaExistente(consulta: AgendaConsultaOrm, cancelamento: boolean): ContextoConsultaCriada {
    const pacienteNome = this.nomePacientePayload(consulta);
    return {
      consulta,
      pacienteNome,
      profissionalNome: this.nomeProfissionalPayload(consulta),
      emailContato: this.emailContatoPayload(consulta),
      whatsappContato: this.whatsappContatoPayload(consulta),
      textoMensagem: cancelamento
        ? this.montarTextoMensagemCancelamento(pacienteNome, consulta.inicioEm)
        : this.montarTextoMensagem(pacienteNome, consulta.inicioEm, consulta.linkTeleconsulta)
    };
  }

  /** Canal, template e conteúdo do aviso, ou o motivo de não haver aviso. Não lê nem grava nada. */
  private prepararAviso(
    tipo: 'email' | 'whatsapp',
    contexto: ContextoConsultaCriada,
    canais: CanalNotificacaoOrm[],
    templates: TemplateMensagemOrm[],
    evento: string
  ): { ignorado: ResultadoNotificacaoAgenda } | { dados: { pacienteId: string; canalId: string; templateId: string; payload: Record<string, unknown> } } {
    // R4-788-05: consulta que já começou não tem mais o que avisar.
    if (evento === EVENTO_CONSULTA_AGENDADA && contexto.consulta.inicioEm <= new Date()) {
      return { ignorado: { status: 'ignorado', motivo: 'consulta_passada' } };
    }
    const destino = tipo === 'email' ? contexto.emailContato : contexto.whatsappContato;
    if (!destino) return { ignorado: { status: 'ignorado', motivo: 'contato_ausente' } };

    const canal = canais.find((item) => item.tipo === tipo && item.ativo);
    if (!canal) return { ignorado: { status: 'ignorado', motivo: 'canal_ausente' } };

    const template = this.selecionarTemplateNotificacao(templates, tipo, evento);
    if (!template) return { ignorado: { status: 'ignorado', motivo: 'template_ausente' } };
    return {
      dados: {
        pacienteId: contexto.consulta.pacienteId,
        canalId: canal.id,
        templateId: template.id,
        payload: this.montarPayloadNotificacao(tipo, template, contexto, destino, evento)
      }
    };
  }

  private async enviarNotificacao(
    tenantId: string,
    tipo: 'email' | 'whatsapp',
    contexto: ContextoConsultaCriada,
    canais: CanalNotificacaoOrm[],
    templates: TemplateMensagemOrm[],
    evento: string,
    podeDespachar?: () => Promise<boolean>,
    chave?: string | ((canalId: string) => string | Promise<string>),
    publicar = true,
    reenvioExplicito = false,
    /** Mensagem que o novo aviso substitui. */
    anteriorId?: string
  ): Promise<ResultadoNotificacaoAgenda> {
    const preparado = this.prepararAviso(tipo, contexto, canais, templates, evento);
    if ('ignorado' in preparado) {
      const { ignorado } = preparado;
      return this.executorTenant.executar(tenantId, (gerenciador) => this.motivoSemContato(gerenciador, tenantId, contexto.consulta, tipo, ignorado));
    }
    if (podeDespachar && !(await podeDespachar())) return { status: 'ignorado', motivo: 'ficha_indisponivel' };

    try {
      // R4-703-04: a chave do primeiro aviso lê a âncora da ocorrência; falha nessa leitura deixa o canal em falha
      // sem id (reprocessável pela primeira criação), sem derrubar a operação.
      const chaveIdempotencia = typeof chave === 'function' ? await chave(preparado.dados.canalId) : chave;
      // R4-691-40: a gravação da mensagem e da outbox trava a ficha até o commit; ficha bloqueada devolve null.
      const mensagem = await this.comunicacoes.dispararAvisoAgenda(tenantId, {
        ...preparado.dados,
        ...(chaveIdempotencia ? { chaveIdempotencia } : {})
      }, {
        ...(reenvioExplicito ? { reenvioExplicito } : {}),
        // R4-788-18/21: o destino é conferido na transação que trava a ficha e grava o aviso.
        conferirDestino: async (gerenciador) => this.origemDoDestino(gerenciador, tenantId, contexto.consulta, tipo, anteriorId
          ? await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({ where: { id: anteriorId, tenantId } })
          : undefined)
      });
      if (!mensagem) return { status: 'ignorado', motivo: 'ficha_indisponivel' };
      // Sem mensagemId: um resultado 'falhou' com id seria republicado pelo reprocessamento.
      if (podeDespachar && !(await podeDespachar())) return { status: 'ignorado', motivo: 'ficha_indisponivel' };
      // Substituto: quem chamou confere o id devolvido antes de publicar (R4-691-27).
      if (!publicar) return { status: 'pendente', mensagemId: mensagem.id };
      try {
        await this.comunicacoes.publicarEventoNotificacao(tenantId, mensagem.id);
      } catch (erro) {
        return {
          status: 'falhou',
          mensagemId: mensagem.id,
          erro: erro instanceof Error ? erro.message : 'Falha ao publicar notificacao.'
        };
      }
      return { status: 'pendente', mensagemId: mensagem.id };
    } catch (erro) {
      if (erro instanceof ContatoNaoConfirmado) {
        if (erro.origem === 'recusado') return CANAL_RECUSADO;
        return { status: 'falhou', ...(anteriorId ? { mensagemId: anteriorId } : {}), erro: ERRO_DO_CONTATO[erro.origem]! };
      }
      return { status: 'falhou', erro: erro instanceof Error ? erro.message : 'Falha ao disparar notificacao.' };
    }
  }

  private selecionarTemplateNotificacao(
    templates: TemplateMensagemOrm[],
    tipo: 'email' | 'whatsapp',
    evento: string
  ): TemplateMensagemOrm | undefined {
    const candidatos = templates.filter((item) => item.canal === tipo && (tipo === 'email' || item.aprovado));
    return (
      candidatos.find((item) => this.obterTextoConteudo(item, 'evento') === evento) ??
      candidatos.find((item) => !this.obterTextoConteudo(item, 'evento'))
    );
  }

  private montarPayloadNotificacao(
    tipo: 'email' | 'whatsapp',
    template: TemplateMensagemOrm,
    contexto: ContextoConsultaCriada,
    destino: string,
    evento: string
  ) {
    const linkTeleconsulta = this.linkParaEnvio(contexto.consulta, evento);
    const payload: Record<string, unknown> = {
      destino,
      nomePaciente: contexto.pacienteNome,
      profissionalNome: contexto.profissionalNome,
      consultaId: contexto.consulta.id,
      consultaInicioEm: contexto.consulta.inicioEm.toISOString(),
      consultaFimEm: contexto.consulta.fimEm.toISOString(),
      assunto: this.assuntoDoAviso(evento),
      texto: contexto.textoMensagem,
      observacao: contexto.textoMensagem,
      modalidade: normalizarModalidadeConsulta(contexto.consulta.modalidade),
      ...(linkTeleconsulta ? { linkTeleconsulta } : {}),
      // R4-691-20: o worker recalcula a versão a partir da consulta atual e suprime o aviso obsoleto.
      avisoConsulta: this.tipoAviso(evento),
      versaoAviso: versaoAvisoConsulta(contexto.consulta, this.tipoAviso(evento)),
      // R4-691-26: o worker renderiza com o template atual; revisão diferente suprime o envio.
      revisaoTemplate: revisaoTemplateMensagem(template)
    };

    if (tipo !== 'whatsapp') return payload;

    const idioma = this.obterTextoConteudo(template, 'idioma');
    const components = this.montarComponentesTemplateWhatsapp(template, contexto, linkTeleconsulta);
    return {
      ...payload,
      evento,
      ...(idioma ? { idioma } : {}),
      ...(components ? { components } : {})
    };
  }

  private montarComponentesTemplateWhatsapp(
    template: TemplateMensagemOrm,
    contexto: ContextoConsultaCriada,
    linkTeleconsulta?: string
  ) {
    const parametros = Array.isArray(template.conteudo?.parametros)
      ? template.conteudo.parametros.filter((parametro): parametro is string => typeof parametro === 'string')
      : [];
    if (!parametros.length) return undefined;

    return [
      {
        type: 'body',
        parameters: parametros.map((parametro) => ({
          type: 'text',
          text: this.valorParametroTemplate(parametro, contexto, linkTeleconsulta)
        }))
      }
    ];
  }

  private valorParametroTemplate(parametro: string, contexto: ContextoConsultaCriada, linkTeleconsulta?: string) {
    const dataConsulta = this.formatarDataConsulta(contexto.consulta.inicioEm, contexto.consulta.timezone);
    const horaConsulta = this.formatarHoraConsulta(contexto.consulta.inicioEm, contexto.consulta.timezone);
    const mapa: Record<string, string | undefined> = {
      nomePaciente: contexto.pacienteNome,
      profissionalNome: contexto.profissionalNome,
      dataConsulta,
      horaConsulta,
      localConsulta: contexto.consulta.local,
      linkTeleconsulta,
      textoMensagem: contexto.textoMensagem
    };
    return mapa[parametro] ?? '';
  }

  private obterTextoConteudo(template: TemplateMensagemOrm, chave: string) {
    const valor = template.conteudo?.[chave];
    return typeof valor === 'string' && valor.trim() ? valor.trim() : undefined;
  }

  private montarTextoMensagem(nomePaciente: string, inicioEm: Date, linkTeleconsulta?: string) {
    const data = this.formatarDataConsulta(inicioEm);
    const hora = this.formatarHoraConsulta(inicioEm);
    const online = linkTeleconsulta
      ? `\n\nSua consulta e online. Entre por este link no horario: ${linkTeleconsulta}`
      : '';

    return `Ola ${nomePaciente}, tudo bem?\n\nPassando para avisar que sua consulta foi agendada para ${data} as ${hora}.${online}\n\nQualquer coisa estou a disposicao!`;
  }

  /** Link so acompanha eventos que ainda vao acontecer: cancelamento nao leva sala. */
  private linkParaEnvio(consulta: AgendaConsultaOrm, evento: string) {
    return linkTeleconsultaDoAviso(consulta, this.tipoAviso(evento));
  }

  private montarTextoMensagemCancelamento(nomePaciente: string, inicioEm: Date) {
    const data = this.formatarDataConsulta(inicioEm);
    const hora = this.formatarHoraConsulta(inicioEm);

    return `Ola ${nomePaciente}, tudo bem?\n\nSua consulta agendada para ${data} as ${hora} foi cancelada pelo profissional.\n\nEntre em contato para reagendar quando for conveniente.`;
  }

  private formatarDataConsulta(inicioEm: Date, timezone = 'America/Sao_Paulo') {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: timezone,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(inicioEm);
  }

  private formatarHoraConsulta(inicioEm: Date, timezone = 'America/Sao_Paulo') {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit'
    }).format(inicioEm);
  }

  private montarDescricaoEvento(contexto: ContextoConsultaCriada) {
    const partes = [
      `Paciente: ${contexto.pacienteNome}`,
      contexto.profissionalNome ? `Profissional: ${contexto.profissionalNome}` : undefined,
      contexto.consulta.local ? `Local: ${contexto.consulta.local}` : undefined,
      normalizarModalidadeConsulta(contexto.consulta.modalidade) === 'online' && contexto.consulta.linkTeleconsulta
        ? `Sala online: ${contexto.consulta.linkTeleconsulta}`
        : undefined,
      contexto.consulta.observacoes ? `Observacoes: ${contexto.consulta.observacoes}` : undefined,
      '',
      'Evento criado automaticamente pelo OctaClin.'
    ];
    return partes.filter((parte) => parte !== undefined).join('\n');
  }

  private nomePacientePayload(consulta: AgendaConsultaOrm) {
    return typeof consulta.payload?.pacienteNome === 'string' ? consulta.payload.pacienteNome : consulta.titulo;
  }

  private nomeProfissionalPayload(consulta: AgendaConsultaOrm) {
    return typeof consulta.payload?.profissionalNome === 'string' ? consulta.payload.profissionalNome : undefined;
  }

  private emailContatoPayload(consulta: AgendaConsultaOrm) {
    const contato = consulta.payload?.emailContatoConfirmado ?? consulta.payload?.emailContato;
    return typeof contato === 'string' ? contato : undefined;
  }

  private ehConflitoReferenciaExterna(erro: unknown): boolean {
    if (!(erro instanceof QueryFailedError)) return false;
    const postgres = erro.driverError as { code?: string; constraint?: string } | undefined;
    return postgres?.code === '23505' && postgres.constraint === CONSTRAINT_REFERENCIA_EXTERNA_AGENDA;
  }

  private whatsappContatoPayload(consulta: AgendaConsultaOrm) {
    const contato = consulta.payload?.whatsappContatoConfirmado ?? consulta.payload?.whatsappContato;
    return typeof contato === 'string' ? contato : undefined;
  }

  private obterContatoPaciente(paciente: PacienteOrm): ContatoPacienteAgenda {
    const preferencias = { email: true, whatsapp: true };
    if (!paciente.contatoCriptografado) return { preferencias };
    const contato = this.criptografia.descriptografar(paciente.contatoCriptografado);
    try {
      const parseado = JSON.parse(contato) as {
        email?: unknown;
        whatsapp?: unknown;
        preferencias?: { email?: unknown; whatsapp?: unknown };
      };
      return {
        email: typeof parseado.email === 'string' ? this.normalizarEmail(parseado.email) : undefined,
        whatsapp: typeof parseado.whatsapp === 'string' ? this.normalizarWhatsapp(parseado.whatsapp) : undefined,
        preferencias: {
          email: typeof parseado.preferencias?.email === 'boolean' ? parseado.preferencias.email : true,
          whatsapp: typeof parseado.preferencias?.whatsapp === 'boolean' ? parseado.preferencias.whatsapp : true
        }
      };
    } catch {
      return contato.includes('@')
        ? { email: this.normalizarEmail(contato), preferencias }
        : { whatsapp: this.normalizarWhatsapp(contato), preferencias };
    }
  }

  private normalizarEmail(email?: string): string | undefined {
    const normalizado = email?.trim().toLowerCase();
    return normalizado || undefined;
  }

  private normalizarWhatsapp(whatsapp?: string): string | undefined {
    const normalizado = whatsapp?.replace(/\D/g, '');
    return normalizado || undefined;
  }

  private rotuloBloqueioManual(tipo: TipoBloqueioManualAgenda): 'Intervalo' | 'Reuniao' | 'Ferias' {
    const rotulos: Record<TipoBloqueioManualAgenda, 'Intervalo' | 'Reuniao' | 'Ferias'> = {
      intervalo: 'Intervalo',
      reuniao: 'Reuniao',
      ferias: 'Ferias'
    };
    return rotulos[tipo];
  }

  /** Mapeamento da agenda com a situação atual dos avisos, também para quem edita a consulta por outro caminho. */
  async mapearRespostaAtual(gerenciador: EntityManager, consulta: AgendaConsultaOrm): Promise<ConsultaAgendaRespostaDto> {
    return this.mapearResposta((await comSituacaoDosAvisos(gerenciador, consulta.tenantId, [consulta]))[0]);
  }

  private mapearResposta(
    consulta: AgendaConsultaOrm,
    pacienteNome?: string,
    profissionalNome?: string
  ): ConsultaAgendaRespostaDto {
    // R4-709-09/10: o resumo do Google vem da coluna própria (ou do legado, sem metadados internos) e é projetado
    // nos mesmos campos de antes (`notificacoes.googleCalendar` e `payload.googleCalendar`).
    const resumoGoogle = resumoGoogleDaConsulta(consulta);
    // R4-709-30: o número que a v5 gravava no JSON (`googleCalendarSeq`) pode continuar em linhas antigas e nunca sai.
    const { googleCalendar: _payloadGoogle, googleCalendarSeq: _payloadSeq, ...payloadSemGoogle } = (consulta.payload ?? {}) as Record<string, unknown>;
    const payload: Record<string, unknown> = resumoGoogle ? { ...payloadSemGoogle, googleCalendar: resumoGoogle } : payloadSemGoogle;
    const { googleCalendar: _notificacoesGoogle, googleCalendarSeq: _notificacoesSeq, ...notificacoesSemGoogle } = (consulta.notificacoes ??
      {}) as NotificacoesConsultaAgenda & { googleCalendarSeq?: unknown };
    const notificacoes: NotificacoesConsultaAgenda = resumoGoogle
      ? { ...notificacoesSemGoogle, googleCalendar: resumoGoogle }
      : notificacoesSemGoogle;
    return {
      id: consulta.id,
      tenantId: consulta.tenantId,
      pacienteId: consulta.pacienteId,
      pacienteNome: pacienteNome ?? (typeof payload.pacienteNome === 'string' ? payload.pacienteNome : undefined),
      referenciaExterna: consulta.referenciaExterna,
      profissionalId: consulta.profissionalId,
      profissionalNome: profissionalNome ?? (typeof payload.profissionalNome === 'string' ? payload.profissionalNome : undefined),
      titulo: consulta.titulo,
      inicioEm: consulta.inicioEm,
      fimEm: consulta.fimEm,
      timezone: consulta.timezone,
      status: consulta.status,
      modalidade: normalizarModalidadeConsulta(consulta.modalidade),
      linkTeleconsulta: consulta.linkTeleconsulta,
      local: consulta.local,
      observacoes: consulta.observacoes,
      googleCalendarId: consulta.googleCalendarId,
      googleEventId: consulta.googleEventId,
      googleEventHtmlLink: consulta.googleEventHtmlLink,
      valorCentavos: consulta.valorCentavos ?? 0,
      formaPagamento: consulta.formaPagamento,
      statusPagamento: consulta.statusPagamento ?? 'pendente',
      pagoEm: consulta.pagoEm,
      pacoteId: consulta.pacoteId,
      recorrenciaId: consulta.recorrenciaId,
      notificacoes,
      payload,
      motivoCancelamento: this.lerMotivoCancelamento(consulta),
      criadoEm: consulta.criadoEm,
      atualizadoEm: consulta.atualizadoEm
    };
  }

  /**
   * So a partir da coluna cifrada: cancelamento anterior a Fase B do
   * desenho de criptografia residual (Fase 261) so tem o motivo dentro de
   * `payload.historico[].motivo`, em claro -- debito aceito no desenho,
   * nao reescrito aqui. Ilegivel nao derruba a consulta.
   */
  private lerMotivoCancelamento(consulta: AgendaConsultaOrm): string | undefined {
    if (!consulta.motivoCancelamentoCriptografado) return undefined;
    try {
      return this.criptografia.descriptografar(consulta.motivoCancelamentoCriptografado);
    } catch {
      return 'Motivo de cancelamento ilegivel.';
    }
  }
}
