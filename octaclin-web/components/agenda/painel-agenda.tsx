'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Copy } from 'lucide-react';
import { ErroCampo, useErroCampo } from '@/components/ui/erro-campo';
import { Botao } from '@/components/ui/botao';
import { Campo, Rotulo } from '@/components/ui/campo';
import { Aviso, AvisoRegiao, EsqueletoPagina, EstadoFalha, EstadoPermissaoNegada } from '@/components/ui/feedback';
import { Modal, ModalConfirmacao } from '@/components/ui/modal';
import { DecisaoReagendamentoAposFalta } from '@/components/agenda/decisao-reagendamento-apos-falta';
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
  criarConsultaAgenda,
  criarConsultasRecorrentesAgenda,
  duplicarConsultaAgenda,
  FrequenciaConsultaRecorrente,
  DesfechoConsultaAgenda,
  desconectarGoogleAgenda,
  sincronizarGoogleAgenda,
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
  FormaPagamentoConsulta,
  ROTULOS_STATUS_PAGAMENTO,
  StatusPagamentoConsulta
} from '@/lib/agenda-api';
import { copiarParaAreaDeTransferencia } from '@/lib/copiar';
import { montarMensagemConfirmacao } from '@/lib/mensagem-consulta';
import {
  type FormularioAgenda,
  formularioInicial,
  valorDatetimeLocal,
  proximoHorarioPadrao,
  duracaoConsultaMinutos,
  pacientePorId,
  profissionalPorId,
  contatoEmail,
  contatoWhatsapp,
  rotuloStatusConsulta,
  consultaAtiva,
  descreverMudancaDeHorario,
  consultaNaoConfirmada
} from './apoio-agenda';
import { DetalhesConsulta } from './detalhes-consulta';
import { LinkPublicoAgenda } from './link-publico-agenda';
import { NovaConsulta } from './nova-consulta';
import { SolicitacoesPendentes } from './solicitacoes-pendentes';
import { ConsultasAgendadas } from './consultas-agendadas';

