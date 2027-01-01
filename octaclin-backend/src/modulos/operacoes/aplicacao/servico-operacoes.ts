import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Between, EntityManager, FindOptionsWhere, In, IsNull, JsonContains, LessThanOrEqual, MoreThanOrEqual, Not } from 'typeorm';
import { montarCsv } from '../../../infraestrutura/exportacao/csv';
import { obterTotalFalhasAuditoria } from '../../../infraestrutura/auditoria/servico-auditoria';
import { UserActionLogOrm } from '../../../infraestrutura/auditoria/user-action-log.orm';
import { obterTotalNegativasAutorizacao } from '../../auth/apresentacao/auditoria-autorizacao';
import { ConsentimentoLgpdOrm } from '../../../infraestrutura/lgpd/consentimento-lgpd.orm';
import { cifrarDetalhesSolicitacaoLgpd, lerDetalhesSolicitacaoLgpd } from '../../../infraestrutura/lgpd/detalhes-solicitacao-lgpd';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { DIAS_RETENCAO_OUTBOX_FALHO, DIAS_RETENCAO_OUTBOX_PROCESSADO, TIPOS_FALHOS_SEM_PRAZO } from '../../../infraestrutura/outbox/processador-purga-outbox';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import {
  lerConsultaSemGravar,
  fichaAceitaEfeitosExternos,
  lerEstadoFichaParaEfeitos,
  podeCompensarEventoCriado,
  travarConsultaComFicha
} from '../../agenda/aplicacao/ficha-da-consulta';
import {
  alocarSeqEscritaGoogle,
  decidirEscritaGoogle,
  DecisaoEscritaGoogle,
  EscritaGoogle,
  ERRO_EVENTO_GOOGLE_CANCELADO,
  envioGoogleIncerto,
  envioIncertoDesdeDaConsulta,
  eventoGoogleExcluido,
  iniciarCancelamentoGoogle,
  iniciarEscritaGoogle,
  prepararCancelamentoDoEventoVinculado,
  observarEventoDoResultado,
  registrarResultadoGoogle,
  resultadoGoogleSemVinculo,
  resumoGoogleDaConsulta
} from '../../agenda/aplicacao/escrita-google';
import { contarAnexosAtrasados } from '../../mobile/aplicacao/processador-anexos-ficha-eliminada';
import { ATRASO_COPIA_MS, EVENTO_COPIA_FICHA_ELIMINADA, exclusaoAnexosHabilitada, TIPOS_COPIA_ANEXO } from '../../mobile/aplicacao/processador-copias-anexo';
import { ServicoConexaoGoogleCalendar } from '../../agenda/aplicacao/servico-conexao-google-calendar';
import {
  CredenciaisGoogleCalendar,
  MOTIVO_EVENTO_GOOGLE_CANCELADO,
  ResultadoGoogleCalendar,
  ServicoGoogleCalendar
} from '../../agenda/aplicacao/servico-google-calendar';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { PlanoSaasId, resolverPlanoSaas } from '../../clientes/dominio/planos-saas';
import { ServicoComunicacoes } from '../../comunicacoes/aplicacao/servico-comunicacoes';
import { CanalNotificacaoOrm } from '../../comunicacoes/infraestrutura/canal-notificacao.orm';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { exigirFichaAceitaEscrita } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { SincronizacaoMobileOrm } from '../../mobile/infraestrutura/sincronizacao-mobile.orm';
import { ArquivoMidiaOrm } from '../../mobile/infraestrutura/arquivo-midia.orm';
import { CheckHealth, HealthDetalhado, ServicoSaude } from '../../saude/servico-saude';
import { TenantConfiguracaoOrm } from '../../tenancy/infraestrutura/tenant-configuracao.orm';

const CHAVE_PLANO_SAAS = 'plano_saas';
const CHAVE_INTERESSE_ASSINATURA = 'assinatura_interesse';
const VERSAO_RETENCAO_DADOS = '2026-12';
const MINUTOS_OUTBOX_ATRASADO = 15;
/** R4-788-03: releituras da mensagem quando a ficha dela muda no meio do reprocessamento. */
const LIMITE_RELEITURAS_VINCULO = 3;

/**
 * Limiares dos dois alertas de observabilidade da trilha (PR 52, fase 3).
 *
 * **Por que os limiares tem esta forma.** Os dois contadores lidos aqui sao
 * monotonicos desde o boot do processo e o endpoint e chamado sob demanda por
 * uma pessoa. Nao existe janela de leitura confiavel, e um esquema de "delta
 * desde a ultima leitura" seria corrompido pelo segundo leitor -- dois
 * operadores abrindo o painel se roubariam o delta um do outro. Entao a
 * severidade sai de grandezas que independem de quem le e de quando: o total
 * absoluto desde o boot e a taxa por hora de uptime do processo. As duas, mais
 * os proprios limiares, vao no payload do alerta para que quem opera possa
 * refazer a conta.
 *
 * **Limitacao que vale para os dois alertas.** Os contadores sao por processo e
 * a leitura atinge uma replica so. Com N replicas o alerta ve a fatia de uma
 * delas, entao todo numero aqui e piso, nunca total exato -- a mesma disciplina
 * que a politica aplica a `loginsSuprimidos`. O erro possivel e sempre para
 * menos: o alerta pode calar quando deveria tocar, nunca o contrario. Um
 * reinicio de processo zera as duas contagens pelo mesmo motivo.
 */
const SEGUNDOS_POR_HORA = 3_600;

/**
 * Uptime minimo para a taxa valer como limiar.
 *
 * Sem este piso, 13 eventos nos 10 primeiros segundos de vida do processo
 * dariam 4.680/h e todo boot viraria alarme. Quinze minutos e o mesmo horizonte
 * que {@link MINUTOS_OUTBOX_ATRASADO} ja usa neste arquivo para decidir que algo
 * esta atrasado, e nao uma constante nova inventada aqui. Abaixo dele, so o
 * total absoluto decide -- a taxa continua no payload, como informacao de
 * triagem.
 */
const UPTIME_MINIMO_PARA_TAXA_SEGUNDOS = MINUTOS_OUTBOX_ATRASADO * 60;

/**
 * Falha de gravacao da trilha: uma so ja e critico.
 *
 * Nao ha limiar a derivar aqui, e inventar um seria pior que nao ter. A secao 1
 * da politica da trilha diz que a ausencia de registro e indistinguivel da
 * ausencia de acesso: uma unica falha significa que existiu acesso sem registro,
 * e nao existe volume de perda de evidencia que seja aceitavel. Por isso o
 * limiar e 1 e a severidade nao tem degrau abaixo de `critico`.
 *
 * O custo assumido esta escrito para nao ser descoberto em producao: o contador
 * e monotonico, entao uma falha isolada mantem este alerta aceso ate o proximo
 * restart. E deliberado -- a evidencia perdida nao volta a existir depois de uma
 * janela de calmaria --, e a compensacao e o payload: total, uptime e taxa
 * permitem separar "um blip no boot" de "a trilha parou de gravar" sem que a
 * deteccao dependa dessa distincao.
 */
const FALHAS_TRILHA_LIMIAR_CRITICO = 1;

/**
 * Volume de negativa de autorizacao: aqui, ao contrario da falha de gravacao,
 * um valor diferente de zero e normal -- um usuario clicando num menu que o
 * papel dele nao abre produz 403 legitimo. O limiar precisa separar esse fundo
 * do sinal.
 *
 * 500 nao foi escolhido aqui: e a magnitude que a propria secao 6.2 da politica
 * usa para descrever enumeracao ("sondar 500 pacientes distintos"). 50 e uma
 * ordem de grandeza abaixo -- o ponto em que "alguem esbarrou numa rota
 * proibida" deixa de explicar o volume.
 *
 * **O que nao existe hoje:** linha de base medida em producao. O 50 e uma
 * escolha, e nao uma medida, e esta escrito assim de proposito. Diante disso a
 * calibragem foi conservadora nos dois sentidos que importam: o piso e `atencao`
 * (e nao `informativo`, que convida a ignorar) e nada e emitido abaixo dele,
 * para que o painel continue sendo lido. Quando houver base medida, este e o
 * numero a rever primeiro.
 *
 * Os mesmos dois numeros valem para as duas grandezas: total absoluto desde o
 * boot e taxa por hora de uptime. O total pega o acumulo lento; a taxa pega a
 * rajada antes que o total a alcance.
 */
const NEGATIVAS_LIMIAR_ATENCAO = 50;
const NEGATIVAS_LIMIAR_CRITICO = 500;

export interface ResumoOperacional {
  outbox: {
    pendente: number;
    processando: number;
    processado: number;
    falhou: number;
  };
  mobile: {
    sincronizado: number;
    erro: number;
  };
}

export interface FiltrosAuditoriaOperacional {
  acao?: string;
  recursoTipo?: string;
  recursoId?: string;
  usuarioId?: string;
  inicio?: string;
  fim?: string;
  limite?: number;
  pagina?: number;
}

export interface FiltrosOutboxOperacional {
  tipo?: string;
  inicio?: string;
  fim?: string;
  limite?: number;
  pagina?: number;
}

export interface FalhaOutboxOperacional {
  id: string;
  tipo: string;
  status: OutboxEventoOrm['status'];
  tentativas: number;
  erro?: string;
  mensagemId?: string;
  criadoEm: Date;
  processadoEm?: Date;
}

export type OrigemFalhaComunicacao = 'mensagem' | 'outbox' | 'google_calendar';
export type CanalFalhaComunicacao = 'email' | 'whatsapp' | 'push' | 'google_calendar' | 'outbox' | 'outro';

export interface FiltrosFalhasComunicacao {
  origem?: OrigemFalhaComunicacao | '';
  canal?: CanalFalhaComunicacao | '';
  tipo?: string;
  inicio?: string;
  fim?: string;
  limite?: number;
  pagina?: number;
}

export interface FalhaComunicacaoOperacional {
  id: string;
  origem: OrigemFalhaComunicacao;
  canal: CanalFalhaComunicacao;
  tipo: string;
  referenciaId: string;
  pacienteId?: string;
  erro?: string;
  tentativas?: number;
  criadoEm: Date;
  reprocessavel: boolean;
  resumo?: string;
}

export interface ResumoFalhasComunicacao {
  total: number;
  email: number;
  whatsapp: number;
  googleCalendar: number;
  outbox: number;
  outras: number;
  reprocessaveis: number;
}

export type StatusSolicitacaoLgpd = 'recebida' | 'em_tratamento' | 'concluida' | 'indeferida';
export type TipoSolicitacaoLgpd = 'retificacao' | 'exclusao';

export interface FiltrosSolicitacoesLgpd {
  status?: StatusSolicitacaoLgpd | '';
  tipo?: TipoSolicitacaoLgpd | '';
  limite?: number;
  pagina?: number;
}

export interface SolicitacaoLgpdOperacional {
  protocolo: string;
  pacienteId: string;
  usuarioPacienteId: string;
  tipo: TipoSolicitacaoLgpd;
  status: StatusSolicitacaoLgpd;
  detalhes?: string;
  abertoEm: Date;
  atualizadoEm: Date;
  responsavelId?: string;
  ultimaTratativa?: string;
}

