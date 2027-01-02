'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CalendarCheck,
  CheckCircle2,
  Clipboard,
  Clock,
  Copy,
  Download,
  Link2,
  Mail,
  MessageCircle,
  BadgeDollarSign,
  RefreshCcw,
  Save,
  UserX,
  Video,
  XCircle
} from 'lucide-react';
import { ErroCampo, useErroCampo } from '@/components/ui/erro-campo';
import { Botao, classesBotao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo } from '@/components/ui/cartao';
import { AreaTexto, Campo, Rotulo, Selecao } from '@/components/ui/campo';
import { Aviso, AvisoRegiao, BarraCarregamento, EsqueletoPagina, EstadoFalha, EstadoPermissaoNegada, EstadoVazio } from '@/components/ui/feedback';
import { Modal, ModalConfirmacao } from '@/components/ui/modal';
import { DecisaoReagendamentoAposFalta } from '@/components/agenda/decisao-reagendamento-apos-falta';
import { FaixaAcoes } from '@/components/ui/faixa-acoes';
import { AgendaSemanal } from '@/components/agenda/agenda-semanal';
import { ConfiguracaoExpediente } from '@/components/agenda/configuracao-expediente';
import { CalendarioFollowups } from '@/components/agenda/calendario-followups';
import { PacotesSessao } from '@/components/agenda/pacotes-sessao';
import { ResumoRecebimentos } from '@/components/cliente/recebimentos-cliente';
import { LinkAgendamentoPublicoApi, SolicitacaoAgendaPublicaApi, type TipoAtendimentoApi } from '@/lib/agendamento-publico-api';
import { PacienteResumo, ProfissionalResumo, RespostaPaginada } from '@/lib/cadastros-api';
import { INTERVALO_ATUALIZACAO_PAINEL_MS, useAtualizacaoPeriodica } from '@/lib/hooks';
import { obterSessao } from '@/lib/auth-api';
import { classificarFalhaInterface, type FalhaInterface } from '@/lib/erros-interface';
import {
  aprovarSolicitacaoPublicaAgenda,
  carregarBootstrapAgenda,
  ConexaoGoogleAgendaStatus,
  conectarGoogleAgenda,
  ConsultaAgendaApi,
  ModalidadeConsulta,
  criarConsultaAgenda,
  criarConsultasRecorrentesAgenda,
  duplicarConsultaAgenda,
  FrequenciaConsultaRecorrente,
  DesfechoConsultaAgenda,
  desconectarGoogleAgenda,
  sincronizarGoogleAgenda,
  NotificacoesConsultaAgenda,
  obterStatusGoogleAgenda,
  recusarSolicitacaoPublicaAgenda,
  registrarDesfechoConsulta,
  reprocessarIntegracoesConsulta,
  registrarPagamentoConsulta,
  listarPacotesSessao,
  PacoteSessaoApi,
  remarcarConsultaAgenda,
  rotacionarLinkPublicoAgenda,
  listarTiposAtendimentoAgenda,
  centavosDeTexto,
  formatarValorBRL,
  FormaPagamentoConsulta,
  ROTULOS_FORMA_PAGAMENTO,
  ROTULOS_STATUS_PAGAMENTO,
  StatusPagamentoConsulta
} from '@/lib/agenda-api';
import { copiarParaAreaDeTransferencia } from '@/lib/copiar';
import { montarMensagemConfirmacao } from '@/lib/mensagem-consulta';

const FORMAS_PAGAMENTO = Object.keys(ROTULOS_FORMA_PAGAMENTO).filter(
  // Pacote nao e escolha manual: vem de consulta vinculada a pacote de sessoes.
  (forma): forma is FormaPagamentoConsulta => forma !== 'pacote'
);

interface FormularioAgenda {
  pacienteId: string;
  profissionalId: string;
  inicioEm: string;
  duracaoMinutos: number;
  modalidade: ModalidadeConsulta;
  linkTeleconsulta: string;
  local: string;
  emailContato: string;
  whatsappContato: string;
  observacoes: string;
  enviarNotificacoes: boolean;
  /** Digitado como texto ("180,00"); vira centavos so no envio. */
  valor: string;
  formaPagamento: FormaPagamentoConsulta | '';
  pacoteId: string;
}

const formularioInicial: FormularioAgenda = {
  pacienteId: '',
  profissionalId: '',
  inicioEm: '',
  duracaoMinutos: 50,
  modalidade: 'presencial',
  linkTeleconsulta: '',
  local: '',
  emailContato: '',
  whatsappContato: '',
  observacoes: '',
  enviarNotificacoes: true,
  valor: '',
  formaPagamento: '',
  pacoteId: ''
};

function valorDatetimeLocal(data: Date) {
  const deslocamento = data.getTimezoneOffset() * 60 * 1000;
  return new Date(data.getTime() - deslocamento).toISOString().slice(0, 16);
}

function proximoHorarioPadrao() {
  const data = new Date();
  data.setDate(data.getDate() + 1);
  data.setHours(9, 0, 0, 0);
  return valorDatetimeLocal(data);
}

function formatarDataHora(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return 'Data inválida';

  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(data);
}

function duracaoConsultaMinutos(consulta: ConsultaAgendaApi) {
  const inicio = new Date(consulta.inicioEm).getTime();
  const fim = new Date(consulta.fimEm).getTime();
  if (Number.isNaN(inicio) || Number.isNaN(fim) || fim <= inicio) return 50;
  return Math.round((fim - inicio) / 60000);
}

function pacientePorId(pacientes: PacienteResumo[], id: string) {
  return pacientes.find((paciente) => paciente.id === id);
}

function profissionalPorId(profissionais: ProfissionalResumo[], id?: string) {
  return profissionais.find((profissional) => profissional.id === id);
}

function contatoEmail(contato?: string) {
  return contato?.includes('@') ? contato : '';
}

function contatoWhatsapp(contato?: string) {
  if (!contato || contato.includes('@')) return '';
  return contato.replace(/\D/g, '');
}

const MOTIVO_CONSULTA_PASSADA = 'consulta_passada';
const MOTIVO_ENVIO_PARADO = 'envio_parado';
const MOTIVO_CANAL_RECUSADO = 'preferencia_desativada';

function statusNotificacao(notificacoes: NotificacoesConsultaAgenda, canal: 'email' | 'whatsapp') {
  const status = notificacoes?.[canal]?.status;
  const motivo = notificacoes?.[canal]?.motivo ?? notificacoes?.[canal]?.erro;
  if (status === 'enviado') return 'Enviado';
  if (motivo === MOTIVO_CONSULTA_PASSADA) return 'Não enviado: a consulta já tinha começado';
  if (motivo === MOTIVO_CANAL_RECUSADO) return 'Não enviado: o paciente não aceita este canal';
  if (motivo === MOTIVO_ENVIO_PARADO) return 'Envio parado há mais de 10 minutos: avise o paciente ou tente de novo';
  if (status === 'ignorado') return motivo ? `Ignorado: ${motivo}` : 'Ignorado';
  if (status === 'falhou') return motivo ? `Falhou: ${motivo}` : 'Falhou';
  return 'Pendente';
}

const MOTIVO_EVENTO_GOOGLE_CANCELADO = 'evento_google_cancelado';

function statusGoogle(consulta: ConsultaAgendaApi, conectado?: boolean) {
  const google = consulta.notificacoes?.googleCalendar;
  if (google?.motivo === 'falha_google_calendar') return `Falha: ${google.erro ?? 'sincronização pendente'}`;
  // R4-709-29: o evento da consulta já está cancelado no Google; o OctaClin não o recria.
  if (google?.motivo === MOTIVO_EVENTO_GOOGLE_CANCELADO) return 'Evento excluído no Google (não é recriado)';
  if (consulta.googleEventId) return 'Sincronizado';
  if (!conectado) return 'Não conectado (opcional)';
  if (google?.motivo === 'configuracao_ausente') return 'Configurar Google';
  if (google?.motivo) return `Pendente: ${google.motivo}`;
  return 'Pendente';
}

function integracoesPrecisamAtencao(consulta: ConsultaAgendaApi, googleConectado?: boolean) {
  const notificacoes = consulta.notificacoes ?? {};
  const canais = consulta.status === 'cancelada'
    ? [notificacoes.cancelamentoEmail, notificacoes.cancelamentoWhatsapp]
    : [notificacoes.email, notificacoes.whatsapp];
  // R4-788-07: o aviso que não saiu porque a consulta já tinha começado volta a caber se ela foi remarcada para o futuro.
  const motivosRecuperaveis = ['canal_ausente', 'template_ausente', ...(new Date(consulta.inicioEm) > new Date() ? [MOTIVO_CONSULTA_PASSADA] : [])];
  const notificacaoRecuperavel = canais.some(
    // R4-788-17: o aviso que não anda precisa aparecer antes do horário da consulta.
    (item) => item?.status === 'falhou' || item?.motivo === MOTIVO_ENVIO_PARADO || (item?.status === 'ignorado' && motivosRecuperaveis.includes(item.motivo ?? ''))
  );
  const googleCancelado = notificacoes.googleCalendar?.motivo === MOTIVO_EVENTO_GOOGLE_CANCELADO;
  const googleRecuperavel = Boolean(googleConectado && !consulta.googleEventId && !googleCancelado) ||
    notificacoes.googleCalendar?.motivo === 'falha_google_calendar';
  return notificacaoRecuperavel || googleRecuperavel;
}

function statusLembrete(notificacoes: NotificacoesConsultaAgenda) {
  const lembrete = notificacoes?.lembrete24h;
  if (lembrete?.status === 'processado') return 'Lembrete 24h enviado';
  if (lembrete?.status === 'ignorado') return 'Lembrete ignorado';
  if (lembrete?.status === 'falhou') return 'Lembrete falhou';
  return 'Lembrete pendente';
}