const SUCESSO_REMARCAR = 'Consulta remarcada e horário atualizado na agenda interna. Integrações processadas conforme configuração.';
const FALHA_REMARCAR = 'Não foi possível remarcar a consulta.';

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
  const [mudancaPendente, setMudancaPendente] = useState<{ consulta: ConsultaAgendaApi; novoInicio: Date } | null>(null);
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
      atualizarConsulta(await remarcarConsultaAgenda(consulta.id, {
        inicioEm: new Date(inicioLocal).toISOString(),
        duracaoMinutos,
        modalidade,
        linkTeleconsulta: modalidade === 'online' ? linkTeleconsulta || undefined : undefined,
        local: local || undefined,
        observacoes: consulta.observacoes || undefined
      }));
      setSucesso(`${SUCESSO_REMARCAR}${jaTinhaComecado ? ' O OctaClin não avisou o paciente do horário novo.' : ''}`);
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, FALHA_REMARCAR));
    } finally {
      setProcessandoConsultaId(null);
    }
  }

  function pedirMudancaDeHorario(consultaId: string, novoInicio: Date) {
    const consulta = consultas.find((item) => item.id === consultaId);
    setSucesso(null);
    // A grade pode estar mais velha que a lista: sem uma consulta ativa em mãos, não há o que remarcar.
    if (!consulta || !consultaAtiva(consulta)) {
      setFalha({ tipo: 'conflito', mensagem: 'Esta consulta mudou desde que a agenda foi aberta. Atualize a página e tente de novo.', recuperavel: false });
      return;
    }
    if (novoInicio <= new Date()) {
      setFalha({ tipo: 'conflito', mensagem: 'Esse horário já passou. Solte a consulta em um horário futuro.', recuperavel: false });
      return;
    }
    setFalha(null);
    setMudancaPendente({ consulta, novoInicio });
  }

  /** Muda só o horário; duração, modalidade, sala, local e observações seguem como estão. */
  async function confirmarMudancaDeHorario() {
    if (!mudancaPendente) return;
    const { consulta, novoInicio } = mudancaPendente;
    setProcessandoConsultaId(consulta.id);
    try {
      atualizarConsulta(await remarcarConsultaAgenda(consulta.id, {
        inicioEm: novoInicio.toISOString(),
        duracaoMinutos: duracaoConsultaMinutos(consulta),
        modalidade: consulta.modalidade,
        linkTeleconsulta: consulta.modalidade === 'online' ? consulta.linkTeleconsulta || undefined : undefined,
        local: consulta.local || undefined,
        observacoes: consulta.observacoes || undefined
      }));
      setSucesso(SUCESSO_REMARCAR);
    } catch (erroAtual) {
      setFalha(classificarFalhaInterface(erroAtual, FALHA_REMARCAR));
    } finally {
      setMudancaPendente(null);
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
        onMoverConsulta={pedirMudancaDeHorario}
      />
      <ModalConfirmacao
        aberto={Boolean(mudancaPendente)}
        titulo="Remarcar esta consulta?"
        mensagem={mudancaPendente ? descreverMudancaDeHorario(mudancaPendente.consulta, mudancaPendente.novoInicio) : ''}
        rotuloConfirmar="Remarcar"
        rotuloCancelar="Manter o horário"
        varianteConfirmar="primario"
        confirmando={Boolean(mudancaPendente) && processandoConsultaId === mudancaPendente?.consulta.id}
        aoConfirmar={() => void confirmarMudancaDeHorario()}
        aoCancelar={() => setMudancaPendente(null)}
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

      <DetalhesConsulta
        consultaSelecionada={consultaSelecionada}
        setConsultaSelecionadaId={setConsultaSelecionadaId}
        statusGoogleAgenda={statusGoogleAgenda}
        mensagemCopiada={mensagemCopiada}
        copiarMensagemConfirmacao={copiarMensagemConfirmacao}
        setConsultaParaDuplicarId={setConsultaParaDuplicarId}
        setNovoInicioDuplicar={setNovoInicioDuplicar}
        processandoConsultaId={processandoConsultaId}
        reprocessarIntegracoes={reprocessarIntegracoes}
        copiarLinkTeleconsulta={copiarLinkTeleconsulta}
        registrarPagamento={registrarPagamento}
        remarcar={remarcar}
        erroCampo={erroCampo}
        solicitarDesfecho={solicitarDesfecho}
        botaoRemarcarRef={botaoRemarcarRef}
      />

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
        <LinkPublicoAgenda
          linkPublico={linkPublico}
          tiposAtendimento={tiposAtendimento}
          tipoAtendimentoParaRotacao={tipoAtendimentoParaRotacao}
          setTipoAtendimentoParaRotacao={setTipoAtendimentoParaRotacao}
          rotacionarLink={rotacionarLink}
          processandoSolicitacaoId={processandoSolicitacaoId}
          copiarLinkPublico={copiarLinkPublico}
        />

        <ConfiguracaoExpediente profissionais={profissionaisLista} />
        <CalendarioFollowups />

        <NovaConsulta
          modalCriarAberto={modalCriarAberto}
          setModalCriarAberto={setModalCriarAberto}
          salvar={salvar}
          erroCampo={erroCampo}
          formulario={formulario}
          selecionarPaciente={selecionarPaciente}
          pacientesLista={pacientesLista}
          setFormulario={setFormulario}
          profissionaisLista={profissionaisLista}
          repetirConsulta={repetirConsulta}
          setRepetirConsulta={setRepetirConsulta}
          frequenciaRecorrencia={frequenciaRecorrencia}
          setFrequenciaRecorrencia={setFrequenciaRecorrencia}
          criterioTerminoRecorrencia={criterioTerminoRecorrencia}
          setCriterioTerminoRecorrencia={setCriterioTerminoRecorrencia}
          totalOcorrenciasRecorrencia={totalOcorrenciasRecorrencia}
          setTotalOcorrenciasRecorrencia={setTotalOcorrenciasRecorrencia}
          terminaEmRecorrencia={terminaEmRecorrencia}
          setTerminaEmRecorrencia={setTerminaEmRecorrencia}
          pacotesDisponiveis={pacotesDisponiveis}
          carregar={carregar}
          carregando={carregando}
          salvando={salvando}
          botaoAgendarRef={botaoAgendarRef}
        />
      </div>

      <div className="grid min-w-0 gap-4">
        <SolicitacoesPendentes
          solicitacoesPendentes={solicitacoesPendentes}
          carregando={carregando}
          erroCampo={erroCampo}
          pacientesPorSolicitacao={pacientesPorSolicitacao}
          setPacientesPorSolicitacao={setPacientesPorSolicitacao}
          pacientesLista={pacientesLista}
          motivosRecusa={motivosRecusa}
          setMotivosRecusa={setMotivosRecusa}
          processandoSolicitacaoId={processandoSolicitacaoId}
          aprovarSolicitacao={aprovarSolicitacao}
          recusarSolicitacao={recusarSolicitacao}
        />

        <ConsultasAgendadas
          consultasExibidas={consultasExibidas}
          carregando={carregando}
          apenasNaoConfirmadas={apenasNaoConfirmadas}
          setApenasNaoConfirmadas={setApenasNaoConfirmadas}
          consultasNaoConfirmadas={consultasNaoConfirmadas}
          urlExportacaoAgenda={urlExportacaoAgenda}
          setModalCriarAberto={setModalCriarAberto}
          pacientesLista={pacientesLista}
          profissionaisLista={profissionaisLista}
          statusGoogleAgenda={statusGoogleAgenda}
          copiarLinkTeleconsulta={copiarLinkTeleconsulta}
          processandoConsultaId={processandoConsultaId}
          reprocessarIntegracoes={reprocessarIntegracoes}
          setConsultaSelecionadaId={setConsultaSelecionadaId}
        />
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