export interface EventoSolicitacaoLgpdOperacional {
  id: string;
  tipo: string;
  status: StatusSolicitacaoLgpd;
  detalhes?: string;
  responsavelId?: string;
  criadoEm: Date;
}

export interface DetalheSolicitacaoLgpdOperacional extends SolicitacaoLgpdOperacional {
  historico: EventoSolicitacaoLgpdOperacional[];
}

export interface RespostaSolicitacaoLgpdOperacional {
  protocolo: string;
  pacienteId: string;
  status: StatusSolicitacaoLgpd;
  assuntoEmail: string;
  corpoEmail: string;
  textoWhatsapp: string;
  canaisSugeridos: ('email' | 'whatsapp')[];
  geradoEm: Date;
}

export type AcaoRetencaoDados = 'preservar' | 'anonimizar' | 'excluir' | 'arquivar_exportar';

export interface PoliticaRetencaoDadosOperacional {
  id: string;
  rotulo: string;
  entidade: string;
  campoData: string;
  diasRetencao: number;
  acao: AcaoRetencaoDados;
  baseLegal: string;
  descricao: string;
}

export interface ItemResumoRetencaoDadosOperacional {
  politicaId: string;
  rotulo: string;
  acao: AcaoRetencaoDados;
  diasRetencao: number;
  corteEm: Date;
  vencidos: number;
}

export interface ResumoRetencaoDadosOperacional {
  totalVencidos: number;
  itens: ItemResumoRetencaoDadosOperacional[];
}

export interface RetencaoDadosOperacional {
  versao: string;
  geradoEm: Date;
  politicas: PoliticaRetencaoDadosOperacional[];
  resumo: ResumoRetencaoDadosOperacional;
}

export interface ProgramacaoRetencaoDadosOperacional {
  protocolo: string;
  status: 'programada';
  programadoEm: Date;
  totalItensVencidos: number;
  resumo: ResumoRetencaoDadosOperacional;
}

export interface AtualizarSolicitacaoLgpdOperacional {
  status: Exclude<StatusSolicitacaoLgpd, 'recebida'>;
  detalhes?: string;
}

export interface SolicitacaoAssinaturaOperacional {
  tenantId: string;
  acao: 'upgrade' | 'downgrade' | 'revisao_limite';
  status: 'pendente' | 'concluida' | 'cancelada';
  planoAtualId: PlanoSaasId;
  planoAtual: string;
  planoDesejado?: PlanoSaasId;
  observacao?: string;
  solicitadoPorUsuarioId: string;
  solicitadoEm: string;
  planoAplicadoId?: PlanoSaasId;
  resolvidoPorUsuarioId?: string;
  resolvidoEm?: string;
  observacaoResolucao?: string;
}

export interface AplicarPlanoAssinaturaOperacional {
  planoId: PlanoSaasId;
  status?: 'ativa' | 'trial' | 'suspensa' | 'cancelada';
  renovacaoEm?: string;
  observacao?: string;
}

export interface AssinaturaManualOperacional {
  tenantId: string;
  planoId: PlanoSaasId;
  plano: string;
  status: string;
  origem: 'operacao_manual';
  renovacaoEm?: string;
  atualizadoPorUsuarioId: string;
  atualizadoEm: string;
}

export interface ResultadoPaginado<T> {
  itens: T[];
  total: number;
  pagina: number;
  limite: number;
}

export interface ResultadoFalhasComunicacao extends ResultadoPaginado<FalhaComunicacaoOperacional> {
  resumo: ResumoFalhasComunicacao;
}

export type SeveridadeAlertaOperacional = 'critico' | 'atencao' | 'informativo';
export type StatusAlertasOperacionais = SeveridadeAlertaOperacional | 'ok';
export type OrigemAlertaOperacional = 'deploy' | 'servico' | 'fila' | 'integracao';

export interface AlertaOperacional {
  id: string;
  severidade: SeveridadeAlertaOperacional;
  origem: OrigemAlertaOperacional;
  titulo: string;
  mensagem: string;
  acaoSugerida: string;
  metrica?: string;
  valor?: number;
  referencia?: string;
}

export interface ResultadoAlertasOperacionais {
  status: StatusAlertasOperacionais;
  geradoEm: Date;
  resumo: {
    total: number;
    criticos: number;
    atencao: number;
    informativos: number;
  };
  itens: AlertaOperacional[];
}