function statusConfirmacao(notificacoes: NotificacoesConsultaAgenda) {
  const confirmacao = notificacoes?.confirmacaoPaciente;
  if (confirmacao?.status === 'confirmada') return 'Paciente confirmou';
  return 'Aguardando confirmação';
}

function rotuloStatusConsulta(status: ConsultaAgendaApi['status']) {
  const rotulos: Record<ConsultaAgendaApi['status'], string> = {
    agendada: 'Agendada',
    reagendada: 'Reagendada',
    concluida: 'Concluída',
    falta: 'Falta',
    cancelada: 'Cancelada'
  };
  return rotulos[status];
}

function origemCancelamentoConsulta(consulta: ConsultaAgendaApi): 'profissional' | 'paciente' | 'google' | undefined {
  const historico = Array.isArray((consulta.payload as { historico?: unknown })?.historico)
    ? ((consulta.payload as { historico: unknown[] }).historico as Array<Record<string, unknown>>)
    : [];
  const ultimo = historico[historico.length - 1];
  const origem = ultimo?.origem;
  return origem === 'profissional' || origem === 'paciente' || origem === 'google' ? origem : undefined;
}

function rotuloStatusConsultaCompleto(consulta: ConsultaAgendaApi) {
  if (consulta.status !== 'cancelada') return rotuloStatusConsulta(consulta.status);
  const origem = origemCancelamentoConsulta(consulta);
  if (origem === 'paciente') return 'Desmarcada pelo paciente';
  if (origem === 'profissional') return 'Cancelada pelo profissional';
  if (origem === 'google') return 'Cancelada na Google Agenda';
  return rotuloStatusConsulta(consulta.status);
}

function consultaAtiva(consulta: ConsultaAgendaApi) {
  return consulta.status === 'agendada' || consulta.status === 'reagendada';
}

/** Alinhado ao lembrete de 24h ja existente: cobre o dobro da janela dele. */
const JANELA_NAO_CONFIRMADAS_MS = 48 * 60 * 60 * 1000;

function consultaNaoConfirmada(consulta: ConsultaAgendaApi, agora: number) {
  if (!consultaAtiva(consulta)) return false;
  const inicio = new Date(consulta.inicioEm).getTime();
  if (Number.isNaN(inicio) || inicio <= agora || inicio > agora + JANELA_NAO_CONFIRMADAS_MS) return false;
  return !consulta.notificacoes?.confirmacaoPaciente;
}

function descricaoLinkPublico(linkPublico: LinkAgendamentoPublicoApi | null) {
  if (!linkPublico) return 'Nenhum link ativo. Rotacione para gerar o primeiro endereço público.';
  return linkPublico.urlPublica ?? linkPublico.mensagemUrlPublica;
}

export function PainelAgenda() {
  const parametros = useSearchParams();
  const parametrosIniciaisAplicados = useRef(false);
  const sequenciaCargaRef = useRef(0);
  const [consultas, setConsultas] = useState<ConsultaAgendaApi[]>([]);
  const [pacientes, setPacientes] = useState<RespostaPaginada<PacienteResumo> | null>(null);
  const [pacotesDisponiveis, setPacotesDisponiveis] = useState<PacoteSessaoApi[]>([]);
  const [versaoPacotes, setVersaoPacotes] = useState(0);
  const [profissionais, setProfissionais] = useState<RespostaPaginada<ProfissionalResumo> | null>(null);
  const [linkPublico, setLinkPublico] = useState<LinkAgendamentoPublicoApi | null>(null);
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoAgendaPublicaApi[]>([]);
  const [formulario, setFormulario] = useState<FormularioAgenda>({ ...formularioInicial, inicioEm: proximoHorarioPadrao() });
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [processandoConsultaId, setProcessandoConsultaId] = useState<string | null>(null);
  const [repetirConsulta, setRepetirConsulta] = useState(false);
  const [frequenciaRecorrencia, setFrequenciaRecorrencia] = useState<FrequenciaConsultaRecorrente>('semanal');
  const [criterioTerminoRecorrencia, setCriterioTerminoRecorrencia] = useState<'contagem' | 'data'>('contagem');
  const [totalOcorrenciasRecorrencia, setTotalOcorrenciasRecorrencia] = useState(4);
  const [terminaEmRecorrencia, setTerminaEmRecorrencia] = useState('');
  const [consultaParaDuplicarId, setConsultaParaDuplicarId] = useState<string | null>(null);
  const [novoInicioDuplicar, setNovoInicioDuplicar] = useState('');
  const [duplicando, setDuplicando] = useState(false);
  const botaoAgendarRef = useRef<HTMLButtonElement>(null);
  const botaoRemarcarRef = useRef<HTMLButtonElement>(null);
  const restaurarFocoAgendaRef = useRef<'agendar' | 'remarcar' | null>(null);
  const [processandoSolicitacaoId, setProcessandoSolicitacaoId] = useState<string | null>(null);
  const [motivosRecusa, setMotivosRecusa] = useState<Record<string, string>>({});
  const [pacientesPorSolicitacao, setPacientesPorSolicitacao] = useState<Record<string, string>>({});
  const [falha, setFalha] = useState<FalhaInterface | null>(null);
  const erroCampo = useErroCampo();
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [statusGoogleAgenda, setStatusGoogleAgenda] = useState<ConexaoGoogleAgendaStatus | null>(null);
  const [sincronizandoGoogle, setSincronizandoGoogle] = useState(false);
  const [mensagemCopiada, setMensagemCopiada] = useState<{ consultaId: string; copiado: boolean } | null>(null);
  const [modalCriarAberto, setModalCriarAberto] = useState(false);
  const [consultaSelecionadaId, setConsultaSelecionadaId] = useState<string | null>(null);
  const [desfechoPendente, setDesfechoPendente] = useState<{ consulta: ConsultaAgendaApi; status: DesfechoConsultaAgenda } | null>(null);
  const [reagendamentoPendente, setReagendamentoPendente] = useState<{ consultaId: string; pacienteNome?: string } | null>(null);
  const [podeDecidirReagendamento, setPodeDecidirReagendamento] = useState(false);
  const [rotacionarLinkPendente, setRotacionarLinkPendente] = useState(false);
  const [tiposAtendimento, setTiposAtendimento] = useState<TipoAtendimentoApi[]>([]);
  const [tipoAtendimentoParaRotacao, setTipoAtendimentoParaRotacao] = useState('');
  const [podeLerFinanceiro, setPodeLerFinanceiro] = useState(false);
  const [urlExportacaoAgenda, setUrlExportacaoAgenda] = useState<string | null>(null);
  const [apenasNaoConfirmadas, setApenasNaoConfirmadas] = useState(false);

  useEffect(() => {
    const noventaDias = 90 * 24 * 60 * 60 * 1000;
    const agora = Date.now();
    const parametros = new URLSearchParams({
      inicioEm: new Date(agora - noventaDias).toISOString(),
      fimEm: new Date(agora + noventaDias).toISOString()
    });
    setUrlExportacaoAgenda(`/api/agenda/consultas/exportar.csv?${parametros}`);
  }, []);
  const pacientesLista = useMemo(() => pacientes?.itens ?? [], [pacientes]);
  const profissionaisLista = useMemo(() => profissionais?.itens ?? [], [profissionais]);
  const proximasConsultas = useMemo(
    () => [...consultas].sort((a, b) => new Date(a.inicioEm).getTime() - new Date(b.inicioEm).getTime()),
    [consultas]
  );
  const consultasNaoConfirmadas = useMemo(
    () => proximasConsultas.filter((consulta) => consultaNaoConfirmada(consulta, Date.now())),
    [proximasConsultas]
  );
  const consultasExibidas = apenasNaoConfirmadas ? consultasNaoConfirmadas : proximasConsultas;
  const solicitacoesPendentes = useMemo(
    () => solicitacoes.filter((solicitacao) => solicitacao.status === 'pendente' || solicitacao.status === 'processando'),
    [solicitacoes]
  );
  const consultaSelecionada = useMemo(
    () => consultas.find((consulta) => consulta.id === consultaSelecionadaId) ?? null,
    [consultaSelecionadaId, consultas]
  );
  const consultaParaDuplicar = useMemo(
    () => consultas.find((consulta) => consulta.id === consultaParaDuplicarId) ?? null,
    [consultaParaDuplicarId, consultas]
  );

  // `silencioso` e a atualizacao automatica da Fase 210: a fila de solicitacoes
  // e a agenda do dia se atualizam sem spinner e sem apagar o que esta sendo
  // digitado. Falha de poll nao vira erro na tela.
  async function carregar(silencioso = false) {
    const sequencia = ++sequenciaCargaRef.current;
    if (!silencioso) {
      setCarregando(true);
      setFalha(null);
    }
    try {
      const bootstrap = await carregarBootstrapAgenda();
      if (sequencia !== sequenciaCargaRef.current) return;
      setConsultas(bootstrap.consultas);
      setPacientes(bootstrap.pacientes);
      setProfissionais(bootstrap.profissionais);
      setLinkPublico(bootstrap.linkPublico);
      setSolicitacoes(bootstrap.solicitacoes.itens);
      setFormulario((atual) => {
        const paciente = pacientePorId(bootstrap.pacientes.itens, atual.pacienteId) ?? bootstrap.pacientes.itens[0];
        const profissionalId = atual.profissionalId || paciente?.profissionalResponsavelId || bootstrap.profissionais.itens[0]?.id || '';
        return {
          ...atual,
          pacienteId: atual.pacienteId || paciente?.id || '',
          profissionalId,
          emailContato: atual.emailContato || contatoEmail(paciente?.contato),
          whatsappContato: atual.whatsappContato || contatoWhatsapp(paciente?.contato)
        };
      });
    } catch (erroAtual) {
      if (sequencia !== sequenciaCargaRef.current) return;
      if (silencioso) return;
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível carregar a agenda.'));
    } finally {
      if (!silencioso && sequencia === sequenciaCargaRef.current) setCarregando(false);
    }
  }

  useEffect(() => {
    void carregar();
  }, []);

  useEffect(() => {
    let ativo = true;
    void obterSessao()
      .then((sessao) => {
        if (ativo) {
          setPodeLerFinanceiro(Boolean(sessao?.permissoes?.includes('agenda.financeiro.ler')));
          setPodeDecidirReagendamento(Boolean(
            sessao?.permissoes?.includes('agenda.consultas.criar') &&
            (sessao.papel === 'SuperAdmin' || sessao.papel === 'Professional')
          ));
        }
      })
      .catch(() => {
        if (ativo) setPodeLerFinanceiro(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

  useAtualizacaoPeriodica(() => void carregar(true), INTERVALO_ATUALIZACAO_PAINEL_MS);

  useEffect(() => {
    void obterStatusGoogleAgenda()
      .then(setStatusGoogleAgenda)
      .catch(() => setStatusGoogleAgenda({ conectado: false }));
  }, []);

  useEffect(() => {
    void listarTiposAtendimentoAgenda()
      .then((itens) => setTiposAtendimento(itens.filter((tipo) => tipo.ativo)))
      .catch(() => setTiposAtendimento([]));
  }, []);

  useEffect(() => {
    function abrirPeloAtalho() {
      if (window.location.hash === '#novo-agendamento') setModalCriarAberto(true);
    }
    abrirPeloAtalho();
    window.addEventListener('hashchange', abrirPeloAtalho);
    return () => window.removeEventListener('hashchange', abrirPeloAtalho);
  }, []);

  /** Pacotes com vaga do paciente escolhido: e o que a consulta pode consumir. */
  useEffect(() => {
    const pacienteId = formulario.pacienteId;
    if (!pacienteId) {
      setPacotesDisponiveis([]);
      return;
    }
    let ativo = true;
    void listarPacotesSessao(pacienteId)
      .then((pacotes) => {
        if (!ativo) return;
        const comVaga = pacotes.filter(
          (pacote) => !pacote.canceladoEm && !pacote.vencido && pacote.sessoesDisponiveis > 0
        );
        setPacotesDisponiveis(comVaga);
        // Trocar de paciente nao pode deixar o pacote do paciente anterior selecionado.
        setFormulario((atual) =>
          atual.pacoteId && !comVaga.some((pacote) => pacote.id === atual.pacoteId)
            ? { ...atual, pacoteId: '' }
            : atual
        );
      })
      .catch(() => setPacotesDisponiveis([]));
    return () => {
      ativo = false;
    };
  }, [formulario.pacienteId, versaoPacotes]);

  useEffect(() => {
    if (parametrosIniciaisAplicados.current || !pacientesLista.length || !profissionaisLista.length) return;
    parametrosIniciaisAplicados.current = true;

    if (parametros.get('financeiro') === '1') return;
    const pacienteId = parametros.get('pacienteId');
    const profissionalId = parametros.get('profissionalId');
    const paciente = pacienteId ? pacientePorId(pacientesLista, pacienteId) : undefined;
    const profissionalValido = profissionalId && profissionalPorId(profissionaisLista, profissionalId) ? profissionalId : undefined;

    if (!paciente && !profissionalValido) return;
    setFormulario((atual) => ({
      ...atual,
      pacienteId: paciente?.id ?? atual.pacienteId,
      profissionalId: profissionalValido ?? paciente?.profissionalResponsavelId ?? atual.profissionalId,
      emailContato: paciente ? contatoEmail(paciente.contato) : atual.emailContato,
      whatsappContato: paciente ? contatoWhatsapp(paciente.contato) : atual.whatsappContato
    }));
    setSucesso('Dados do retorno preenchidos. Confirme data e hora antes de agendar.');
  }, [pacientesLista, profissionaisLista, parametros]);

  useEffect(() => {
    if (!podeLerFinanceiro || parametros.get('financeiro') !== '1') return;
    const financeiro = document.getElementById('financeiro-agenda');
    if (!financeiro) return;
    financeiro.scrollIntoView({ block: 'start' });
    financeiro.focus({ preventScroll: true });
  }, [podeLerFinanceiro, parametros]);

  function selecionarPaciente(pacienteId: string) {
    const paciente = pacientePorId(pacientesLista, pacienteId);
    setFormulario((atual) => ({
      ...atual,
      pacienteId,
      profissionalId: paciente?.profissionalResponsavelId || atual.profissionalId,
      emailContato: contatoEmail(paciente?.contato),
      whatsappContato: contatoWhatsapp(paciente?.contato)
    }));
  }

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    restaurarFocoAgendaRef.current = document.activeElement === (evento.nativeEvent as SubmitEvent).submitter ? 'agendar' : null;
    setFalha(null);
    setSucesso(null);

    if (!formulario.pacienteId) {
      erroCampo.apontar('paciente', 'Selecione um paciente antes de agendar.');
      return;
    }
    if (!formulario.inicioEm) {
      erroCampo.apontar('inicio', 'Informe data e hora da consulta.');
      return;
    }
    if (repetirConsulta && criterioTerminoRecorrencia === 'data' && !terminaEmRecorrencia) {
      erroCampo.apontar('termino', 'Informe a data final da recorrência.');
      return;
    }

    const dadosBase = {
      pacienteId: formulario.pacienteId,
      profissionalId: formulario.profissionalId || undefined,
      inicioEm: new Date(formulario.inicioEm).toISOString(),
      duracaoMinutos: formulario.duracaoMinutos,
      modalidade: formulario.modalidade,
      linkTeleconsulta:
        formulario.modalidade === 'online' ? formulario.linkTeleconsulta.trim() || undefined : undefined,
      local: formulario.modalidade === 'online' ? undefined : formulario.local || undefined,
      emailContato: formulario.emailContato || undefined,
      whatsappContato: formulario.whatsappContato || undefined,
      observacoes: formulario.observacoes || undefined,
      enviarNotificacoes: formulario.enviarNotificacoes,
      // Consulta de pacote nao leva valor proprio: o backend recusa a combinacao.
      valorCentavos: formulario.pacoteId ? undefined : centavosDeTexto(formulario.valor),
      formaPagamento: formulario.pacoteId ? undefined : formulario.formaPagamento || undefined,
      pacoteId: formulario.pacoteId || undefined
    };

    setSalvando(true);
    try {
      if (repetirConsulta) {
        const resultado = await criarConsultasRecorrentesAgenda({
          ...dadosBase,
          frequencia: frequenciaRecorrencia,
          totalOcorrencias: criterioTerminoRecorrencia === 'contagem' ? totalOcorrenciasRecorrencia : undefined,
          terminaEm: criterioTerminoRecorrencia === 'data' ? new Date(terminaEmRecorrencia).toISOString() : undefined
        });
        setConsultas((atuais) => [...resultado.criadas, ...atuais]);
        if (resultado.criadas.some((criada) => criada.pacoteId)) setVersaoPacotes((atual) => atual + 1);
        setSucesso(
          resultado.puladas.length
            ? `${resultado.criadas.length} consulta(s) da série agendada(s). ${resultado.puladas.length} ocorrência(s) pulada(s) por conflito de horário.`
            : `${resultado.criadas.length} consulta(s) da série agendada(s) e horários bloqueados na agenda interna.`
        );
      } else {
        const criada = await criarConsultaAgenda(dadosBase);
        setConsultas((atuais) => [criada, ...atuais]);
        if (criada.pacoteId) setVersaoPacotes((atual) => atual + 1);
        setSucesso('Consulta agendada e horário bloqueado na agenda interna. Integrações processadas conforme configuração.');
      }
      setFormulario((atual) => ({
        ...atual,
        inicioEm: proximoHorarioPadrao(),
        linkTeleconsulta: '',
        local: '',
        observacoes: ''
      }));
      setRepetirConsulta(false);
      setCriterioTerminoRecorrencia('contagem');
      setTotalOcorrenciasRecorrencia(4);
      setTerminaEmRecorrencia('');
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível agendar a consulta.'));
    } finally {
      setSalvando(false);
    }
  }

  async function duplicarConsulta(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!consultaParaDuplicar) return;
    if (!novoInicioDuplicar) {
      erroCampo.apontar('duplicar', 'Informe a nova data e hora da consulta.');
      return;
    }
    setFalha(null);
    setSucesso(null);
    setDuplicando(true);
    try {
      const criada = await duplicarConsultaAgenda(consultaParaDuplicar.id, new Date(novoInicioDuplicar).toISOString());
      setConsultas((atuais) => [criada, ...atuais]);
      setConsultaParaDuplicarId(null);
      setNovoInicioDuplicar('');
      setSucesso('Consulta duplicada e horário bloqueado na agenda interna.');
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível duplicar a consulta.'));
    } finally {
      setDuplicando(false);
    }
  }

  function atualizarConsulta(consulta: ConsultaAgendaApi) {
    setConsultas((atuais) => atuais.map((item) => (item.id === consulta.id ? consulta : item)));
  }

  function atualizarSolicitacao(solicitacao: SolicitacaoAgendaPublicaApi) {
    setSolicitacoes((atuais) => atuais.map((item) => (item.id === solicitacao.id ? solicitacao : item)));
  }

  async function remarcar(evento: FormEvent<HTMLFormElement>, consulta: ConsultaAgendaApi) {
    evento.preventDefault();
    restaurarFocoAgendaRef.current = document.activeElement === (evento.nativeEvent as SubmitEvent).submitter ? 'remarcar' : null;
    const dados = new FormData(evento.currentTarget);
    const inicioLocal = String(dados.get('inicioEm') ?? '');
    const duracaoMinutos = Number(dados.get('duracaoMinutos') ?? duracaoConsultaMinutos(consulta));
    const local = String(dados.get('local') ?? '').trim();
    const modalidade = String(dados.get('modalidade') ?? 'presencial') === 'online' ? 'online' : 'presencial';
    const linkTeleconsulta = String(dados.get('linkTeleconsulta') ?? '').trim();
    const jaTinhaComecado = new Date(consulta.inicioEm) <= new Date();

    if (!inicioLocal) {
      erroCampo.apontar('remarcar', 'Informe a nova data e hora da consulta.');
      return;
    }

    setFalha(null);
    setSucesso(null);
    setProcessandoConsultaId(consulta.id);
    try {
      const atualizada = await remarcarConsultaAgenda(consulta.id, {
        inicioEm: new Date(inicioLocal).toISOString(),
        duracaoMinutos,
        modalidade,
        linkTeleconsulta: modalidade === 'online' ? linkTeleconsulta || undefined : undefined,
        local: local || undefined,
        observacoes: consulta.observacoes || undefined
      });
      atualizarConsulta(atualizada);
      setSucesso(`Consulta remarcada e horário atualizado na agenda interna. Integrações processadas conforme configuração.${jaTinhaComecado ? ' O OctaClin não avisou o paciente do horário novo.' : ''}`);
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível remarcar a consulta.'));
    } finally {
      setProcessandoConsultaId(null);
    }
  }

  useEffect(() => {
    if (salvando || processandoConsultaId || !restaurarFocoAgendaRef.current) return;
    const destino = restaurarFocoAgendaRef.current;
    restaurarFocoAgendaRef.current = null;
    (destino === 'agendar' ? botaoAgendarRef.current : botaoRemarcarRef.current)?.focus();
  }, [processandoConsultaId, salvando]);

  async function registrarDesfecho(consulta: ConsultaAgendaApi, status: DesfechoConsultaAgenda) {
    const rotulo = rotuloStatusConsulta(status).toLocaleLowerCase('pt-BR');
    setFalha(null);
    setSucesso(null);
    setProcessandoConsultaId(consulta.id);
    try {
      const atualizada = await registrarDesfechoConsulta(consulta.id, status);
      atualizarConsulta(atualizada);
      const estadoReagendamento = (atualizada.payload.reagendamentoAposFalta as { estado?: string } | undefined)?.estado;
      setSucesso(
        status === 'cancelada'
          ? 'Consulta cancelada e horário liberado na agenda interna. Integrações processadas conforme configuração.'
          : status === 'falta' && estadoReagendamento === 'expirado'
            ? 'Falta registrada. O prazo para contato automático terminou; organize o reagendamento manualmente.'
          : status === 'falta' && !podeDecidirReagendamento
            ? 'Falta registrada. O contato para reagendamento aguarda decisão de um profissional no painel clínico.'
          : `Consulta registrada como ${rotulo}.`
      );
      return atualizada;
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível registrar o desfecho da consulta.'));
      return null;
    } finally {
      setProcessandoConsultaId(null);
    }
  }

  async function registrarPagamento(evento: FormEvent<HTMLFormElement>, consulta: ConsultaAgendaApi) {
    evento.preventDefault();
    const campos = new FormData(evento.currentTarget);
    const statusPagamento = String(campos.get('statusPagamento') ?? 'pendente') as StatusPagamentoConsulta;
    const valorCentavos = centavosDeTexto(String(campos.get('valor') ?? ''));
    const formaPagamento = String(campos.get('formaPagamento') ?? '') as FormaPagamentoConsulta | '';

    setFalha(null);
    setSucesso(null);
    setProcessandoConsultaId(consulta.id);
    try {
      atualizarConsulta(
        await registrarPagamentoConsulta(consulta.id, {
          statusPagamento,
          valorCentavos,
          formaPagamento: formaPagamento || undefined
        })
      );
      setSucesso(`Pagamento registrado como ${ROTULOS_STATUS_PAGAMENTO[statusPagamento].toLocaleLowerCase('pt-BR')}.`);
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível registrar o pagamento.'));
    } finally {
      setProcessandoConsultaId(null);
    }
  }

  function solicitarDesfecho(consulta: ConsultaAgendaApi, status: DesfechoConsultaAgenda) {
    setDesfechoPendente({ consulta, status });
  }

  async function copiarLinkPublico() {
    if (!linkPublico?.urlPublica) return;
    const copiado = await copiarParaAreaDeTransferencia(linkPublico.urlPublica);
    setSucesso(copiado ? 'Link público copiado.' : null);
    setFalha(copiado ? null : { tipo: 'indisponivel', mensagem: 'Não foi possível copiar. Selecione o endereço atual na tela e copie.', recuperavel: false });
  }

  async function copiarLinkTeleconsulta(link: string) {
    const copiado = await copiarParaAreaDeTransferencia(link);
    setSucesso(copiado ? 'Link da sala copiado.' : null);
    setFalha(copiado ? null : { tipo: 'indisponivel', mensagem: `Não foi possível copiar. Selecione o endereço da sala e copie: ${link}`, recuperavel: false });
  }

  async function copiarMensagemConfirmacao(consulta: ConsultaAgendaApi) {
    const copiado = await copiarParaAreaDeTransferencia(montarMensagemConfirmacao(consulta));
    setMensagemCopiada({ consultaId: consulta.id, copiado });
  }

  function rotacionarLink() {
    setRotacionarLinkPendente(true);
  }

  async function executarRotacaoLink() {
    setFalha(null);
    setSucesso(null);
    setProcessandoSolicitacaoId('rotacionar-link');
    try {
      const link = await rotacionarLinkPublicoAgenda(tipoAtendimentoParaRotacao || undefined);
      setLinkPublico(link);
      setSucesso('Link público rotacionado. Copie a nova URL antes de encerrar esta sessão.');
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível gerar um novo link público.'));
    } finally {
      setProcessandoSolicitacaoId(null);
    }
  }

  async function aprovarSolicitacao(solicitacao: SolicitacaoAgendaPublicaApi) {
    const pacienteId = pacientesPorSolicitacao[solicitacao.id];
    if (!pacienteId) {
      erroCampo.apontar(`aprovar-${solicitacao.id}`, 'Selecione um paciente antes de aprovar a solicitação.');
      return;
    }

    setFalha(null);
    setSucesso(null);
    setProcessandoSolicitacaoId(solicitacao.id);
    try {
      const atualizada = await aprovarSolicitacaoPublicaAgenda(solicitacao.id, pacienteId);
      atualizarSolicitacao(atualizada);
      setSucesso('Solicitação aprovada e convertida em consulta.');
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível aprovar a solicitação.'));
    } finally {
      setProcessandoSolicitacaoId(null);
    }
  }

  async function recusarSolicitacao(solicitacao: SolicitacaoAgendaPublicaApi) {
    setFalha(null);
    setSucesso(null);
    setProcessandoSolicitacaoId(solicitacao.id);
    try {
      const atualizada = await recusarSolicitacaoPublicaAgenda(
        solicitacao.id,
        motivosRecusa[solicitacao.id]?.trim() || undefined
      );
      atualizarSolicitacao(atualizada);
      setSucesso('Solicitação recusada.');
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível recusar a solicitação.'));
    } finally {
      setProcessandoSolicitacaoId(null);
    }
  }

  async function desconectarGoogle() {
    setFalha(null);
    try {
      await desconectarGoogleAgenda();
      setStatusGoogleAgenda({ conectado: false, podeGerenciar: true });
      setSucesso('Google Agenda desconectado. A agenda interna continua ativa.');
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível desconectar a Google Agenda.'));
    }
  }

  async function sincronizarGoogle() {
    setFalha(null);
    setSucesso(null);
    setSincronizandoGoogle(true);
    try {
      const resultado = await sincronizarGoogleAgenda();
      if (!resultado.sincronizado) throw new Error('Conecte a Google Agenda antes de sincronizar.');
      await carregar(true);
      await obterStatusGoogleAgenda().then(setStatusGoogleAgenda).catch(() => undefined);
      setSucesso('Google Agenda sincronizada com a agenda interna.');
    } catch (erroAtual) {
      await obterStatusGoogleAgenda().then(setStatusGoogleAgenda).catch(() => undefined);
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível sincronizar a Google Agenda.'));
    } finally {
      setSincronizandoGoogle(false);
    }
  }

  async function reprocessarIntegracoes(consulta: ConsultaAgendaApi) {
    setFalha(null);
    setSucesso(null);
    setProcessandoConsultaId(consulta.id);
    try {
      const atualizada = await reprocessarIntegracoesConsulta(consulta.id);
      atualizarConsulta(atualizada);
      setSucesso('Integrações processadas novamente. A agenda interna não foi alterada.');
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, 'Não foi possível processar novamente as integrações.'));
    } finally {
      setProcessandoConsultaId(null);
    }
  }

  const carregamentoInicial = carregando && pacientes === null && profissionais === null;
  const falhaInicial = falha && pacientes === null && profissionais === null ? falha : null;

  if (carregamentoInicial) return <EsqueletoPagina rotulo="Carregando agenda" />;
  if (falhaInicial?.tipo === 'permissao') return <EstadoPermissaoNegada />;
  if (falhaInicial) {
    return (
      <EstadoFalha
        titulo="Não foi possível carregar a agenda"
        descricao={falhaInicial.mensagem}
        codigoReferencia={falhaInicial.requestId}
        aoTentarNovamente={falhaInicial.recuperavel ? () => void carregar() : undefined}
        tentando={carregando}
      />
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      <AgendaSemanal
        consultas={consultas}
        profissionais={profissionaisLista}
        googleConectado={statusGoogleAgenda?.conectado}
        googlePodeGerenciar={statusGoogleAgenda?.podeGerenciar}
        onConectarGoogle={conectarGoogleAgenda}
        onDesconectarGoogle={() => void desconectarGoogle()}
        onSincronizarGoogle={() => void sincronizarGoogle()}
        sincronizandoGoogle={sincronizandoGoogle}
        onAbrirConsulta={setConsultaSelecionadaId}
        duracaoMinutos={formulario.duracaoMinutos}
        onAgendar={(inicio, profissionalId) => {
          setFormulario((atual) => ({ ...atual, inicioEm: valorDatetimeLocal(inicio), profissionalId }));
          setModalCriarAberto(true);
        }}
      />

      {falha ? (
        <AvisoRegiao>
          <Aviso variante="erro" mensagem={falha.mensagem} codigoReferencia={falha.requestId} aoFechar={() => setFalha(null)} />
        </AvisoRegiao>
      ) : null}
      {sucesso ? (
        <AvisoRegiao>
          <Aviso variante="sucesso" mensagem={sucesso} aoFechar={() => setSucesso(null)} />
        </AvisoRegiao>
      ) : null}
      {(statusGoogleAgenda?.falhasConsecutivas ?? 0) > 0 ? (
        <AvisoRegiao>
          <Aviso
            variante="erro"
            mensagem={`Google Agenda tem ${statusGoogleAgenda?.falhasConsecutivas} tentativa(s) pendente(s). Use Sincronizar agora; a agenda interna continua ativa.`}
          />
        </AvisoRegiao>
      ) : null}

      <Modal
        aberto={Boolean(consultaSelecionada)}
        aoFechar={() => setConsultaSelecionadaId(null)}
        titulo="Detalhes da consulta"
        descricao={consultaSelecionada ? `${consultaSelecionada.pacienteNome ?? consultaSelecionada.titulo} · ${formatarDataHora(consultaSelecionada.inicioEm)}` : undefined}
        className="max-w-3xl"
      >
        {consultaSelecionada ? (
          <div className="grid gap-4">
            <div className="grid gap-2 rounded-md border border-linha bg-superficie p-3 text-sm text-texto-suave sm:grid-cols-2">
              <p>Modalidade: {consultaSelecionada.modalidade === 'online' ? 'Online (teleconsulta)' : 'Presencial'}</p>
              {consultaSelecionada.modalidade === 'online' ? (
                <p>Sala: {consultaSelecionada.linkTeleconsulta ? 'link cadastrado' : 'link não cadastrado'}</p>
              ) : (
                <p>Local: {consultaSelecionada.local || 'Não informado'}</p>
              )}
              <p>Google Agenda: {statusGoogle(consultaSelecionada, statusGoogleAgenda?.conectado)}</p>
              <p>E-mail: {statusNotificacao(consultaSelecionada.notificacoes, 'email')}</p>
              <p>WhatsApp: {statusNotificacao(consultaSelecionada.notificacoes, 'whatsapp')}</p>
              {consultaSelecionada.status === 'cancelada' ? (
                <>
                  <p>
                    Cancelamento por e-mail:{' '}
                    {statusNotificacao({ email: consultaSelecionada.notificacoes.cancelamentoEmail }, 'email')}
                  </p>
                  <p>
                    Cancelamento por WhatsApp:{' '}
                    {statusNotificacao({ whatsapp: consultaSelecionada.notificacoes.cancelamentoWhatsapp }, 'whatsapp')}
                  </p>
                </>
              ) : null}
            </div>
            <CalendarioFollowups consultaId={consultaSelecionada.id} inicioEm={consultaSelecionada.inicioEm} timezone={consultaSelecionada.timezone} />
            {consultaAtiva(consultaSelecionada) && new Date(consultaSelecionada.inicioEm) > new Date() ? (
              <div className="grid gap-2 rounded-md border border-linha bg-superficie p-3">
                <p className="text-sm font-semibold text-tinta">Mensagem de confirmação</p>
                <p className="select-all whitespace-pre-wrap break-words text-sm text-texto-suave">{montarMensagemConfirmacao(consultaSelecionada)}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p role="status" className="text-sm text-tinta">
                    {mensagemCopiada?.consultaId !== consultaSelecionada.id
                      ? ''
                      : mensagemCopiada.copiado
                        ? 'Mensagem copiada. Cole na conversa com o paciente.'
                        : 'Não foi possível copiar. Selecione o texto acima e copie.'}
                  </p>
                  <Botao type="button" onClick={() => void copiarMensagemConfirmacao(consultaSelecionada)}>
                    <MessageCircle size={16} />
                    Copiar mensagem
                  </Botao>
                </div>
              </div>
            ) : null}
            <div className="flex justify-end">
              <Botao
                type="button"
                onClick={() => {
                  setConsultaParaDuplicarId(consultaSelecionada.id);
                  setNovoInicioDuplicar('');
                }}
              >
                <Copy size={16} />
                Duplicar
              </Botao>
            </div>
            {integracoesPrecisamAtencao(consultaSelecionada, statusGoogleAgenda?.conectado) ? (
              <div className="flex justify-end border-t border-linha pt-4">
                <Botao
                  type="button"
                  disabled={processandoConsultaId === consultaSelecionada.id}
                  onClick={() => void reprocessarIntegracoes(consultaSelecionada)}
                >
                  <RefreshCcw size={16} />
                  Tentar integrações novamente
                </Botao>
              </div>
            ) : null}
            {consultaSelecionada.modalidade === 'online' && consultaSelecionada.linkTeleconsulta ? (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-linha bg-superficie p-3">
                <a
                  className="min-w-0 flex-1 truncate text-sm font-medium text-primaria hover:underline"
                  href={consultaSelecionada.linkTeleconsulta}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  {consultaSelecionada.linkTeleconsulta}
                </a>
                <Botao
                  type="button"
                  onClick={() => void copiarLinkTeleconsulta(consultaSelecionada.linkTeleconsulta as string)}
                >
                  <Video size={16} />
                  Copiar link
                </Botao>
              </div>
            ) : null}
            {consultaSelecionada.status !== 'cancelada' ? (
              <form
                onSubmit={(evento) => void registrarPagamento(evento, consultaSelecionada)}
                className="grid gap-3 border-t border-linha pt-4"
              >
                <p className="text-sm font-semibold">
                  Financeiro:{' '}
                  <span className="font-normal text-texto-suave">
                    {formatarValorBRL(consultaSelecionada.valorCentavos)} -{' '}
                    {ROTULOS_STATUS_PAGAMENTO[consultaSelecionada.statusPagamento]}
                    {consultaSelecionada.formaPagamento
                      ? ` (${ROTULOS_FORMA_PAGAMENTO[consultaSelecionada.formaPagamento]})`
                      : ''}
                  </span>
                </p>
                {consultaSelecionada.pacoteId ? (
                  <p className="text-xs text-texto-suave">
                    Consulta de pacote de sessões. O valor foi cobrado no pacote, não nesta sessão.
                  </p>
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className="grid gap-1">
                        <Rotulo>Valor</Rotulo>
                        <Campo
                          aria-label="Valor da consulta"
                          name="valor"
                          inputMode="decimal"
                          defaultValue={
                            consultaSelecionada.valorCentavos
                              ? (consultaSelecionada.valorCentavos / 100).toFixed(2).replace('.', ',')
                              : ''
                          }
                          placeholder="180,00"
                        />
                      </label>
                      <label className="grid gap-1">
                        <Rotulo>Forma</Rotulo>
                        <Selecao aria-label="Forma de pagamento" name="formaPagamento" defaultValue={consultaSelecionada.formaPagamento ?? ''}>
                          <option value="">Selecione</option>
                          {FORMAS_PAGAMENTO.map((forma) => (
                            <option key={forma} value={forma}>
                              {ROTULOS_FORMA_PAGAMENTO[forma]}
                            </option>
                          ))}
                        </Selecao>
                      </label>
                      <label className="grid gap-1">
                        <Rotulo>Situação</Rotulo>
                        <Selecao aria-label="Situação do pagamento" name="statusPagamento" defaultValue={consultaSelecionada.statusPagamento}>
                          <option value="pendente">Pendente</option>
                          <option value="pago">Pago</option>
                          <option value="isento">Isento</option>
                        </Selecao>
                      </label>
                    </div>
                    <div className="flex justify-end">
                      <Botao type="submit" disabled={processandoConsultaId === consultaSelecionada.id}>
                        <BadgeDollarSign size={16} />
                        Registrar pagamento
                      </Botao>
                    </div>
                  </>
                )}
              </form>
            ) : null}

            {consultaAtiva(consultaSelecionada) ? (
              <form onSubmit={(evento) => remarcar(evento, consultaSelecionada)} onChange={erroCampo.limpar} className="grid gap-3 border-t border-linha pt-4">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px_minmax(140px,1fr)]">
                  <div className="grid content-start gap-1"><label className="grid gap-1"><Rotulo>Nova data e hora</Rotulo><Campo {...erroCampo.props('remarcar')} aria-label="Nova data e hora" name="inicioEm" type="datetime-local" defaultValue={valorDatetimeLocal(new Date(consultaSelecionada.inicioEm))} /></label><ErroCampo de={erroCampo} campo="remarcar" /></div>
                  <label className="grid gap-1"><Rotulo>Nova duração</Rotulo><Campo aria-label="Nova duração" name="duracaoMinutos" type="number" min={15} max={480} step={5} defaultValue={duracaoConsultaMinutos(consultaSelecionada)} /></label>
                  <label className="grid gap-1"><Rotulo>Novo local</Rotulo><Campo aria-label="Novo local" name="local" defaultValue={consultaSelecionada.local ?? ''} /></label>
                </div>
                <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
                  <label className="grid gap-1">
                    <Rotulo>Modalidade</Rotulo>
                    <Selecao aria-label="Modalidade" name="modalidade" defaultValue={consultaSelecionada.modalidade}>
                      <option value="presencial">Presencial</option>
                      <option value="online">Online (teleconsulta)</option>
                    </Selecao>
                  </label>
                  <label className="grid gap-1">
                    <Rotulo>Link da sala</Rotulo>
                    <Campo
                      aria-label="Link da sala"
                      name="linkTeleconsulta"
                      type="url"
                      defaultValue={consultaSelecionada.linkTeleconsulta ?? ''}
                      placeholder="https://meet.google.com/abc-defg-hij"
                    />
                  </label>
                </div>
                {new Date(consultaSelecionada.inicioEm) <= new Date() ? (
                  <p id="aviso-remarcar-passada" className="rounded-md border border-alerta-borda bg-alerta-suave px-3 py-2 text-sm text-alerta-forte">
                    Esta consulta já começou. Se remarcar, o OctaClin não avisa o paciente do horário novo: avise-o você.
                  </p>
                ) : null}
                <div className="flex flex-wrap justify-between gap-2">
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Registrar desfecho da consulta">
                    <Botao type="button" disabled={processandoConsultaId === consultaSelecionada.id} onClick={() => solicitarDesfecho(consultaSelecionada, 'concluida')}><CheckCircle2 size={16} />Concluída</Botao>
                    <Botao type="button" disabled={processandoConsultaId === consultaSelecionada.id} onClick={() => solicitarDesfecho(consultaSelecionada, 'falta')}><UserX size={16} />Falta</Botao>
                    <Botao type="button" variante="perigo" disabled={processandoConsultaId === consultaSelecionada.id} onClick={() => solicitarDesfecho(consultaSelecionada, 'cancelada')}><XCircle size={16} />Cancelar</Botao>
                  </div>
                  <Botao ref={botaoRemarcarRef} type="submit" variante="primario" aria-describedby={new Date(consultaSelecionada.inicioEm) <= new Date() ? 'aviso-remarcar-passada' : undefined} disabled={processandoConsultaId === consultaSelecionada.id}><RefreshCcw size={16} />Remarcar</Botao>
                </div>
              </form>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        aberto={Boolean(consultaParaDuplicar)}
        aoFechar={() => setConsultaParaDuplicarId(null)}
        titulo="Duplicar consulta"
        descricao={
          consultaParaDuplicar
            ? `Cria uma nova consulta com os mesmos dados de ${consultaParaDuplicar.pacienteNome ?? consultaParaDuplicar.titulo}, numa nova data.`
            : undefined
        }
      >
        {consultaParaDuplicar ? (
          <form onSubmit={duplicarConsulta} onChange={erroCampo.limpar} className="grid gap-3">
            <label className="grid gap-1">
              <Rotulo>Nova data e hora</Rotulo>
              <Campo
                aria-label="Nova data e hora para duplicar"
                type="datetime-local"
                value={novoInicioDuplicar}
                onChange={(evento) => setNovoInicioDuplicar(evento.target.value)}
                {...erroCampo.props('duplicar')}
              />
            </label>
            <ErroCampo de={erroCampo} campo="duplicar" />
            <div className="flex justify-end gap-2">
              <Botao type="button" onClick={() => setConsultaParaDuplicarId(null)} disabled={duplicando}>
                Cancelar
              </Botao>
              <Botao type="submit" variante="primario" disabled={duplicando}>
                <Copy size={16} />
                Duplicar
              </Botao>
            </div>
          </form>
        ) : null}
      </Modal>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(320px,0.78fr)_minmax(0,1.6fr)]">
        <div className="grid min-w-0 gap-4">
        <PacotesSessao
          pacientes={pacientesLista}
          pacienteIdSugerido={formulario.pacienteId}
          aoMudar={() => setVersaoPacotes((atual) => atual + 1)}
        />
        <Cartao className="min-w-0">
          <CartaoCabecalho className="items-start">
            <div>
              <h2 className="text-base font-semibold">Link público de agendamento</h2>
              <p className="mt-1 text-sm text-texto-suave">
                Compartilhe um único endereço público para receber solicitações antes da aprovação manual.
              </p>
            </div>
            <Link2 size={20} className="text-primaria" />
          </CartaoCabecalho>
          <CartaoConteudo className="grid gap-4">
            <div className="grid gap-2 rounded-lg border border-linha bg-superficie px-4 py-3">
              <span className="text-xs font-semibold uppercase text-texto-suave">Endereço atual</span>
              <span className="break-all text-sm font-medium text-tinta">{descricaoLinkPublico(linkPublico)}</span>
            </div>

            {linkPublico ? (
              <div className="grid gap-1 text-sm text-texto-suave">
                <p>{linkPublico.duracaoMinutos} minutos por solicitação pública.</p>
                <p>Atualizado em {formatarDataHora(linkPublico.atualizadoEm)}.</p>
                {linkPublico.requerRotacaoConfirmada ? (
                  <p>A URL atual só volta a ficar copiável após nova rotação confirmada.</p>
                ) : null}
              </div>
            ) : null}

            {tiposAtendimento.length ? (
              <div className="grid max-w-xs gap-1">
                <Rotulo htmlFor="tipo-atendimento-rotacao">Duração ao rotacionar (opcional)</Rotulo>
                <Selecao
                  id="tipo-atendimento-rotacao"
                  value={tipoAtendimentoParaRotacao}
                  onChange={(evento) => setTipoAtendimentoParaRotacao(evento.target.value)}
                >
                  <option value="">Manter duração atual</option>
                  {tiposAtendimento.map((tipo) => (
                    <option key={tipo.id} value={tipo.id}>
                      {tipo.nome} · {tipo.duracaoMinutos} min
                    </option>
                  ))}
                </Selecao>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Botao
                type="button"
                variante="primario"
                onClick={() => void rotacionarLink()}
                disabled={processandoSolicitacaoId === 'rotacionar-link'}
              >
                <RefreshCcw size={16} />
                Rotacionar link
              </Botao>
              <Botao type="button" onClick={() => void copiarLinkPublico()} disabled={!linkPublico?.urlPublicaDisponivel}>
                <Clipboard size={16} />
                Copiar link
              </Botao>
            </div>
          </CartaoConteudo>
        </Cartao>

        <ConfiguracaoExpediente profissionais={profissionaisLista} />
        <CalendarioFollowups />

        <Modal
          aberto={modalCriarAberto}
          aoFechar={() => setModalCriarAberto(false)}
          titulo="Nova consulta"
          descricao="Cria a consulta e bloqueia o horário na agenda interna. Google e avisos são opcionais."
        >
          <form onSubmit={salvar} onChange={erroCampo.limpar}>
              <div className="grid gap-3">
                <label className="grid gap-1">
                  <Rotulo>Paciente</Rotulo>
                  <Selecao {...erroCampo.props('paciente')} value={formulario.pacienteId} onChange={(evento) => selecionarPaciente(evento.target.value)}>
                    {pacientesLista.map((paciente) => (
                      <option key={paciente.id} value={paciente.id}>
                        {paciente.nome}
                      </option>
                    ))}
                  </Selecao>
                </label>
                <ErroCampo de={erroCampo} campo="paciente" />

                <label className="grid gap-1">
                  <Rotulo>Profissional</Rotulo>
                  <Selecao
                    value={formulario.profissionalId}
                    onChange={(evento) => setFormulario((atual) => ({ ...atual, profissionalId: evento.target.value }))}
                  >
                    {profissionaisLista.map((profissional) => (
                      <option key={profissional.id} value={profissional.id}>
                        {profissional.nome}
                      </option>
                    ))}
                  </Selecao>
                </label>

                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
                  <div className="grid content-start gap-1">
                  <label className="grid gap-1">
                    <Rotulo>Data e hora</Rotulo>
                    <Campo
                      {...erroCampo.props('inicio')}
                      type="datetime-local"
                      value={formulario.inicioEm}
                      onChange={(evento) => setFormulario((atual) => ({ ...atual, inicioEm: evento.target.value }))}
                    />
                  </label>
                  <ErroCampo de={erroCampo} campo="inicio" />
                  </div>
                  <label className="grid gap-1">
                    <Rotulo>Duração</Rotulo>
                    <Campo
                      type="number"
                      min={15}
                      max={480}
                      step={5}
                      value={formulario.duracaoMinutos}
                      onChange={(evento) =>
                        setFormulario((atual) => ({ ...atual, duracaoMinutos: Number(evento.target.value) || 50 }))
                      }
                    />
                  </label>
                </div>

                <div className="grid gap-3 rounded-md border border-linha bg-superficie px-3 py-2">
                  <label className="flex items-center gap-2 text-sm text-texto-suave">
                    <input
                      type="checkbox"
                      checked={repetirConsulta}
                      onChange={(evento) => setRepetirConsulta(evento.target.checked)}
                      className="h-4 w-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria"
                    />
                    Repetir esta consulta
                  </label>
                  {repetirConsulta ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="grid gap-1">
                        <Rotulo>Frequência</Rotulo>
                        <Selecao
                          value={frequenciaRecorrencia}
                          onChange={(evento) => setFrequenciaRecorrencia(evento.target.value as FrequenciaConsultaRecorrente)}
                        >
                          <option value="semanal">Semanal</option>
                          <option value="diaria">Diária</option>
                        </Selecao>
                      </label>
                      <label className="grid gap-1">
                        <Rotulo>Repetir até</Rotulo>
                        <Selecao
                          value={criterioTerminoRecorrencia}
                          onChange={(evento) => setCriterioTerminoRecorrencia(evento.target.value as 'contagem' | 'data')}
                        >
                          <option value="contagem">Número de ocorrências</option>
                          <option value="data">Uma data final</option>
                        </Selecao>
                      </label>
                      {criterioTerminoRecorrencia === 'contagem' ? (
                        <label className="grid gap-1">
                          <Rotulo>Número de ocorrências</Rotulo>
                          <Campo
                            type="number"
                            min={2}
                            max={52}
                            value={totalOcorrenciasRecorrencia}
                            onChange={(evento) => setTotalOcorrenciasRecorrencia(Number(evento.target.value) || 2)}
                          />
                        </label>
                      ) : (
                        <div className="grid content-start gap-1">
                        <label className="grid gap-1">
                          <Rotulo>Até uma data</Rotulo>
                          <Campo
                            {...erroCampo.props('termino')}
                            type="date"
                            value={terminaEmRecorrencia}
                            onChange={(evento) => setTerminaEmRecorrencia(evento.target.value)}
                          />
                        </label>
                        <ErroCampo de={erroCampo} campo="termino" />
                        </div>
                      )}
                    </div>
                  ) : null}
                  <p className="text-xs text-texto-suave">
                    Cada ocorrência é criada de forma independente. Horários com conflito são pulados e reportados após
                    o agendamento; no máximo 52 ocorrências por série.
                  </p>
                </div>

                <label className="grid gap-1">
                  <Rotulo>Modalidade</Rotulo>
                  <Selecao
                    value={formulario.modalidade}
                    onChange={(evento) =>
                      setFormulario((atual) => ({ ...atual, modalidade: evento.target.value as ModalidadeConsulta }))
                    }
                  >
                    <option value="presencial">Presencial</option>
                    <option value="online">Online (teleconsulta)</option>
                  </Selecao>
                </label>

                {formulario.modalidade === 'online' ? (
                  <div className="grid gap-1">
                    <label className="grid gap-1">
                      <Rotulo>Link da sala</Rotulo>
                      <Campo
                        type="url"
                        aria-describedby="ajuda-link-teleconsulta"
                        value={formulario.linkTeleconsulta}
                        onChange={(evento) =>
                          setFormulario((atual) => ({ ...atual, linkTeleconsulta: evento.target.value }))
                        }
                        placeholder="https://meet.google.com/abc-defg-hij"
                      />
                    </label>
                    <p id="ajuda-link-teleconsulta" className="text-xs text-texto-suave">
                      Cole o link do Meet, Zoom ou Whereby. O link fica visível para quem será atendido a partir de 1
                      hora antes e até 30 minutos depois do fim.
                    </p>
                  </div>
                ) : (
                  <label className="grid gap-1">
                    <Rotulo>Local</Rotulo>
                    <Campo
                      value={formulario.local}
                      onChange={(evento) => setFormulario((atual) => ({ ...atual, local: evento.target.value }))}
                      placeholder="Consultorio ou endereço"
                    />
                  </label>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    <Rotulo>Email</Rotulo>
                    <Campo
                      type="email"
                      value={formulario.emailContato}
                      onChange={(evento) => setFormulario((atual) => ({ ...atual, emailContato: evento.target.value }))}
                      placeholder="paciente@email.com"
                    />
                  </label>
                  <label className="grid gap-1">
                    <Rotulo>WhatsApp</Rotulo>
                    <Campo
                      value={formulario.whatsappContato}
                      onChange={(evento) => setFormulario((atual) => ({ ...atual, whatsappContato: evento.target.value }))}
                      placeholder="5511999999999"
                    />
                  </label>
                </div>

                {pacotesDisponiveis.length ? (
                  <label className="grid gap-1">
                    <Rotulo>Pacote de sessões</Rotulo>
                    <Selecao
                      value={formulario.pacoteId}
                      onChange={(evento) => setFormulario((atual) => ({ ...atual, pacoteId: evento.target.value }))}
                    >
                      <option value="">Consulta avulsa</option>
                      {pacotesDisponiveis.map((pacote) => (
                        <option key={pacote.id} value={pacote.id}>
                          {pacote.titulo} - {pacote.sessoesDisponiveis} de {pacote.sessoesContratadas} disponíveis
                        </option>
                      ))}
                    </Selecao>
                  </label>
                ) : null}

                <div className={`grid gap-3 sm:grid-cols-2 ${formulario.pacoteId ? 'hidden' : ''}`}>
                  <label className="grid gap-1">
                    <Rotulo>Valor da consulta</Rotulo>
                    <Campo
                      inputMode="decimal"
                      value={formulario.valor}
                      onChange={(evento) => setFormulario((atual) => ({ ...atual, valor: evento.target.value }))}
                      placeholder="180,00"
                    />
                  </label>
                  <label className="grid gap-1">
                    <Rotulo>Forma de pagamento</Rotulo>
                    <Selecao
                      value={formulario.formaPagamento}
                      onChange={(evento) =>
                        setFormulario((atual) => ({
                          ...atual,
                          formaPagamento: evento.target.value as FormaPagamentoConsulta | ''
                        }))
                      }
                    >
                      <option value="">Definir depois</option>
                      {FORMAS_PAGAMENTO.map((forma) => (
                        <option key={forma} value={forma}>
                          {ROTULOS_FORMA_PAGAMENTO[forma]}
                        </option>
                      ))}
                    </Selecao>
                  </label>
                </div>

                <label className="grid gap-1">
                  <Rotulo>Observações</Rotulo>
                  <AreaTexto
                    value={formulario.observacoes}
                    onChange={(evento) => setFormulario((atual) => ({ ...atual, observacoes: evento.target.value }))}
                    placeholder="Informações internas para o evento."
                  />
                </label>

                <label className="flex min-h-10 items-center gap-2 rounded-md border border-linha bg-superficie px-3 py-2 text-sm text-texto-suave">
                  <input
                    type="checkbox"
                    checked={formulario.enviarNotificacoes}
                    onChange={(evento) => setFormulario((atual) => ({ ...atual, enviarNotificacoes: evento.target.checked }))}
                    className="h-4 w-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria"
                  />
                  Enviar e-mail e mensagem ao salvar
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Botao type="button" onClick={() => void carregar()} disabled={carregando || salvando}>
                    <RefreshCcw size={16} />
                    Atualizar
                  </Botao>
                  <Botao ref={botaoAgendarRef} type="submit" variante="primario" disabled={salvando || !pacientesLista.length}>
                    <Save size={16} />
                    {repetirConsulta ? 'Agendar série' : 'Agendar'}
                  </Botao>
                </div>
              </div>
          </form>
        </Modal>
      </div>

      <div className="grid min-w-0 gap-4">
        <Cartao className="min-w-0">
          <CartaoCabecalho className="flex-col items-start sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-semibold">Solicitações pendentes</h2>
              <p className="mt-1 text-sm text-texto-suave">{solicitacoesPendentes.length} aguardando decisão manual</p>
            </div>
            <BarraCarregamento visivel={carregando} rotulo="Atualizando solicitações" />
          </CartaoCabecalho>
          <CartaoConteudo>
            {solicitacoesPendentes.length ? (
              <div className="grid gap-3">
                {solicitacoesPendentes.map((solicitacao) => (
                  <article key={solicitacao.id} className="rounded-lg border border-linha bg-superficie p-3">
                    <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-tinta">{solicitacao.nome}</h3>
                          <span className="rounded-md border border-primaria-suave bg-white px-2 py-1 text-xs font-medium text-primaria-forte">
                            {solicitacao.status}
                          </span>
                        </div>

                        <div className="mt-2 grid gap-1 text-sm text-texto-suave">
                          <p className="flex min-w-0 items-center gap-2">
                            <Clock size={15} className="shrink-0" />
                            <span>{formatarDataHora(solicitacao.inicioEm)}</span>
                          </p>
                          {solicitacao.email ? (
                            <p className="flex min-w-0 items-center gap-2">
                              <Mail size={15} className="shrink-0" />
                              <span className="truncate">{solicitacao.email}</span>
                            </p>
                          ) : null}
                          {solicitacao.whatsapp ? (
                            <p className="flex min-w-0 items-center gap-2">
                              <MessageCircle size={15} className="shrink-0" />
                              <span>{solicitacao.whatsapp}</span>
                            </p>
                          ) : null}
                          <p>Expira em {formatarDataHora(solicitacao.expiraEm)}</p>
                        </div>

                        {solicitacao.observacao ? <p className="mt-3 text-sm text-texto-suave">{solicitacao.observacao}</p> : null}
                      </div>

                      <div className="grid gap-3 xl:w-[320px]">
                        <label className="grid gap-1">
                          <Rotulo>Paciente para aprovar</Rotulo>
                          <Selecao
                            {...erroCampo.props(`aprovar-${solicitacao.id}`)}
                            aria-label="Paciente para aprovar"
                            value={pacientesPorSolicitacao[solicitacao.id] ?? ''}
                            onChange={(evento) => {
                              erroCampo.limpar();
                              setPacientesPorSolicitacao((atual) => ({
                                ...atual,
                                [solicitacao.id]: evento.target.value
                              }));
                            }}
                          >
                            <option value="">Selecione um paciente</option>
                            {pacientesLista.map((paciente) => (
                              <option key={paciente.id} value={paciente.id}>
                                {paciente.nome}
                              </option>
                            ))}
                          </Selecao>
                        </label>
                        <ErroCampo de={erroCampo} campo={`aprovar-${solicitacao.id}`} />

                        <label className="grid gap-1">
                          <Rotulo>Motivo da recusa</Rotulo>
                          <Campo
                            value={motivosRecusa[solicitacao.id] ?? ''}
                            onChange={(evento) =>
                              setMotivosRecusa((atual) => ({
                                ...atual,
                                [solicitacao.id]: evento.target.value
                              }))
                            }
                            placeholder="Opcional"
                          />
                        </label>

                        <div className="flex flex-wrap justify-end gap-2">
                          <Botao
                            type="button"
                            variante="primario"
                            disabled={!pacientesLista.length || !pacientesPorSolicitacao[solicitacao.id] || processandoSolicitacaoId === solicitacao.id}
                            onClick={() => void aprovarSolicitacao(solicitacao)}
                          >
                            <CheckCircle2 size={15} />
                            Aprovar solicitação
                          </Botao>
                          <Botao
                            type="button"
                            disabled={processandoSolicitacaoId === solicitacao.id}
                            onClick={() => void recusarSolicitacao(solicitacao)}
                          >
                            <XCircle size={15} />
                            Recusar solicitação
                          </Botao>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EstadoVazio
                titulo="Nenhuma solicitação pendente"
                descricao="Quando alguém usar o link público, a solicitação aparecerá aqui para aprovação manual."
              />
            )}
          </CartaoConteudo>
        </Cartao>

        <Cartao className="min-w-0">
          <CartaoCabecalho className="flex-col items-start sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-semibold">Consultas agendadas</h2>
              <p className="mt-1 text-sm text-texto-suave">{consultasExibidas.length} consultas no período carregado</p>
            </div>
            <FaixaAcoes rotulo="Ações das consultas agendadas">
              <BarraCarregamento visivel={carregando} rotulo="Carregando agenda" />
              <Botao
                type="button"
                variante={apenasNaoConfirmadas ? 'primario' : 'secundario'}
                aria-pressed={apenasNaoConfirmadas}
                onClick={() => setApenasNaoConfirmadas((atual) => !atual)}
              >
                Não confirmadas ({consultasNaoConfirmadas.length})
              </Botao>
              <a
                href={urlExportacaoAgenda ?? '#'}
                aria-disabled={!urlExportacaoAgenda}
                onClick={(evento) => {
                  if (!urlExportacaoAgenda) evento.preventDefault();
                }}
                className={classesBotao({ className: 'aria-disabled:pointer-events-none aria-disabled:opacity-60' })}
              >
                <Download size={16} />
                Exportar CSV (90 dias)
              </a>
              <Botao type="button" variante="primario" onClick={() => setModalCriarAberto(true)}>
                <CalendarCheck size={16} />
                Nova consulta
              </Botao>
            </FaixaAcoes>
          </CartaoCabecalho>
          <CartaoConteudo>
            {consultasExibidas.length ? (
              <div className="grid gap-3">
                {consultasExibidas.map((consulta) => {
                  const paciente = pacientePorId(pacientesLista, consulta.pacienteId);
                  const profissional = profissionalPorId(profissionaisLista, consulta.profissionalId);
                  return (
                    <article
                      id={`consulta-${consulta.id}`}
                      key={consulta.id}
                      className="min-w-0 scroll-mt-4 rounded-lg border border-linha bg-superficie p-3"
                    >
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-semibold text-tinta">
                              {consulta.pacienteNome ?? paciente?.nome ?? consulta.titulo}
                            </h3>
                            <span className="rounded-md border border-primaria-suave bg-superficie-hover px-2 py-1 text-xs font-medium text-primaria-forte">
                              {rotuloStatusConsultaCompleto(consulta)}
                            </span>
                          </div>
                          <div className="mt-2 grid gap-1 text-sm text-texto-suave sm:grid-cols-2">
                            <p className="flex min-w-0 items-center gap-2">
                              <Clock size={15} className="shrink-0" />
                              <span>{formatarDataHora(consulta.inicioEm)}</span>
                            </p>
                            <p className="flex min-w-0 items-center gap-2">
                              <Video size={15} className="shrink-0" />
                              <span className="truncate">
                                {consulta.modalidade === 'online'
                                  ? consulta.linkTeleconsulta
                                    ? 'Online - sala cadastrada'
                                    : 'Online - sala não cadastrada'
                                  : consulta.local || 'Local não informado'}
                              </span>
                            </p>
                            <p className="truncate">Profissional: {consulta.profissionalNome ?? profissional?.nome ?? 'Não informado'}</p>
                            <p className="truncate">
                              Google Calendar: {statusGoogle(consulta, statusGoogleAgenda?.conectado)}
                            </p>
                          </div>
                        </div>

                        <div className="grid shrink-0 gap-2 text-xs text-texto-suave sm:grid-cols-2 lg:w-[360px]">
                          <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-linha bg-white px-2 py-2">
                            <Mail size={14} />
                            {statusNotificacao(consulta.notificacoes, 'email')}
                          </span>
                          <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-linha bg-white px-2 py-2">
                            <MessageCircle size={14} />
                            {statusNotificacao(consulta.notificacoes, 'whatsapp')}
                          </span>
                          <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-linha bg-white px-2 py-2">
                            <Clock size={14} />
                            {statusLembrete(consulta.notificacoes)}
                          </span>
                          <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-linha bg-white px-2 py-2">
                            <CheckCircle2 size={14} />
                            {statusConfirmacao(consulta.notificacoes)}
                          </span>
                        </div>
                      </div>

                      {consulta.modalidade === 'online' && consulta.linkTeleconsulta ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <a
                            href={consulta.linkTeleconsulta}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="min-w-0 flex-1 truncate text-sm font-medium text-primaria hover:underline"
                          >
                            {consulta.linkTeleconsulta}
                          </a>
                          <Botao
                            type="button"
                            onClick={() => void copiarLinkTeleconsulta(consulta.linkTeleconsulta as string)}
                          >
                            <Video size={15} />
                            Copiar link
                          </Botao>
                        </div>
                      ) : null}

                      {consulta.observacoes ? <p className="mt-3 text-sm text-texto-suave">{consulta.observacoes}</p> : null}
                      {consulta.googleEventHtmlLink ? (
                        <a
                          href={consulta.googleEventHtmlLink}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-flex text-sm font-medium text-primaria hover:underline"
                        >
                          Abrir no Google Calendar
                        </a>
                      ) : null}

                      {consultaAtiva(consulta) || integracoesPrecisamAtencao(consulta, statusGoogleAgenda?.conectado) ? (
                        <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-linha pt-3">
                          {integracoesPrecisamAtencao(consulta, statusGoogleAgenda?.conectado) ? (
                            <Botao
                              type="button"
                              disabled={processandoConsultaId === consulta.id}
                              onClick={() => void reprocessarIntegracoes(consulta)}
                            >
                              <RefreshCcw size={15} />
                              Tentar integrações novamente
                            </Botao>
                          ) : null}
                          {consultaAtiva(consulta) ? (
                            <Botao type="button" onClick={() => setConsultaSelecionadaId(consulta.id)}>
                              <RefreshCcw size={15} />
                              Gerenciar consulta
                            </Botao>
                          ) : null}
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : apenasNaoConfirmadas ? (
              <EstadoVazio titulo="Nenhuma consulta não confirmada" descricao="Todas as consultas das próximas 48 horas já foram confirmadas pelo paciente." />
            ) : (
              <EstadoVazio titulo="Nenhuma consulta agendada" descricao="Use o formulário ao lado para criar o primeiro agendamento." />
            )}
          </CartaoConteudo>
        </Cartao>
        </div>
      </div>
      {podeLerFinanceiro ? (
        <section id="financeiro-agenda" tabIndex={-1} aria-label="Financeiro da agenda" className="scroll-mt-4 focus:outline-none">
          <ResumoRecebimentos contexto="profissional" pacienteId={parametros.get('financeiro') === '1' ? parametros.get('pacienteId') ?? undefined : undefined} />
        </section>
      ) : null}
      <ModalConfirmacao
        aberto={Boolean(desfechoPendente)}
        titulo={desfechoPendente?.status === 'cancelada' ? 'Cancelar consulta' : desfechoPendente ? `Registrar ${rotuloStatusConsulta(desfechoPendente.status).toLocaleLowerCase('pt-BR')}` : 'Confirmar desfecho'}
        mensagem={desfechoPendente?.status === 'cancelada' ? 'Cancelar a consulta libera o horário na agenda interna e processa as integrações configuradas.' : 'Este desfecho não poderá ser alterado.'}
        rotuloConfirmar={desfechoPendente?.status === 'cancelada' ? 'Cancelar consulta' : `Registrar ${desfechoPendente ? rotuloStatusConsulta(desfechoPendente.status).toLocaleLowerCase('pt-BR') : 'desfecho'}`}
        confirmando={Boolean(desfechoPendente && processandoConsultaId === desfechoPendente.consulta.id)}
        aoCancelar={() => setDesfechoPendente(null)}
        aoConfirmar={() => {
          if (!desfechoPendente) return;
          void registrarDesfecho(desfechoPendente.consulta, desfechoPendente.status).then((atualizada) => {
            if (atualizada) {
              setDesfechoPendente(null);
              const estadoReagendamento = (atualizada.payload.reagendamentoAposFalta as { estado?: string } | undefined)?.estado;
              if (desfechoPendente.status === 'falta' && podeDecidirReagendamento && estadoReagendamento === 'pendente') {
                setReagendamentoPendente({ consultaId: desfechoPendente.consulta.id, pacienteNome: desfechoPendente.consulta.pacienteNome });
              }
            }
          });
        }}
      />
      <DecisaoReagendamentoAposFalta
        consultaId={reagendamentoPendente?.consultaId ?? null}
        pacienteNome={reagendamentoPendente?.pacienteNome}
        aoFechar={() => setReagendamentoPendente(null)}
        aoConcluir={(decisao) => {
          setReagendamentoPendente(null);
          setSucesso(decisao === 'aprovar' ? 'Contato aprovado. O envio seguirá as preferências e a configuração da clínica.' : 'Contato reprovado. Nenhuma mensagem será enviada.');
        }}
      />
      <ModalConfirmacao
        aberto={rotacionarLinkPendente}
        titulo="Rotacionar link público"
        mensagem="Rotacionar o link invalida a URL pública anterior imediatamente. Deseja continuar?"
        rotuloConfirmar="Confirmar rotação"
        confirmando={processandoSolicitacaoId === 'rotacionar-link'}
        aoCancelar={() => setRotacionarLinkPendente(false)}
        aoConfirmar={() => {
          setRotacionarLinkPendente(false);
          void executarRotacaoLink();
        }}
      />
    </div>
  );
}