@Injectable()
export class ServicoOperacoes {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly comunicacoes: ServicoComunicacoes,
    private readonly googleCalendar: ServicoGoogleCalendar,
    private readonly servicoConexaoGoogle: ServicoConexaoGoogleCalendar,
    private readonly servicoSaude: ServicoSaude,
    private readonly criptografia: CriptografiaDadosSensiveis = new CriptografiaDadosSensiveis()
  ) {}

  async obterResumo(tenantId: string): Promise<ResumoOperacional> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const outbox = gerenciador.getRepository(OutboxEventoOrm);
      const mobile = gerenciador.getRepository(SincronizacaoMobileOrm);

      const [pendente, processando, processado, falhou, sincronizado, erro] = await Promise.all([
        outbox.count({ where: { tenantId, status: 'pendente' } }),
        outbox.count({ where: { tenantId, status: 'processando' } }),
        outbox.count({ where: { tenantId, status: 'processado' } }),
        outbox.count({ where: { tenantId, status: 'falhou' } }),
        mobile.count({ where: { tenantId, status: 'sincronizado' } }),
        mobile.count({ where: { tenantId, status: 'erro' } })
      ]);

      return {
        outbox: { pendente, processando, processado, falhou },
        mobile: { sincronizado, erro }
      };
    });
  }

  async listarFalhasOutbox(tenantId: string, limite = 50): Promise<FalhaOutboxOperacional[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const eventos = await gerenciador.getRepository(OutboxEventoOrm).find({
        where: { tenantId, status: 'falhou' },
        order: { criadoEm: 'DESC' },
        take: this.normalizarLimite(limite)
      });
      return eventos.map((evento) => this.resumirEventoOutbox(evento));
    });
  }

  async listarFalhasOutboxPaginado(
    tenantId: string,
    filtros: FiltrosOutboxOperacional = {}
  ): Promise<ResultadoPaginado<FalhaOutboxOperacional>> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const where = this.criarWhereOutbox(tenantId, filtros);
      const limite = this.normalizarLimite(filtros.limite ?? 50);
      const pagina = this.normalizarPagina(filtros.pagina ?? 1);
      const [itens, total] = await gerenciador.getRepository(OutboxEventoOrm).findAndCount({
        where,
        order: { criadoEm: 'DESC' },
        take: limite,
        skip: (pagina - 1) * limite
      });

      return { itens: itens.map((evento) => this.resumirEventoOutbox(evento)), total, pagina, limite };
    });
  }

  async reprocessarOutbox(tenantId: string, eventoId: string): Promise<FalhaOutboxOperacional> {
    return this.resumirEventoOutbox(await this.reabrirEventoOutbox(tenantId, eventoId));
  }

  /** R4-742-08: o payload fica no servidor, porque pode levar chave de storage e identificadores da ficha. */
  private resumirEventoOutbox(evento: OutboxEventoOrm): FalhaOutboxOperacional {
    const { id, tipo, status, tentativas, erro, criadoEm, processadoEm } = evento;
    return { id, tipo, status, tentativas, erro, criadoEm, processadoEm, mensagemId: this.textoPayload(evento.payload, 'mensagemId') };
  }

  private async reabrirEventoOutbox(tenantId: string, eventoId: string): Promise<OutboxEventoOrm> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(OutboxEventoOrm);
      // R4-754-02: sob trava, a purga pula esta linha; se ela apagou antes, a releitura não acha nada e responde 404.
      const evento = await repositorio.findOne({ where: { id: eventoId, tenantId, status: 'falhou' }, lock: { mode: 'pessimistic_write' } });
      if (!evento) throw new NotFoundException('Evento de outbox falho nao encontrado.');

      // R4-742-09: na conferência de cópia, `pendente` autoriza publicar a chave. O reprocesso só antecipa a conferência.
      if (TIPOS_COPIA_ANEXO.includes(evento.tipo)) Object.assign(evento, { status: 'processando', reivindicadoEm: null });
      else evento.status = 'pendente';
      evento.erro = undefined;
      evento.processadoEm = undefined;
      return repositorio.save(evento);
    });
  }

  async listarSincronizacoesMobile(tenantId: string, limite = 50): Promise<SincronizacaoMobileOrm[]> {
    return this.executorTenant.executar(tenantId, (gerenciador) =>
      gerenciador.getRepository(SincronizacaoMobileOrm).find({
        where: { tenantId },
        order: { criadoEm: 'DESC' },
        take: this.normalizarLimite(limite)
      })
    );
  }

  async listarSolicitacoesLgpd(
    tenantId: string,
    filtros: FiltrosSolicitacoesLgpd = {}
  ): Promise<ResultadoPaginado<SolicitacaoLgpdOperacional>> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const eventos = await this.carregarEventosSolicitacoesLgpd(gerenciador, tenantId);
      const pagina = this.normalizarPagina(filtros.pagina ?? 1);
      const limite = this.normalizarLimite(filtros.limite ?? 25);
      const solicitacoes = this.consolidarSolicitacoesLgpd(eventos)
        .filter((solicitacao) => !filtros.status || solicitacao.status === filtros.status)
        .filter((solicitacao) => !filtros.tipo || solicitacao.tipo === filtros.tipo)
        .sort((a, b) => b.atualizadoEm.getTime() - a.atualizadoEm.getTime());

      return {
        itens: solicitacoes.slice((pagina - 1) * limite, pagina * limite),
        total: solicitacoes.length,
        pagina,
        limite
      };
    });
  }

  async listarAlertasOperacionais(tenantId: string): Promise<ResultadoAlertasOperacionais> {
    const geradoEm = new Date();
    const health = await this.servicoSaude.verificarDetalhado();
    const uptimeSegundos = this.obterUptimeSegundos();
    const alertas: AlertaOperacional[] = [
      ...this.montarAlertasHealth(health),
      ...this.montarAlertasDeploy(),
      ...this.montarAlertaFalhaTrilha(uptimeSegundos),
      ...this.montarAlertaVolumeNegativas(uptimeSegundos)
    ];

    const alertasTenant = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const corteOutbox = new Date(geradoEm.getTime() - MINUTOS_OUTBOX_ATRASADO * 60 * 1000);
      const outbox = gerenciador.getRepository(OutboxEventoOrm);
      const [pendentesAtrasados, processandoAtrasados, copiasAtrasadas, falhasComunicacao, anexosAtrasados] = await Promise.all([
        // A cópia achada pela rotina da ficha eliminada espera enquanto ela está desligada: não é fila parada (R4-781-05).
        outbox.count({ where: { tenantId, status: 'pendente', tipo: Not(EVENTO_COPIA_FICHA_ELIMINADA), criadoEm: LessThanOrEqual(corteOutbox) } }),
        // A conferência de cópia espera 24 h em `processando` de propósito, então tem o próprio limite (R4-781-09).
        outbox.count({ where: { tenantId, status: 'processando', tipo: Not(In(TIPOS_COPIA_ANEXO)), criadoEm: LessThanOrEqual(corteOutbox) } }),
        outbox.count({ where: { tenantId, status: In(['pendente', 'processando']), tipo: In(TIPOS_COPIA_ANEXO), criadoEm: LessThanOrEqual(new Date(geradoEm.getTime() - ATRASO_COPIA_MS)) } }),
        this.carregarFalhasComunicacao(gerenciador, tenantId, {}),
        contarAnexosAtrasados(gerenciador, tenantId, geradoEm)
      ]);

      return [
        ...this.montarAlertasOutbox(pendentesAtrasados, processandoAtrasados),
        ...this.montarAlertaCopiasAnexo(copiasAtrasadas),
        ...this.montarAlertaAnexosEliminados(anexosAtrasados),
        ...this.montarAlertasFalhasComunicacao(falhasComunicacao)
      ];
    });

    alertas.push(...alertasTenant);
    return this.montarResultadoAlertas(geradoEm, alertas);
  }

  async listarSolicitacoesAssinatura(
    tenantId: string,
    filtros: { pagina?: number; limite?: number } = {}
  ): Promise<ResultadoPaginado<SolicitacaoAssinaturaOperacional>> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const limite = this.normalizarLimite(filtros.limite ?? 25);
      const pagina = this.normalizarPagina(filtros.pagina ?? 1);
      const registros = await gerenciador.getRepository(TenantConfiguracaoOrm).find({
        where: { tenantId, chave: CHAVE_INTERESSE_ASSINATURA },
        order: { criadoEm: 'DESC' },
        take: limite,
        skip: (pagina - 1) * limite
      });

      return {
        itens: registros.map((registro) => this.mapearSolicitacaoAssinatura(tenantId, registro.valor)),
        total: registros.length,
        pagina,
        limite
      };
    });
  }

  async aplicarPlanoAssinatura(
    tenantId: string,
    usuarioId: string,
    dados: AplicarPlanoAssinaturaOperacional
  ): Promise<AssinaturaManualOperacional> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(TenantConfiguracaoOrm);
      const [configuracaoAtual, interesseAtual] = await Promise.all([
        repositorio.findOne({ where: { tenantId, chave: CHAVE_PLANO_SAAS } }),
        repositorio.findOne({ where: { tenantId, chave: CHAVE_INTERESSE_ASSINATURA } })
      ]);
      const plano = resolverPlanoSaas(dados.planoId);
      const atualizadoEm = new Date().toISOString();
      const renovacaoEm = this.textoOpcional(dados.renovacaoEm);
      const observacaoResolucao = this.textoOpcional(dados.observacao);
      const assinatura: AssinaturaManualOperacional = {
        tenantId,
        planoId: plano.id,
        plano: plano.nome,
        status: dados.status ?? 'ativa',
        origem: 'operacao_manual',
        ...(renovacaoEm ? { renovacaoEm } : {}),
        atualizadoPorUsuarioId: usuarioId,
        atualizadoEm
      };

      await repositorio.save(
        repositorio.create({
          id: configuracaoAtual?.id,
          tenantId,
          chave: CHAVE_PLANO_SAAS,
          valor: { ...assinatura },
          criadoEm: configuracaoAtual?.criadoEm
        })
      );

      if (interesseAtual) {
        const solicitacao = this.mapearSolicitacaoAssinatura(tenantId, interesseAtual.valor);
        await repositorio.save(
          repositorio.create({
            id: interesseAtual.id,
            tenantId,
            chave: CHAVE_INTERESSE_ASSINATURA,
            valor: {
              ...solicitacao,
              status: 'concluida',
              planoAplicadoId: plano.id,
              resolvidoPorUsuarioId: usuarioId,
              resolvidoEm: atualizadoEm,
              ...(observacaoResolucao ? { observacaoResolucao } : {})
            },
            criadoEm: interesseAtual.criadoEm
          })
        );
      }

      return assinatura;
    });
  }

  async atualizarSolicitacaoLgpd(
    tenantId: string,
    usuarioId: string,
    protocolo: string,
    dados: AtualizarSolicitacaoLgpdOperacional
  ): Promise<SolicitacaoLgpdOperacional> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      // Serializa a decisao operacional com a triagem da clinica no mesmo pedido.
      const [original] = await gerenciador.query(`
        select id from consentimentos_lgpd
        where tenant_id = $1 and metadados->>'protocolo' = $2
          and tipo in ('solicitacao_lgpd_retificacao', 'solicitacao_lgpd_exclusao')
        order by aceito_em asc, id asc limit 1 for update
      `, [tenantId, protocolo]);
      if (!original) throw new NotFoundException('Solicitacao LGPD nao encontrada.');
      const eventos = await this.carregarEventosSolicitacoesLgpd(gerenciador, tenantId);
      const solicitacao = this.consolidarSolicitacoesLgpd(eventos).find((item) => item.protocolo === protocolo);
      if (!solicitacao) throw new NotFoundException('Solicitacao LGPD nao encontrada.');

      const agora = new Date(Math.max(Date.now(), solicitacao.atualizadoEm.getTime() + 1));
      const repositorio = gerenciador.getRepository(ConsentimentoLgpdOrm);
      await repositorio.save(
        repositorio.create({
          tenantId,
          usuarioId,
          tipo: 'tratativa_lgpd',
          versao: '2026-09',
          aceitoEm: agora,
          detalhesCriptografados: cifrarDetalhesSolicitacaoLgpd(dados.detalhes, this.criptografia),
          metadados: {
            pacienteId: solicitacao.pacienteId,
            protocolo,
            status: dados.status,
            responsavelId: usuarioId
          }
        })
      );

      return {
        ...solicitacao,
        status: dados.status,
        atualizadoEm: agora,
        responsavelId: usuarioId,
        ultimaTratativa: dados.detalhes?.trim() || solicitacao.ultimaTratativa
      };
    });
  }

  async obterDetalheSolicitacaoLgpd(tenantId: string, protocolo: string): Promise<DetalheSolicitacaoLgpdOperacional> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const eventos = await this.carregarEventosSolicitacoesLgpd(gerenciador, tenantId);
      return this.montarDetalheSolicitacaoLgpd(eventos, protocolo);
    });
  }

  async exportarSolicitacaoLgpdCsv(tenantId: string, protocolo: string): Promise<string> {
    const detalhe = await this.obterDetalheSolicitacaoLgpd(tenantId, protocolo);
    return this.montarCsv(
      ['protocolo', 'pacienteId', 'tipo', 'status', 'criadoEm', 'responsavelId', 'detalhes'],
      detalhe.historico.map((evento) => [
        detalhe.protocolo,
        detalhe.pacienteId,
        detalhe.tipo,
        evento.status,
        this.serializarData(evento.criadoEm),
        evento.responsavelId ?? '',
        evento.detalhes ?? ''
      ])
    );
  }

  async prepararRespostaSolicitacaoLgpd(
    tenantId: string,
    usuarioId: string,
    protocolo: string
  ): Promise<RespostaSolicitacaoLgpdOperacional> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const eventos = await this.carregarEventosSolicitacoesLgpd(gerenciador, tenantId);
      const detalhe = this.montarDetalheSolicitacaoLgpd(eventos, protocolo);
      const resposta = this.montarRespostaSolicitacaoLgpd(detalhe);
      const repositorio = gerenciador.getRepository(ConsentimentoLgpdOrm);

      await repositorio.save(
        repositorio.create({
          tenantId,
          usuarioId,
          tipo: 'resposta_lgpd_preparada',
          versao: '2026-09',
          aceitoEm: resposta.geradoEm,
          metadados: {
            pacienteId: detalhe.pacienteId,
            protocolo,
            status: detalhe.status,
            responsavelId: usuarioId,
            assuntoEmail: resposta.assuntoEmail,
            canaisSugeridos: resposta.canaisSugeridos
          }
        })
      );

      return resposta;
    });
  }

  async obterRetencaoDados(tenantId: string): Promise<RetencaoDadosOperacional> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => this.montarRetencaoDados(gerenciador, tenantId));
  }

  async programarRetencaoDados(tenantId: string, usuarioId: string): Promise<ProgramacaoRetencaoDadosOperacional> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const retencao = await this.montarRetencaoDados(gerenciador, tenantId);
      const programadoEm = new Date();
      const protocolo = this.gerarProtocoloRetencao(programadoEm);
      const repositorio = gerenciador.getRepository(ConsentimentoLgpdOrm);

      await repositorio.save(
        repositorio.create({
          tenantId,
          usuarioId,
          tipo: 'retencao_dados_programada',
          versao: VERSAO_RETENCAO_DADOS,
          aceitoEm: programadoEm,
          metadados: {
            origem: 'operacoes',
            acao: 'planejamento_retencao',
            protocolo,
            totalItensVencidos: retencao.resumo.totalVencidos,
            politicas: retencao.politicas.map((politica) => politica.id),
            resumo: retencao.resumo
          }
        })
      );

      return {
        protocolo,
        status: 'programada',
        programadoEm,
        totalItensVencidos: retencao.resumo.totalVencidos,
        resumo: retencao.resumo
      };
    });
  }

  async listarAuditoria(tenantId: string, filtros: FiltrosAuditoriaOperacional = {}): Promise<UserActionLogOrm[]> {
    return this.executorTenant.executar(tenantId, (gerenciador) => {
      return gerenciador.getRepository(UserActionLogOrm).find({
        where: this.criarWhereAuditoria(tenantId, filtros),
        order: { criadoEm: 'DESC' },
        take: this.normalizarLimite(filtros.limite ?? 50)
      });
    });
  }

  async listarAuditoriaPaginada(
    tenantId: string,
    filtros: FiltrosAuditoriaOperacional = {}
  ): Promise<ResultadoPaginado<UserActionLogOrm>> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const limite = this.normalizarLimite(filtros.limite ?? 50);
      const pagina = this.normalizarPagina(filtros.pagina ?? 1);
      const [itens, total] = await gerenciador.getRepository(UserActionLogOrm).findAndCount({
        where: this.criarWhereAuditoria(tenantId, filtros),
        order: { criadoEm: 'DESC' },
        take: limite,
        skip: (pagina - 1) * limite
      });

      return { itens, total, pagina, limite };
    });
  }

  async exportarAuditoriaCsv(tenantId: string, filtros: FiltrosAuditoriaOperacional = {}): Promise<string> {
    const eventos = await this.listarAuditoria(tenantId, { ...filtros, limite: this.normalizarLimiteExportacao(filtros.limite) });
    return this.montarCsv(
      ['criadoEm', 'acao', 'recursoTipo', 'recursoId', 'usuarioId', 'ip', 'metadados'],
      eventos.map((evento) => [
        this.serializarData(evento.criadoEm),
        evento.acao,
        evento.recursoTipo ?? '',
        evento.recursoId ?? '',
        evento.usuarioId ?? '',
        evento.ip ?? '',
        this.serializarMetadados(evento.metadados)
      ])
    );
  }

  async exportarFalhasOutboxCsv(tenantId: string, filtros: FiltrosOutboxOperacional = {}): Promise<string> {
    const resultado = await this.listarFalhasOutboxPaginado(tenantId, {
      ...filtros,
      pagina: 1,
      limite: this.normalizarLimiteExportacao(filtros.limite)
    });
    return this.montarCsv(
      ['criadoEm', 'tipo', 'status', 'tentativas', 'erro', 'mensagemId'],
      resultado.itens.map((evento) => [
        this.serializarData(evento.criadoEm),
        evento.tipo,
        evento.status,
        String(evento.tentativas),
        evento.erro ?? '',
        evento.mensagemId ?? ''
      ])
    );
  }

  async listarFalhasComunicacao(
    tenantId: string,
    filtros: FiltrosFalhasComunicacao = {}
  ): Promise<ResultadoFalhasComunicacao> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const limite = this.normalizarLimite(filtros.limite ?? 25);
      const pagina = this.normalizarPagina(filtros.pagina ?? 1);
      const falhas = (await this.carregarFalhasComunicacao(gerenciador, tenantId, filtros)).sort(
        (a, b) => this.timestampData(b.criadoEm) - this.timestampData(a.criadoEm)
      );

      return {
        itens: falhas.slice((pagina - 1) * limite, pagina * limite),
        total: falhas.length,
        pagina,
        limite,
        resumo: this.resumirFalhasComunicacao(falhas)
      };
    });
  }

  async reprocessarFalhaComunicacao(tenantId: string, id: string): Promise<FalhaComunicacaoOperacional> {
    const [origem, referenciaId] = id.split(':');
    if (origem === 'mensagem') return this.reprocessarMensagemFalha(tenantId, referenciaId);
    if (origem === 'outbox') return this.mapearFalhaOutbox(await this.reabrirEventoOutbox(tenantId, referenciaId));
    if (origem === 'google_calendar') return this.reprocessarGoogleCalendar(tenantId, referenciaId);
    throw new NotFoundException('Falha de comunicacao nao encontrada.');
  }

  private criarWhereAuditoria(tenantId: string, filtros: FiltrosAuditoriaOperacional): FindOptionsWhere<UserActionLogOrm> {
    const where: FindOptionsWhere<UserActionLogOrm> = { tenantId };
    const intervalo = this.normalizarIntervalo(filtros.inicio, filtros.fim);

    if (filtros.acao) where.acao = filtros.acao;
    if (filtros.recursoTipo) where.recursoTipo = filtros.recursoTipo;
    if (filtros.recursoId) where.recursoId = filtros.recursoId;
    if (filtros.usuarioId) where.usuarioId = filtros.usuarioId;
    if (intervalo) where.criadoEm = intervalo;
    return where;
  }

  private criarWhereOutbox(tenantId: string, filtros: FiltrosOutboxOperacional): FindOptionsWhere<OutboxEventoOrm> {
    const where: FindOptionsWhere<OutboxEventoOrm> = { tenantId, status: 'falhou' };
    const intervalo = this.normalizarIntervalo(filtros.inicio, filtros.fim);

    if (filtros.tipo) where.tipo = filtros.tipo;
    if (intervalo) where.criadoEm = intervalo;
    return where;
  }

  private async carregarFalhasComunicacao(
    gerenciador: EntityManager,
    tenantId: string,
    filtros: FiltrosFalhasComunicacao
  ): Promise<FalhaComunicacaoOperacional[]> {
    const intervalo = this.normalizarIntervalo(filtros.inicio, filtros.fim);
    const [mensagens, outbox, consultas] = await Promise.all([
      gerenciador.getRepository(MensagemNotificacaoOrm).find({
        // R4-750-03: mensagem de ficha eliminada é só histórico; não há o que reenviar.
        where: {
          tenantId,
          status: 'falhou',
          payload: Not(JsonContains({ conteudoEliminado: true })),
          ...(intervalo ? { criadoEm: intervalo } : {})
        },
        order: { criadoEm: 'DESC' },
        take: 500
      }),
      gerenciador.getRepository(OutboxEventoOrm).find({
        where: { tenantId, status: 'falhou', ...(intervalo ? { criadoEm: intervalo } : {}) },
        order: { criadoEm: 'DESC' },
        take: 500
      }),
      gerenciador.getRepository(AgendaConsultaOrm).find({
        where: { tenantId, ...(intervalo ? { atualizadoEm: intervalo } : {}) },
        order: { atualizadoEm: 'DESC' },
        take: 500
      })
    ]);
    const canalIds = mensagens.map((mensagem) => mensagem.canalId).filter((id): id is string => Boolean(id));
    const canais = canalIds.length
      ? await gerenciador.getRepository(CanalNotificacaoOrm).find({ where: { tenantId, id: In(canalIds) } })
      : [];
    const canaisPorId = new Map(canais.map((canal) => [canal.id, canal]));

    return [
      ...mensagens.map((mensagem) => this.mapearFalhaMensagem(mensagem, canaisPorId.get(mensagem.canalId ?? ''))),
      ...outbox.map((evento) => this.mapearFalhaOutbox(evento)),
      ...consultas.flatMap((consulta) => this.mapearFalhasGoogleCalendar(consulta))
    ]
      .filter((falha) => !filtros.origem || falha.origem === filtros.origem)
      .filter((falha) => !filtros.canal || falha.canal === filtros.canal)
      .filter((falha) => !filtros.tipo || falha.tipo === filtros.tipo);
  }

  private mapearFalhaMensagem(mensagem: MensagemNotificacaoOrm, canal?: CanalNotificacaoOrm): FalhaComunicacaoOperacional {
    return {
      id: `mensagem:${mensagem.id}`,
      origem: 'mensagem',
      canal: this.normalizarCanalFalha(canal?.tipo),
      tipo: this.textoPayload(mensagem.payload, 'evento') ?? 'mensagem_notificacao',
      referenciaId: mensagem.id,
      pacienteId: mensagem.pacienteId,
      erro: mensagem.erro,
      criadoEm: mensagem.criadoEm,
      reprocessavel: Boolean(mensagem.canalId && mensagem.templateId),
      resumo: this.resumirPayloadComunicacao(mensagem.payload)
    };
  }

  private mapearFalhaOutbox(evento: OutboxEventoOrm): FalhaComunicacaoOperacional {
    return {
      id: `outbox:${evento.id}`,
      origem: 'outbox',
      canal: 'outbox',
      tipo: evento.tipo,
      referenciaId: evento.id,
      erro: evento.erro,
      tentativas: evento.tentativas,
      criadoEm: evento.criadoEm,
      reprocessavel: true,
      resumo: this.resumirPayloadComunicacao(evento.payload)
    };
  }

  private mapearFalhasGoogleCalendar(consulta: AgendaConsultaOrm): FalhaComunicacaoOperacional[] {
    // R4-709-10: coluna própria do resumo (ou o legado do JSON, antes da primeira escrita com sequência).
    const google = this.objeto(resumoGoogleDaConsulta(consulta));
    if (google.sincronizado !== false) return [];

    const motivo = typeof google.motivo === 'string' ? google.motivo : 'google_calendar';
    if (motivo === 'evento_google_ausente') return [];
    // R4-709-29: evento já cancelado no Google: visível, com orientação fixa e sem reprocessamento (o mesmo POST só
    // repetiria o 409).
    const cancelado = motivo === MOTIVO_EVENTO_GOOGLE_CANCELADO;

    return [
      {
        id: `google_calendar:${consulta.id}`,
        origem: 'google_calendar',
        canal: 'google_calendar',
        tipo: motivo,
        referenciaId: consulta.id,
        pacienteId: consulta.pacienteId,
        erro: cancelado ? ERRO_EVENTO_GOOGLE_CANCELADO : typeof google.erro === 'string' ? google.erro : motivo,
        criadoEm: consulta.atualizadoEm ?? consulta.criadoEm,
        reprocessavel: !cancelado,
        resumo: consulta.titulo
      }
    ];
  }

  private resumirFalhasComunicacao(falhas: FalhaComunicacaoOperacional[]): ResumoFalhasComunicacao {
    return falhas.reduce<ResumoFalhasComunicacao>(
      (resumo, falha) => {
        resumo.total += 1;
        resumo.reprocessaveis += falha.reprocessavel ? 1 : 0;
        if (falha.canal === 'email') resumo.email += 1;
        else if (falha.canal === 'whatsapp') resumo.whatsapp += 1;
        else if (falha.canal === 'google_calendar') resumo.googleCalendar += 1;
        else if (falha.canal === 'outbox') resumo.outbox += 1;
        else resumo.outras += 1;
        return resumo;
      },
      { total: 0, email: 0, whatsapp: 0, googleCalendar: 0, outbox: 0, outras: 0, reprocessaveis: 0 }
    );
  }

  private montarAlertasHealth(health: HealthDetalhado): AlertaOperacional[] {
    return Object.entries(health.checks).flatMap(([nome, check]) => this.mapearAlertaHealth(nome, check));
  }

  private mapearAlertaHealth(nome: string, check: CheckHealth): AlertaOperacional[] {
    if (check.status === 'ok') return [];

    const origem: OrigemAlertaOperacional = nome === 'backend' || nome === 'banco' ? 'servico' : 'integracao';
    const severidade: SeveridadeAlertaOperacional = check.status === 'falha' ? 'critico' : 'atencao';
    const nomeVisivel = this.nomeCheckHealth(nome);
    const sufixoId = check.status === 'degradado' ? 'degradada' : check.status;

    return [
      {
        id: `${origem}.${nome}.${sufixoId}`,
        severidade,
        origem,
        titulo: `${nomeVisivel} ${check.status === 'falha' ? 'indisponivel' : 'degradado'}`,
        mensagem:
          check.status === 'falha'
            ? 'Dependencia critica falhou no healthcheck detalhado.'
            : 'Dependencia operacional esta degradada ou incompleta.',
        acaoSugerida: `Validar /health/detalhado e seguir o runbook de ${nomeVisivel}.`,
        referencia: nome
      }
    ];
  }

  private montarAlertasDeploy(): AlertaOperacional[] {
    if (process.env.NODE_ENV !== 'production') return [];
    if (process.env.RENDER_GIT_COMMIT || process.env.RENDER_SERVICE_ID) return [];

    return [
      {
        id: 'deploy.metadados_ausentes',
        severidade: 'informativo',
        origem: 'deploy',
        titulo: 'Deploy sem metadados de release',
        mensagem: 'Ambiente de producao nao expoe metadados de release para diagnostico.',
        acaoSugerida: 'Configurar metadados do provedor de deploy ou registrar commit ativo no ambiente.',
        metrica: 'deploy_metadados',
        valor: 0
      }
    ];
  }

  /**
   * Uptime do processo, em segundos inteiros.
   *
   * Isolado em metodo para que o teste possa fixar o valor: a taxa de um dos
   * alertas depende dele, e um limiar que so pode ser exercitado esperando o
   * relogio nao seria exercitado.
   */
  private obterUptimeSegundos(): number {
    return Math.max(1, Math.floor(process.uptime()));
  }

  /** Eventos por hora de uptime, com uma casa decimal. Ver os limiares no topo do arquivo. */
  private calcularPorHora(total: number, uptimeSegundos: number): number {
    return Number(((total * SEGUNDOS_POR_HORA) / Math.max(1, uptimeSegundos)).toFixed(1));
  }

  /**
   * A conta exposta ao operador, no formato de `referencia` que os alertas deste
   * arquivo ja usam. Sao apenas numeros e nomes de limiar -- nenhum
   * identificador, nenhuma rota, nenhum alvo, conforme a secao 4.2 da politica
   * de redacao.
   */
  private descreverContagem(
    total: number,
    uptimeSegundos: number,
    porHora: number,
    limiares: Record<string, number>
  ): string {
    const partes = [`total:${total}`, `uptimeSegundos:${uptimeSegundos}`, `porHora:${porHora}`];
    for (const [nome, valor] of Object.entries(limiares)) partes.push(`${nome}:${valor}`);
    return partes.join(';');
  }

  /**
   * Falha de gravacao da trilha de auditoria (fecha a lacuna da secao 7 da
   * politica: ate aqui o contador existia e ninguem o lia em producao).
   *
   * Fica neste pipeline, atras de `SuperAdmin`, e **nao** em `/health/detalhado`
   * -- aquele endpoint e publico e nao autenticado, e dizer a um anonimo que a
   * trilha parou de gravar entrega a janela de oportunidade. E o mesmo
   * precedente ja escrito no `@Get('providers')` do controlador.
   *
   * O numero e do processo, como os alertas de health e de deploy desta mesma
   * lista, e nao do tenant que chamou: quem le nao deve atribui-lo ao proprio
   * tenant. Ele nao carrega identificador nenhum justamente por isso.
   */
  private montarAlertaFalhaTrilha(uptimeSegundos: number): AlertaOperacional[] {
    const total = obterTotalFalhasAuditoria();
    if (total < FALHAS_TRILHA_LIMIAR_CRITICO) return [];

    const porHora = this.calcularPorHora(total, uptimeSegundos);

    return [
      {
        id: 'servico.auditoria.falha_gravacao',
        severidade: 'critico',
        origem: 'servico',
        titulo: 'Trilha de auditoria falhou ao gravar',
        mensagem:
          'Houve acesso sem registro correspondente na trilha. A contagem e do processo desta replica, acumulada desde o boot.',
        acaoSugerida:
          'Seguir o runbook de resposta da trilha: conferir banco e conexao, estimar a janela sem registro e preservar a evidencia antes de reiniciar o processo.',
        metrica: 'auditoria_falha_gravacao_total',
        valor: total,
        referencia: this.descreverContagem(total, uptimeSegundos, porHora, {
          limiarCritico: FALHAS_TRILHA_LIMIAR_CRITICO
        })
      }
    ];
  }

  /**
   * Volume de negativa de autorizacao.
   *
   * O sinal e volume, nao alvo: a trilha ja guarda a linha de cada negativa
   * distinta, com tenant, usuario e recurso, atras dos mesmos controles. Este
   * alerta existe para dizer que o volume saiu do normal, e por isso carrega so
   * contagem, taxa e limiar -- repetir aqui quem foi negado e onde
   * transformaria um painel de operacao num indice de sondagem.
   *
   * A contagem vem de {@link obterTotalNegativasAutorizacao}, que conta evento
   * observado e nao linha gravada; ver a justificativa da escolha no proprio
   * modulo que a incrementa.
   */
  private montarAlertaVolumeNegativas(uptimeSegundos: number): AlertaOperacional[] {
    const total = obterTotalNegativasAutorizacao();
    const porHora = this.calcularPorHora(total, uptimeSegundos);
    const taxaVale = uptimeSegundos >= UPTIME_MINIMO_PARA_TAXA_SEGUNDOS;
    const critico = total >= NEGATIVAS_LIMIAR_CRITICO || (taxaVale && porHora >= NEGATIVAS_LIMIAR_CRITICO);
    const atencao = total >= NEGATIVAS_LIMIAR_ATENCAO || (taxaVale && porHora >= NEGATIVAS_LIMIAR_ATENCAO);

    if (!atencao && !critico) return [];

    return [
      {
        id: 'servico.autorizacao.negativas_volume',
        severidade: critico ? 'critico' : 'atencao',
        origem: 'servico',
        titulo: 'Volume de negativa de autorizacao acima do esperado',
        mensagem:
          'O numero de negativas de autorizacao observadas passou do limiar. A contagem e do processo desta replica, acumulada desde o boot.',
        acaoSugerida:
          'Abrir a trilha em /operacoes/auditoria, filtrar por auth.autorizacao.negada e separar erro de papel concedido de sondagem de recurso.',
        metrica: 'autorizacao_negada_total',
        valor: total,
        referencia: this.descreverContagem(total, uptimeSegundos, porHora, {
          limiarAtencao: NEGATIVAS_LIMIAR_ATENCAO,
          limiarCritico: NEGATIVAS_LIMIAR_CRITICO
        })
      }
    ];
  }

  private montarAlertasOutbox(pendentesAtrasados: number, processandoAtrasados: number): AlertaOperacional[] {
    const alertas: AlertaOperacional[] = [];

    if (pendentesAtrasados > 0) {
      alertas.push({
        id: 'fila.outbox.pendente.atrasado',
        severidade: 'critico',
        origem: 'fila',
        titulo: 'Outbox com eventos pendentes atrasados',
        mensagem: 'Existem eventos pendentes acima da janela operacional esperada.',
        acaoSugerida: 'Verificar Redis, processador de outbox e central de falhas antes de liberar novos envios.',
        metrica: 'outbox_pendente_atrasado',
        valor: pendentesAtrasados
      });
    }

    if (processandoAtrasados > 0) {
      alertas.push({
        id: 'fila.outbox.processando.atrasado',
        severidade: 'atencao',
        origem: 'fila',
        titulo: 'Outbox com eventos processando por tempo excessivo',
        mensagem: 'Existem eventos em processamento acima da janela operacional esperada.',
        acaoSugerida: 'Conferir logs do worker e reprocessar eventos travados quando aplicavel.',
        metrica: 'outbox_processando_atrasado',
        valor: processandoAtrasados
      });
    }

    return alertas;
  }

  /** R4-781-09: cópia que nenhuma ficha usa e que o armazenamento ainda não confirmou apagada. */
  private montarAlertaCopiasAnexo(atrasadas: number): AlertaOperacional[] {
    if (!atrasadas) return [];
    return [{
      id: 'fila.copias_anexo.atrasada',
      severidade: 'atencao',
      origem: 'fila',
      titulo: 'Cópias de anexos sem confirmação de exclusão',
      mensagem: 'Há cópias de arquivos, que nenhuma ficha usa, sem confirmação do armazenamento há mais de um dia.',
      acaoSugerida: exclusaoAnexosHabilitada()
        ? 'O OctaClin tenta de novo a cada hora. Se o número não cair em um dia, fale com o suporte.'
        : 'Parte delas pode estar parada porque a exclusão automática de arquivos está desligada neste ambiente. Fale com o suporte.',
      metrica: 'copias_anexo_atrasadas',
      valor: atrasadas
    }];
  }

  /** CV-04 D10. Só a contagem: a chave do arquivo contém os identificadores da ficha. */
  private montarAlertaAnexosEliminados(atrasados: number): AlertaOperacional[] {
    if (!atrasados) return [];
    return [{
      id: 'fila.anexos_ficha_eliminada.atrasado',
      severidade: 'atencao',
      origem: 'fila',
      titulo: 'Anexos de fichas eliminadas ainda no armazenamento',
      mensagem: 'Há arquivos por apagar, ou fichas por conferir, sem confirmação do armazenamento há mais de um dia.',
      acaoSugerida: exclusaoAnexosHabilitada()
        ? 'O OctaClin tenta de novo a cada hora. Se o número não cair em um dia, fale com o suporte.'
        : 'A exclusão automática de arquivos está desligada neste ambiente. Fale com o suporte.',
      metrica: 'anexos_ficha_eliminada_atrasados',
      valor: atrasados
    }];
  }

  private montarAlertasFalhasComunicacao(falhas: FalhaComunicacaoOperacional[]): AlertaOperacional[] {
    if (!falhas.length) return [];

    const resumo = this.resumirFalhasComunicacao(falhas);
    return [
      {
        id: 'integracao.comunicacoes.falhas',
        severidade: 'atencao',
        origem: 'integracao',
        titulo: 'Falhas de comunicacao aguardam tratamento',
        mensagem: 'Existem falhas reprocessaveis ou pendentes na central de comunicacoes.',
        acaoSugerida: 'Abrir /operacoes/comunicacoes/falhas, filtrar por canal e reprocessar os itens corrigiveis.',
        metrica: 'falhas_comunicacao_total',
        valor: resumo.total,
        referencia: `email:${resumo.email};whatsapp:${resumo.whatsapp};calendar:${resumo.googleCalendar};outbox:${resumo.outbox}`
      }
    ];
  }

  private montarResultadoAlertas(geradoEm: Date, itens: AlertaOperacional[]): ResultadoAlertasOperacionais {
    const resumo = itens.reduce(
      (acc, alerta) => {
        acc.total += 1;
        if (alerta.severidade === 'critico') acc.criticos += 1;
        else if (alerta.severidade === 'atencao') acc.atencao += 1;
        else acc.informativos += 1;
        return acc;
      },
      { total: 0, criticos: 0, atencao: 0, informativos: 0 }
    );

    return {
      status: resumo.criticos > 0 ? 'critico' : resumo.atencao > 0 ? 'atencao' : resumo.informativos > 0 ? 'informativo' : 'ok',
      geradoEm,
      resumo,
      itens: itens.sort((a, b) => this.pesoSeveridade(b.severidade) - this.pesoSeveridade(a.severidade))
    };
  }

  private pesoSeveridade(severidade: SeveridadeAlertaOperacional): number {
    if (severidade === 'critico') return 3;
    if (severidade === 'atencao') return 2;
    return 1;
  }

  private nomeCheckHealth(nome: string): string {
    const nomes: Record<string, string> = {
      backend: 'Backend',
      banco: 'Banco',
      redis: 'Redis',
      email: 'Email',
      whatsapp: 'WhatsApp',
      googleCalendar: 'Google Calendar'
    };
    return nomes[nome] ?? nome;
  }

  private async reprocessarMensagemFalha(tenantId: string, mensagemId: string): Promise<FalhaComunicacaoOperacional> {
    // R4-788-03: a associação manual do WhatsApp pode trocar a ficha da mensagem antes de a linha ser travada. A ficha
    // nova só pode ser travada em outra transação, para manter a ordem ficha → mensagem.
    for (let tentativa = 0; tentativa < LIMITE_RELEITURAS_VINCULO; tentativa += 1) {
      const falha = await this.reprocessarMensagemDaFichaLida(tenantId, mensagemId);
      if (falha) return falha;
    }
    throw new ConflictException('A mensagem mudou de paciente durante o reprocessamento. Tente de novo.');
  }

  /** `undefined`: o vínculo com a ficha (ou a própria falha) mudou depois da primeira leitura; nada foi gravado. */
  private async reprocessarMensagemDaFichaLida(tenantId: string, mensagemId: string): Promise<FalhaComunicacaoOperacional | undefined> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(MensagemNotificacaoOrm);
      const naoEncontrada = () => new NotFoundException('Mensagem falha nao encontrada.');
      // CV-04 fatia 4a: mensagem de ficha só volta à fila se a ficha aceita escrita (DELETED ou ausente, 404;
      // DELETION_PENDING, 409). A ficha é travada antes da mensagem, a ordem da eliminação, até o commit.
      const previa = await repositorio.findOne({ select: { id: true, pacienteId: true }, where: { id: mensagemId, tenantId, status: 'falhou' } });
      if (!previa) throw naoEncontrada();
      if (previa.pacienteId) {
        const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
          select: { id: true, statusCicloVida: true },
          where: { id: previa.pacienteId, tenantId, statusCicloVida: Not('DELETED') },
          lock: { mode: 'pessimistic_read' }
        });
        if (!ficha) throw naoEncontrada();
        exigirFichaAceitaEscrita(ficha.statusCicloVida);
      }
      const mensagem = await repositorio.findOne({
        where: { id: mensagemId, tenantId, status: 'falhou', pacienteId: previa.pacienteId ?? IsNull() },
        lock: { mode: 'pessimistic_write' }
      });
      if (!mensagem) return undefined;
      if (mensagem.payload?.conteudoEliminado) throw naoEncontrada();

      mensagem.status = 'pendente';
      mensagem.erro = undefined;
      mensagem.enviadoEm = undefined;
      await repositorio.save(mensagem);
      await this.comunicacoes.retomarEventoNotificacao(tenantId, mensagem.id, gerenciador);

      const canal = mensagem.canalId
        ? await gerenciador.getRepository(CanalNotificacaoOrm).findOne({ where: { id: mensagem.canalId, tenantId } })
        : undefined;
      return this.mapearFalhaMensagem(mensagem, canal ?? undefined);
    });
  }

  /**
   * CV-02b lote 2 (R4-691-04): mesma guarda de ciclo de vida do reprocessamento da agenda. Ficha DELETED responde
   * o 404 da central e DELETION_PENDING, 409. A ficha é relida antes do Google (opção C) e a gravação trava
   * ficha → consulta; se a eliminação começou durante a chamada, nada é gravado e o evento recém-criado é
   * removido sem aviso aos convidados.
   */
  private async reprocessarGoogleCalendar(tenantId: string, consultaId: string): Promise<FalhaComunicacaoOperacional> {
    const mensagemNaoEncontrada = 'Falha de Google Calendar nao encontrada.';
    const { consulta, seqEscrita } = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const encontrada = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'escrita',
        mensagemNaoEncontrada
      });
      if (!encontrada) throw new NotFoundException(mensagemNaoEncontrada);
      // R4-709-13: o número desta escrita é alocado sob o lock da consulta, antes de qualquer chamada ao Google.
      return { consulta: encontrada, seqEscrita: await alocarSeqEscritaGoogle(gerenciador, tenantId, encontrada.id) };
    });

    const credenciais = consulta.profissionalId
      ? await this.servicoConexaoGoogle.obterConexaoAtiva(tenantId, consulta.profissionalId)
      : undefined;
    // R4-691-11: DELETION_PENDING responde sem efeito; DELETED ou ausente, o 404 da central (sem o título anterior).
    const estadoFicha = await this.executorTenant.executar(tenantId, (gerenciador) =>
      lerEstadoFichaParaEfeitos(gerenciador, tenantId, consulta.pacienteId)
    );
    if (estadoFicha === 'indisponivel') throw new NotFoundException(mensagemNaoEncontrada);
    if (estadoFicha !== 'aceita') return this.mapearFalhaGoogleSemGravar(consulta);

    // R4-691-44: a ficha é relida dentro do adaptador, depois do token OAuth, imediatamente antes da requisição.
    const fichaAceitaNoEnvio = () => this.executorTenant.executar(tenantId, (gerenciador) =>
      fichaAceitaEfeitosExternos(gerenciador, tenantId, consulta.pacienteId)
    );
    // R4-709-01/11/12: todo ramo é uma escrita (cancelamento, PATCH ou criação), inclusive consulta encerrada. O PATCH
    // usa a mesma decisão única sob lock da Agenda antes do envio e If-Match no Google.
    const escrita =
      consulta.status === 'cancelada'
        ? iniciarCancelamentoGoogle(consulta, seqEscrita)
        : iniciarEscritaGoogle(consulta, (atual: AgendaConsultaOrm) => this.projecaoGoogleOperacional(atual), seqEscrita);
    // R4-709-38: a mesma decisão vale para o POST (consulta sem vínculo), depois do OAuth e antes do envio.
    const confirmarVigencia = consulta.status !== 'cancelada'
      ? (destino?: string | null) => this.executorTenant.executar(tenantId, (gerenciador) => decidirEscritaGoogle(gerenciador, tenantId, consultaId, escrita, destino))
      : undefined;
    const google = await this.executarSincronizacaoGoogle(consulta, credenciais, fichaAceitaNoEnvio, confirmarVigencia);

    const { salvo, visivel } = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const atual = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'escrita',
        mensagemNaoEncontrada,
        ignorarFichaBloqueada: true
      });
      // R4-779-11: o que o Google mostrou vale mesmo sem gravar o resultado.
      if (!atual) await observarEventoDoResultado(gerenciador, tenantId, consultaId, google);
      if (!atual) return { salvo: undefined, visivel: await lerConsultaSemGravar(gerenciador, tenantId, consultaId, mensagemNaoEncontrada) };

      // R4-709-02/07/10/11/13: vínculo e resumo só por SQL explícito, com a precedência da escrita (resultado
      // superado ou mais antigo que o do resumo não substitui nada; a consulta volta como está).
      await registrarResultadoGoogle(gerenciador, tenantId, atual, google, escrita);
      return { salvo: atual, visivel: atual };
    });

    if (!salvo) {
      // R4-691-07/10: só remove o evento que esta chamada criou, com a ficha DELETED (ninguém mais o adota) e sem
      // vínculo. Em DELETION_PENDING o evento fica para a reconciliação (janela residual documentada).
      if (google.sincronizado && google.criadoAgora) {
        try {
          const podeRemover = await this.executorTenant.executar(tenantId, (gerenciador) =>
            podeCompensarEventoCriado(gerenciador, tenantId, consulta.pacienteId, consulta.id, google.eventId)
          );
          if (podeRemover) {
            await this.googleCalendar.cancelarEvento({
              calendarId: google.calendarId,
              eventId: google.eventId,
              credenciais,
              notificarConvidados: false
            });
          }
        } catch {
          // Sem log: o evento carrega o nome do paciente; janela residual documentada na tarefa.
        }
      }
      if (!visivel) throw new NotFoundException(mensagemNaoEncontrada);
      return this.mapearFalhaGoogleSemGravar(visivel);
    }
    // R4-709-42: o POST já tinha saído quando a consulta foi cancelada; o evento vinculado é cancelado no Google.
    const final = escrita.tipo === 'evento' && !escrita.vinculoInicial
      ? await this.cancelarEventoVinculadoAposCancelamento(tenantId, consultaId, consulta.pacienteId, google, credenciais, escrita)
      : undefined;
    const consultaFinal = final ?? salvo;
    return this.mapearFalhasGoogleCalendar(consultaFinal)[0] ?? this.mapearFalhaGoogleSemGravar(consultaFinal);
  }

  /**
   * R4-709-42: como na Agenda, cancela no Google o evento que um POST já enviado vinculou a uma consulta cancelada no
   * meio. A preparação (lock ficha → consulta, vínculo conferido e número alocado) é compartilhada; o DELETE decide o
   * aviso pela ficha relida imediatamente antes do envio, e o resultado é registrado sob o mesmo lock.
   */
  private async cancelarEventoVinculadoAposCancelamento(
    tenantId: string,
    consultaId: string,
    pacienteId: string,
    google: ResultadoGoogleCalendar,
    credenciais: CredenciaisGoogleCalendar | undefined,
    escritaDoPost: EscritaGoogle
  ): Promise<AgendaConsultaOrm | undefined> {
    if (!google.sincronizado) return undefined;
    const escrita = await this.executorTenant.executar(tenantId, (gerenciador) =>
      prepararCancelamentoDoEventoVinculado(gerenciador, tenantId, consultaId, google, escritaDoPost)
    );
    if (!escrita) return undefined;
    const resultado = await this.googleCalendar.cancelarEvento({
      consultaId,
      calendarId: google.calendarId,
      eventId: google.eventId,
      credenciais,
      decidirAvisoNoEnvio: async () => {
        const estado = await this.executorTenant.executar(tenantId, (gerenciador) =>
          lerEstadoFichaParaEfeitos(gerenciador, tenantId, pacienteId)
        );
        if (estado === 'indisponivel') return 'abortar';
        return estado === 'aceita' ? 'notificar' : 'silencioso';
      }
    });
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const atual = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'cancelamento',
        ignorarFichaBloqueada: true
      });
      if (!atual) return undefined;
      await registrarResultadoGoogle(gerenciador, tenantId, atual, resultado, escrita);
      return atual;
    });
  }

  private mapearFalhaGoogleSemGravar(consulta: AgendaConsultaOrm): FalhaComunicacaoOperacional {
    return {
      id: `google_calendar:${consulta.id}`,
      origem: 'google_calendar',
      canal: 'google_calendar',
      tipo: 'google_calendar_reprocessado',
      referenciaId: consulta.id,
      pacienteId: consulta.pacienteId,
      criadoEm: consulta.atualizadoEm ?? new Date(),
      reprocessavel: false,
      resumo: consulta.titulo
    };
  }

  private async executarSincronizacaoGoogle(
    consulta: AgendaConsultaOrm,
    credenciais: CredenciaisGoogleCalendar | undefined,
    confirmarNoEnvio: () => Promise<boolean>,
    confirmarVigencia?: (destino?: string | null) => Promise<DecisaoEscritaGoogle>
  ): Promise<ResultadoGoogleCalendar> {
    const entrada = {
      confirmarNoEnvio,
      ...this.projecaoGoogleOperacional(consulta),
      consultaId: consulta.id,
      credenciais
    };
    // R4-691-08: consulta cancelada nunca cria nem atualiza evento; sem os ids, não há o que cancelar.
    if (consulta.status === 'cancelada') {
      if (!consulta.googleCalendarId || !consulta.googleEventId) {
        // R4-709-49: um POST sem resposta pode ter criado o evento: confere o id da consulta e apaga o ativo.
        if (envioGoogleIncerto(consulta)) {
          return this.googleCalendar.cancelarEventoDaConsultaSemVinculo({
            consultaId: consulta.id,
            envioIncertoDesde: envioIncertoDesdeDaConsulta(consulta),
            credenciais,
            decidirAvisoNoEnvio: async () => ((await confirmarNoEnvio()) ? 'notificar' : 'abortar')
          });
        }
        return { sincronizado: false, motivo: 'evento_google_ausente' };
      }
      return this.googleCalendar.cancelarEvento({
        consultaId: consulta.id,
        calendarId: consulta.googleCalendarId,
        eventId: consulta.googleEventId,
        credenciais,
        decidirAvisoNoEnvio: async () => ((await confirmarNoEnvio()) ? 'notificar' : 'abortar')
      });
    }
    if (consulta.googleCalendarId && consulta.googleEventId) {
      return this.googleCalendar.atualizarEvento({
        ...entrada,
        calendarId: consulta.googleCalendarId,
        eventId: consulta.googleEventId,
        confirmarVigencia
      });
    }
    // R4-709-33: o evento foi excluído no Google; o reprocessamento direto não o recria.
    if (eventoGoogleExcluido(consulta)) return resultadoGoogleSemVinculo(consulta);
    return this.googleCalendar.criarEvento({ ...entrada, confirmarVigencia });
  }

  /** Conteúdo que a central transmite ao Google; é também o conteúdo congelado da escrita (R4-709-01). */
  private projecaoGoogleOperacional(consulta: AgendaConsultaOrm) {
    return {
      resumo: consulta.titulo,
      descricao: this.montarDescricaoGoogleOperacional(consulta),
      inicioEm: consulta.inicioEm,
      fimEm: consulta.fimEm,
      timezone: consulta.timezone,
      local: consulta.local
    };
  }

  private montarDescricaoGoogleOperacional(consulta: AgendaConsultaOrm): string {
    const pacienteNome = this.textoPayload(consulta.payload, 'pacienteNome');
    const profissionalNome = this.textoPayload(consulta.payload, 'profissionalNome');
    return [
      'Consulta registrada no OctaClin.',
      pacienteNome ? `Paciente: ${pacienteNome}` : undefined,
      profissionalNome ? `Profissional: ${profissionalNome}` : undefined,
      consulta.observacoes ? `Observacoes: ${consulta.observacoes}` : undefined
    ]
      .filter((linha): linha is string => Boolean(linha))
      .join('\n');
  }

  private normalizarCanalFalha(valor?: string): CanalFalhaComunicacao {
    if (valor === 'email' || valor === 'whatsapp' || valor === 'push') return valor;
    return 'outro';
  }

  private resumirPayloadComunicacao(payload: Record<string, unknown>): string | undefined {
    return (
      this.textoPayload(payload, 'evento') ??
      this.textoPayload(payload, 'mensagemId') ??
      this.textoPayload(payload, 'consultaId') ??
      this.textoPayload(payload, 'destino')
    );
  }

  private textoPayload(payload: Record<string, unknown> | undefined, chave: string): string | undefined {
    const valor = payload?.[chave];
    return typeof valor === 'string' && valor.trim() ? valor.trim() : undefined;
  }

  private objeto(valor: unknown): Record<string, unknown> {
    return valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
  }

  private politicasRetencaoDados(): PoliticaRetencaoDadosOperacional[] {
    return [
      {
        id: 'auditoria_operacional',
        rotulo: 'Auditoria operacional',
        entidade: 'user_action_logs',
        campoData: 'criadoEm',
        diasRetencao: 3650,
        acao: 'arquivar_exportar',
        baseLegal: 'Obrigacao legal e exercicio regular de direitos',
        descricao: 'Logs sensiveis ficam preservados por 10 anos antes de arquivo controlado.'
      },
      {
        id: 'outbox_processado',
        rotulo: 'Outbox processado',
        entidade: 'outbox_eventos',
        campoData: 'processadoEm',
        diasRetencao: DIAS_RETENCAO_OUTBOX_PROCESSADO,
        acao: 'excluir',
        baseLegal: 'Minimizacao operacional',
        descricao: 'Eventos ja processados sao apagados todo dia, 30 dias depois do processamento. Pendentes ficam.'
      },
      {
        id: 'outbox_falho',
        rotulo: 'Outbox com falha',
        entidade: 'outbox_eventos',
        campoData: 'criadoEm',
        diasRetencao: DIAS_RETENCAO_OUTBOX_FALHO,
        acao: 'excluir',
        baseLegal: 'Minimizacao operacional',
        descricao: 'Eventos que falharam sao apagados todo dia, 90 dias depois de criados. Registro de auditoria e conferencia de copia de anexo que falharam ficam.'
      },
      {
        id: 'sincronizacao_mobile',
        rotulo: 'Sincronizacao mobile',
        entidade: 'sincronizacoes_mobile',
        campoData: 'criadoEm',
        diasRetencao: 365,
        acao: 'anonimizar',
        baseLegal: 'Seguranca e minimizacao',
        descricao: 'Registros tecnicos de sincronizacao podem manter metricas sem dados identificaveis.'
      },
      {
        id: 'mensagens_notificacao_administrativas',
        rotulo: 'Mensagens administrativas',
        entidade: 'mensagens_notificacao',
        campoData: 'criadoEm',
        diasRetencao: 365,
        acao: 'anonimizar',
        baseLegal: 'Execucao do servico e minimizacao',
        descricao:
          'Mensagem sem conteudo clinico (categoria administrativo): retencao padrao de 12 meses apos o fim da finalidade (Fase 261).'
      },
      {
        id: 'mensagens_notificacao_clinicas',
        rotulo: 'Mensagens com conteudo clinico',
        entidade: 'mensagens_notificacao',
        campoData: 'criadoEm',
        diasRetencao: 7300,
        acao: 'preservar',
        baseLegal: 'Guarda de prontuario (Resolucao CFN 594/2017 e Lei 13.787/2018)',
        descricao:
          'Mensagem marcada categoria clinico herda os 20 anos de guarda do prontuario (Fase 261); nenhum remetente atual usa essa categoria.'
      },
      {
        id: 'mensagens_portal_paciente',
        rotulo: 'Respostas clínicas do portal do paciente',
        entidade: 'mensagens_portal_paciente',
        campoData: 'criadoEm',
        diasRetencao: 7300,
        acao: 'preservar',
        baseLegal: 'Guarda de prontuario (Resolucao CFN 594/2017 e Lei 13.787/2018)',
        descricao: 'Mensagens do portal vinculadas à assistência seguem a retenção clínica de 20 anos (Fase 295).'
      },
      {
        id: 'consentimentos_lgpd',
        rotulo: 'Consentimentos LGPD',
        entidade: 'consentimentos_lgpd',
        campoData: 'aceitoEm',
        diasRetencao: 3650,
        acao: 'preservar',
        baseLegal: 'Comprovacao de consentimento e obrigacao legal',
        descricao: 'Registros de consentimento sao preservados para prova historica de conformidade.'
      },
      {
        id: 'arquivos_midia_clinicos',
        rotulo: 'Arquivos clinicos',
        entidade: 'arquivos_midia',
        campoData: 'criadoEm',
        diasRetencao: 7300,
        acao: 'preservar',
        baseLegal: 'Guarda de prontuario (Resolucao CFN 594/2017 e Lei 13.787/2018)',
        descricao:
          'Exame, laudo, foto clinica, documento de avaliacao e outro anexo vinculado a assistencia herdam os 20 anos de guarda do prontuario (Fase 261).'
      },
      {
        id: 'arquivos_midia_temporarios',
        rotulo: 'Arquivos temporarios e exportacoes',
        entidade: 'arquivos_midia',
        campoData: 'criadoEm',
        diasRetencao: 7,
        acao: 'excluir',
        baseLegal: 'Minimizacao operacional',
        descricao: 'Artefato temporario ou de exportacao/download tem no maximo 7 dias de retencao (Fase 261).'
      },
      {
        id: 'arquivos_midia_administrativos',
        rotulo: 'Arquivos administrativos',
        entidade: 'arquivos_midia',
        campoData: 'criadoEm',
        diasRetencao: 90,
        acao: 'excluir',
        baseLegal: 'Minimizacao operacional',
        descricao: 'Anexo puramente administrativo/de suporte tem 90 dias apos o encerramento, salvo necessidade legal especifica (Fase 261).'
      },
      {
        id: 'registros_analises_factuais',
        rotulo: 'Registros factuais de análise nutricional',
        entidade: 'registros_analises_factuais',
        campoData: 'criadoEm',
        diasRetencao: 7300,
        acao: 'preservar',
        baseLegal: 'Guarda de prontuario (Resolucao CFN 594/2017 e Lei 13.787/2018)',
        descricao:
          'Registro cifrado e append-only da análise factual (FOOD06) herda os 20 anos de guarda do prontuário; eliminação exige procedimento fora de banda (migration 1082).'
      }
    ];
  }

  private async montarRetencaoDados(gerenciador: EntityManager, tenantId: string): Promise<RetencaoDadosOperacional> {
    const geradoEm = new Date();
    const politicas = this.politicasRetencaoDados();
    const itens = await Promise.all(
      politicas.map(async (politica) => {
        const corteEm = this.subtrairDias(geradoEm, politica.diasRetencao);
        const vencidos = await this.contarItensVencidosRetencao(gerenciador, tenantId, politica.id, corteEm);
        return {
          politicaId: politica.id,
          rotulo: politica.rotulo,
          acao: politica.acao,
          diasRetencao: politica.diasRetencao,
          corteEm,
          vencidos
        };
      })
    );

    return {
      versao: VERSAO_RETENCAO_DADOS,
      geradoEm,
      politicas,
      resumo: {
        totalVencidos: itens.reduce((total, item) => total + item.vencidos, 0),
        itens
      }
    };
  }

  private contarItensVencidosRetencao(
    gerenciador: EntityManager,
    tenantId: string,
    politicaId: string,
    corteEm: Date
  ): Promise<number> {
    if (politicaId === 'auditoria_operacional') {
      return gerenciador.getRepository(UserActionLogOrm).count({ where: { tenantId, criadoEm: LessThanOrEqual(corteEm) } });
    }

    if (politicaId === 'outbox_processado') {
      // R4-752-02: mesmo critério da purga; evento antigo sem data de processamento conta pela criação.
      const vencido = LessThanOrEqual(corteEm);
      return gerenciador.getRepository(OutboxEventoOrm).count({
        where: [
          { tenantId, status: 'processado', processadoEm: vencido },
          { tenantId, status: 'processado', processadoEm: IsNull(), criadoEm: vencido }
        ]
      });
    }

    if (politicaId === 'outbox_falho') {
      return gerenciador.getRepository(OutboxEventoOrm).count({
        where: { tenantId, status: 'falhou', tipo: Not(In(TIPOS_FALHOS_SEM_PRAZO)), criadoEm: LessThanOrEqual(corteEm) }
      });
    }

    if (politicaId === 'sincronizacao_mobile') {
      return gerenciador
        .getRepository(SincronizacaoMobileOrm)
        .count({ where: { tenantId, status: 'sincronizado', criadoEm: LessThanOrEqual(corteEm) } });
    }

    if (politicaId === 'mensagens_notificacao_administrativas' || politicaId === 'mensagens_notificacao_clinicas') {
      return gerenciador.getRepository(MensagemNotificacaoOrm).count({
        where: {
          tenantId,
          categoria: politicaId === 'mensagens_notificacao_clinicas' ? 'clinico' : 'administrativo',
          status: In(['enviado', 'falhou', 'recebido', 'nota']),
          criadoEm: LessThanOrEqual(corteEm)
        }
      });
    }

    if (politicaId === 'mensagens_portal_paciente') {
      return gerenciador.query<Array<{ total: string }>>(
        'select count(*)::text as total from mensagens_portal_paciente where tenant_id = $1 and criado_em <= $2',
        [tenantId, corteEm]
      ).then((linhas) => Number(linhas[0]?.total ?? 0));
    }

    if (politicaId === 'registros_analises_factuais') {
      return gerenciador.query<Array<{ total: string }>>(
        'select count(*)::text as total from registros_analises_factuais where tenant_id = $1 and criado_em <= $2',
        [tenantId, corteEm]
      ).then((linhas) => Number(linhas[0]?.total ?? 0));
    }

    if (politicaId === 'arquivos_midia_clinicos') {
      return gerenciador.getRepository(ArquivoMidiaOrm).count({
        where: {
          tenantId,
          categoria: In(['exame', 'documento', 'foto', 'diario']),
          status: 'confirmado',
          criadoEm: LessThanOrEqual(corteEm)
        }
      });
    }

    if (politicaId === 'arquivos_midia_temporarios') {
      return gerenciador.getRepository(ArquivoMidiaOrm).count({
        where: {
          tenantId,
          categoria: In(['temporario', 'exportacao']),
          status: 'confirmado',
          criadoEm: LessThanOrEqual(corteEm)
        }
      });
    }

    if (politicaId === 'arquivos_midia_administrativos') {
      return gerenciador.getRepository(ArquivoMidiaOrm).count({
        where: {
          tenantId,
          categoria: 'administrativo',
          status: 'confirmado',
          criadoEm: LessThanOrEqual(corteEm)
        }
      });
    }

    return gerenciador.getRepository(ConsentimentoLgpdOrm).count({
      where: { tenantId, aceitoEm: LessThanOrEqual(corteEm) }
    });
  }

  private subtrairDias(data: Date, dias: number): Date {
    const resultado = new Date(data);
    resultado.setUTCDate(resultado.getUTCDate() - dias);
    return resultado;
  }

  private gerarProtocoloRetencao(data: Date): string {
    const instante = data.toISOString().replace(/\D/g, '').slice(0, 14);
    return `RET-${instante}-${randomUUID().slice(0, 8).toUpperCase()}`;
  }

  private carregarEventosSolicitacoesLgpd(gerenciador: EntityManager, tenantId: string) {
    return gerenciador.getRepository(ConsentimentoLgpdOrm).find({
      where: {
        tenantId,
        tipo: In(['solicitacao_lgpd_retificacao', 'solicitacao_lgpd_exclusao', 'tratativa_lgpd'])
      },
      order: { aceitoEm: 'DESC' }
    });
  }

  private consolidarSolicitacoesLgpd(eventos: ConsentimentoLgpdOrm[]): SolicitacaoLgpdOperacional[] {
    const solicitacoes = new Map<string, SolicitacaoLgpdOperacional>();
    [...eventos]
      .sort((a, b) => this.timestampData(a.aceitoEm) - this.timestampData(b.aceitoEm))
      .forEach((evento) => {
        const protocolo = this.metadadoTexto(evento.metadados, 'protocolo');
        if (!protocolo) return;

        if (evento.tipo.startsWith('solicitacao_lgpd_')) {
          const tipo = evento.tipo.replace('solicitacao_lgpd_', '') as TipoSolicitacaoLgpd;
          if (tipo !== 'retificacao' && tipo !== 'exclusao') return;

          solicitacoes.set(protocolo, {
            protocolo,
            pacienteId: this.metadadoTexto(evento.metadados, 'pacienteId') ?? '',
            usuarioPacienteId: evento.usuarioId,
            tipo,
            status: this.normalizarStatusLgpd(this.metadadoTexto(evento.metadados, 'status')),
            detalhes: lerDetalhesSolicitacaoLgpd(evento, this.criptografia),
            abertoEm: evento.aceitoEm,
            atualizadoEm: evento.aceitoEm
          });
          return;
        }

        if (evento.tipo !== 'tratativa_lgpd') return;
        const solicitacao = solicitacoes.get(protocolo);
        if (!solicitacao) return;

        solicitacao.status = this.normalizarStatusLgpd(this.metadadoTexto(evento.metadados, 'status'));
        solicitacao.atualizadoEm = evento.aceitoEm;
        solicitacao.responsavelId = this.metadadoTexto(evento.metadados, 'responsavelId') ?? evento.usuarioId;
        solicitacao.ultimaTratativa = lerDetalhesSolicitacaoLgpd(evento, this.criptografia) ?? solicitacao.ultimaTratativa;
      });

    return Array.from(solicitacoes.values());
  }

  private montarDetalheSolicitacaoLgpd(eventos: ConsentimentoLgpdOrm[], protocolo: string): DetalheSolicitacaoLgpdOperacional {
    const solicitacao = this.consolidarSolicitacoesLgpd(eventos).find((item) => item.protocolo === protocolo);
    if (!solicitacao) throw new NotFoundException('Solicitacao LGPD nao encontrada.');

    const historico = [...eventos]
      .filter((evento) => this.metadadoTexto(evento.metadados, 'protocolo') === protocolo)
      .sort((a, b) => this.timestampData(a.aceitoEm) - this.timestampData(b.aceitoEm))
      .map((evento) => ({
        id: evento.id,
        tipo: evento.tipo,
        status: this.normalizarStatusLgpd(this.metadadoTexto(evento.metadados, 'status')),
        detalhes: lerDetalhesSolicitacaoLgpd(evento, this.criptografia),
        responsavelId: this.metadadoTexto(evento.metadados, 'responsavelId'),
        criadoEm: evento.aceitoEm
      }));

    return { ...solicitacao, historico };
  }

  private montarRespostaSolicitacaoLgpd(detalhe: DetalheSolicitacaoLgpdOperacional): RespostaSolicitacaoLgpdOperacional {
    const mensagemStatus = this.mensagemRespostaPorStatus(detalhe.status);
    const assuntoEmail = `Atualizacao da solicitacao LGPD ${detalhe.protocolo}`;
    const corpoEmail = [
      `Ola,`,
      '',
      `${mensagemStatus(detalhe.protocolo)}`,
      '',
      `Tipo da solicitacao: ${detalhe.tipo === 'retificacao' ? 'retificacao de dados' : 'exclusao de dados'}.`,
      `Protocolo: ${detalhe.protocolo}.`,
      '',
      'Qualquer duvida, responda esta mensagem para falarmos sobre o atendimento.',
      '',
      'Equipe OctaClin'
    ].join('\n');

    return {
      protocolo: detalhe.protocolo,
      pacienteId: detalhe.pacienteId,
      status: detalhe.status,
      assuntoEmail,
      corpoEmail,
      textoWhatsapp: `${mensagemStatus(detalhe.protocolo)} Protocolo: ${detalhe.protocolo}.`,
      canaisSugeridos: ['email', 'whatsapp'],
      geradoEm: new Date()
    };
  }

  private mensagemRespostaPorStatus(status: StatusSolicitacaoLgpd): (protocolo: string) => string {
    const mensagens: Record<StatusSolicitacaoLgpd, (protocolo: string) => string> = {
      recebida: (protocolo) => `Recebemos seu pedido LGPD ${protocolo} e ele ja esta registrado para atendimento.`,
      em_tratamento: (protocolo) => `Seu pedido LGPD ${protocolo} esta em tratamento.`,
      concluida: (protocolo) => `Seu pedido LGPD ${protocolo} foi concluido.`,
      indeferida: (protocolo) => `Seu pedido LGPD ${protocolo} foi analisado e nao pode ser atendido integralmente neste momento.`
    };
    return mensagens[status];
  }

  private metadadoTexto(metadados: Record<string, unknown> | undefined, chave: string): string | undefined {
    const valor = metadados?.[chave];
    return typeof valor === 'string' && valor.trim() ? valor.trim() : undefined;
  }

  private textoOpcional(valor: unknown): string | undefined {
    return typeof valor === 'string' && valor.trim() ? valor.trim() : undefined;
  }

  private mapearSolicitacaoAssinatura(
    tenantId: string,
    valor?: Record<string, unknown>
  ): SolicitacaoAssinaturaOperacional {
    const planoAtual = resolverPlanoSaas(this.planoOpcional(valor?.planoAtualId) ?? 'gratuito');
    const planoDesejado = this.planoOpcional(valor?.planoDesejado);
    const planoAplicadoId = this.planoOpcional(valor?.planoAplicadoId);
    const status = valor?.status === 'concluida' || valor?.status === 'cancelada' ? valor.status : 'pendente';
    const observacao = this.metadadoTexto(valor, 'observacao');
    const resolvidoPorUsuarioId = this.metadadoTexto(valor, 'resolvidoPorUsuarioId');
    const resolvidoEm = this.metadadoTexto(valor, 'resolvidoEm');
    const observacaoResolucao = this.metadadoTexto(valor, 'observacaoResolucao');

    return {
      tenantId,
      acao: this.acaoAssinatura(valor?.acao),
      status,
      planoAtualId: planoAtual.id,
      planoAtual: this.metadadoTexto(valor, 'planoAtual') ?? planoAtual.nome,
      ...(planoDesejado ? { planoDesejado } : {}),
      ...(observacao ? { observacao } : {}),
      solicitadoPorUsuarioId: this.metadadoTexto(valor, 'solicitadoPorUsuarioId') ?? '',
      solicitadoEm: this.metadadoTexto(valor, 'solicitadoEm') ?? '',
      ...(planoAplicadoId ? { planoAplicadoId } : {}),
      ...(resolvidoPorUsuarioId ? { resolvidoPorUsuarioId } : {}),
      ...(resolvidoEm ? { resolvidoEm } : {}),
      ...(observacaoResolucao ? { observacaoResolucao } : {})
    };
  }

  private acaoAssinatura(valor: unknown): SolicitacaoAssinaturaOperacional['acao'] {
    if (valor === 'downgrade' || valor === 'revisao_limite') return valor;
    return 'upgrade';
  }

  private planoOpcional(valor: unknown): PlanoSaasId | undefined {
    if (valor === 'gratuito' || valor === 'profissional' || valor === 'clinica' || valor === 'enterprise') return valor;
    return undefined;
  }

  private normalizarStatusLgpd(status?: string): StatusSolicitacaoLgpd {
    if (status === 'em_tratamento' || status === 'concluida' || status === 'indeferida') return status;
    return 'recebida';
  }

  private timestampData(valor?: Date): number {
    if (!valor) return 0;
    return valor instanceof Date ? valor.getTime() : new Date(valor).getTime();
  }

  private normalizarLimite(limite: number): number {
    if (!Number.isFinite(limite)) return 50;
    return Math.min(Math.max(Math.trunc(limite), 1), 100);
  }

  private normalizarLimiteExportacao(limite?: number): number {
    if (!limite || !Number.isFinite(limite)) return 500;
    return Math.min(Math.max(Math.trunc(limite), 1), 1000);
  }

  private normalizarPagina(pagina: number): number {
    if (!Number.isFinite(pagina)) return 1;
    return Math.max(Math.trunc(pagina), 1);
  }

  private normalizarIntervalo(inicioValor?: string, fimValor?: string) {
    const inicio = this.normalizarData(inicioValor);
    const fim = this.normalizarData(fimValor);

    if (inicio && fim) return Between(inicio, fim);
    if (inicio) return MoreThanOrEqual(inicio);
    if (fim) return LessThanOrEqual(fim);
    return undefined;
  }

  private normalizarData(valor?: string): Date | undefined {
    if (!valor) return undefined;
    const data = new Date(valor);
    return Number.isNaN(data.getTime()) ? undefined : data;
  }

  private montarCsv(cabecalho: string[], linhas: unknown[][]): string {
    return montarCsv(cabecalho, linhas);
  }

  private serializarData(valor?: Date): string {
    if (!valor) return '';
    return valor instanceof Date ? valor.toISOString() : String(valor);
  }

  private serializarMetadados(metadados?: Record<string, unknown>): string {
    const pares = Object.entries(metadados ?? {}).filter(([, valor]) => ['string', 'number', 'boolean'].includes(typeof valor));
    return pares.map(([chave, valor]) => `${chave}=${String(valor)}`).join(';');
  }
}
