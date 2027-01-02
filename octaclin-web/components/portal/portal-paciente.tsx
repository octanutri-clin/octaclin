'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRequisicaoCancelavel } from '@/lib/hooks';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ClipboardList,
  HeartPulse,
  Menu,
  RefreshCcw,
  SmilePlus,
  TrendingUp,
  Target
} from 'lucide-react';
import { Botao, classesBotao } from '@/components/ui/botao';
import { GraficoEvolucao } from '@/components/ui/grafico-evolucao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { Etiqueta } from '@/components/ui/etiqueta';
import { Aviso, AvisoRegiao } from '@/components/ui/feedback';
import { ModalConfirmacao } from '@/components/ui/modal';
import { PortalShell } from '@/components/app/portal-shell';
import { ExplicacaoTela } from './explicacao-tela';
import {
  atualizarPerfilPaciente,
  ConversaPortalPacienteApi,
  concluirTarefaPaciente,
  DetalheFormularioRespondidoApi,
  desmarcarConsultaPaciente,
  exportarDadosLgpdPaciente,
  obterFormularioRespondidoPaciente,
  obterConversaPortalPaciente,
  registrarOuEnfileirarCheckinRapidoPaciente,
  registrarConsentimentoLgpdPaciente,
  registrarSolicitacaoLgpdPaciente,
  marcarMaterialVisualizadoPaciente,
  enviarMensagemPortalPaciente
} from '@/lib/portal-api';
import { ehSessaoEncerrada, EntrarNovamente } from '@/components/portal/entrar-novamente';
import { usePortalPaciente } from '@/components/portal/portal-contexto';
import { AcompanhamentoGestacionalPortal } from '@/components/portal/acompanhamento-gestacional-portal';
import { AparenciaPortal } from '@/components/portal/aparencia-portal';
import { LinkRestricoesPortal } from '@/components/portal/link-restricoes-portal';
import { parteSobDemanda } from '@/components/ui/parte-sob-demanda';
import { StatusPwaPortal } from '@/components/pwa/status-pwa-portal';
import { assinarOperacoesSincronizadas } from '@/lib/pwa-private-queue';
import {
  type FormularioPerfilPaciente,
  type FormularioCheckinRapido,
  formularioPerfilVazio,
  formularioCheckinInicial,
  type ErroTela,
  descreverErro,
  descreverErroLeitura,
  envioSemResposta,
  formatarDataHora,
  rotuloStatus,
  ehNotificacaoPendente,
  formatarValor,
  montarFormularioPerfil,
  versaoDocumentoLegal,
  montarLinhaTempoPortal,
  atualizarPortalComCheckin,
  selecionarProximaAcao,
  type SecaoPortal
} from './apoio-portal-paciente';
import { ResumoPortal } from './resumo-portal';
import { CheckinRapidoPortal } from './checkin-rapido-portal';
import { AcompanhamentoPlanoPortal } from './acompanhamento-plano-portal';
import { AvisosPortal } from './avisos-portal';
import { PerfilPortal } from './perfil-portal';
import { ConsultasPortal } from './consultas-portal';
import { ConversaPortal } from './conversa-portal';
import { PrivacidadePortal } from './privacidade-portal';

// Cada uma só baixa na própria tela: quem abre o portal para ver a consulta não espera pelo resto.
const PlanoAlimentarPaciente = parteSobDemanda('o plano', () => import('@/components/portal/plano-alimentar-paciente').then((parte) => parte.PlanoAlimentarPaciente), { compacta: true });
const ReceitasCompartilhadasPortal = parteSobDemanda('as receitas', () => import('@/components/portal/receitas-compartilhadas-portal').then((parte) => parte.ReceitasCompartilhadasPortal), { compacta: true });
const RestricoesPortal = parteSobDemanda('as restrições', () => import('@/components/portal/restricoes-portal').then((parte) => parte.RestricoesPortal), { compacta: true });
const PARTE_DA_SECAO: Partial<Record<SecaoPortal, { adiantar: () => void }>> = {
  plano: PlanoAlimentarPaciente,
  receitas: ReceitasCompartilhadasPortal,
  restricoes: RestricoesPortal
};

const linksPortal = [
  { href: '/portal', rotulo: 'Início' },
  { href: '/portal/agenda', rotulo: 'Agenda' },
  { href: '/portal/checkins', rotulo: 'Registro de hábitos' },
  { href: '/portal/plano', rotulo: 'Plano' },
  { href: '/portal/receitas', rotulo: 'Receitas' },
  { href: '/portal/formularios', rotulo: 'Formulários' },
  { href: '/portal/mensagens', rotulo: 'Mensagens' },
  { href: '/portal/perfil', rotulo: 'Perfil' },
  { href: '/portal/gamificacao', rotulo: 'Conquistas e círculos' },
  { href: '/portal/privacidade', rotulo: 'Privacidade' },
  { href: '/portal/mais', rotulo: 'Mais' }
];

const linksPortalMobile = [
  { href: '/portal', rotulo: 'Início', icone: HeartPulse },
  { href: '/portal/agenda', rotulo: 'Agenda', icone: CalendarDays },
  { href: '/portal/plano', rotulo: 'Plano', icone: Target },
  { href: '/portal/checkins', rotulo: 'Registro de hábitos', icone: SmilePlus },
  { href: '/portal/mais', rotulo: 'Mais', icone: Menu }
];

function PortalCarregando() {
  return (
    <Cartao className="grid gap-4 p-5" aria-live="polite" aria-busy="true">
      <div>
        <h2 className="text-sm font-semibold">Carregando portal</h2>
        <p className="mt-1 text-sm text-texto-suave">Atualizando suas informações.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-20 animate-pulse rounded-md border border-linha bg-superficie" />
        ))}
      </div>
      <div className="h-28 animate-pulse rounded-md border border-linha bg-superficie" />
    </Cartao>
  );
}

export function PortalPaciente({ secao }: { secao: SecaoPortal }) {
  const { portal, setPortal, carregando, erroCarregamento, sessaoEncerrada, carregar } = usePortalPaciente();
  const iniciarRequisicaoDetalheFormulario = useRequisicaoCancelavel();
  const [verTodasNotificacoes, setVerTodasNotificacoes] = useState(false);
  const [detalheFormulario, setDetalheFormulario] = useState<DetalheFormularioRespondidoApi | null>(null);
  const [formularioPerfil, setFormularioPerfil] = useState<FormularioPerfilPaciente>(formularioPerfilVazio);
  const [formularioCheckin, setFormularioCheckin] = useState<FormularioCheckinRapido>(formularioCheckinInicial);
  const [erro, setErro] = useState<ErroTela | null>(null);
  const caixaErroRef = useRef<HTMLDivElement>(null);
  const caixaAceiteRef = useRef<HTMLDivElement>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [carregandoDetalheId, setCarregandoDetalheId] = useState<string | null>(null);
  const [salvandoPerfil, setSalvandoPerfil] = useState(false);
  const [salvandoCheckin, setSalvandoCheckin] = useState(false);
  const botaoCheckinRef = useRef<HTMLButtonElement>(null);
  const restaurarFocoCheckinRef = useRef(false);
  const [salvandoConsentimento, setSalvandoConsentimento] = useState(false);
  const [exportandoLgpd, setExportandoLgpd] = useState(false);
  const [solicitandoLgpd, setSolicitandoLgpd] = useState(false);
  const [tipoSolicitacaoLgpd, setTipoSolicitacaoLgpd] = useState<'retificacao' | 'exclusao'>('retificacao');
  const [detalhesSolicitacaoLgpd, setDetalhesSolicitacaoLgpd] = useState('');
  const [desmarcandoConsultaId, setDesmarcandoConsultaId] = useState<string | null>(null);
  const [consultaParaDesmarcar, setConsultaParaDesmarcar] = useState<string | null>(null);
  const [concluindoTarefaId, setConcluindoTarefaId] = useState<string | null>(null);
  const [tarefaParaConcluir, setTarefaParaConcluir] = useState<string | null>(null);
  const [marcandoMaterialId, setMarcandoMaterialId] = useState<string | null>(null);
  const [conversaPortal, setConversaPortal] = useState<ConversaPortalPacienteApi | null>(null);
  const [conversaLida, setConversaLida] = useState(false);
  /** Envio que falhou. `incerto`: sem resposta do servidor, a mensagem pode ter chegado. */
  const [envioFalhou, setEnvioFalhou] = useState<{ incerto: boolean } | null>(null);
  const [conferindoEnvio, setConferindoEnvio] = useState(false);
  const [textoConversa, setTextoConversa] = useState('');
  const [carregandoConversa, setCarregandoConversa] = useState(false);
  const [enviandoConversa, setEnviandoConversa] = useState(false);

  // O código da tela baixa junto com os dados, não depois deles.
  useEffect(() => PARTE_DA_SECAO[secao]?.adiantar(), [secao]);

  // O aviso fica no topo da tela: com a sessão encerrada numa ação da pessoa, o foco vai até ele para o botão "Entrar" não passar despercebido.
  useEffect(() => { if (erro?.sessaoEncerrada && !erro.semFoco) caixaErroRef.current?.focus(); }, [erro]);

  // Quem chega pelo aviso de aceite pendente (`#aceite`) cai na caixa dos documentos, também quando os dados só chegam depois.
  const portalCarregado = portal !== null;
  useEffect(() => {
    if (secao !== 'privacidade' || !portalCarregado || window.location.hash !== '#aceite') return;
    caixaAceiteRef.current?.focus();
  }, [secao, portalCarregado]);

  useEffect(() => {
    if (secao !== 'mensagens') return;
    let ativa = true;
    const inicioCarregamento = window.setTimeout(() => {
      if (ativa) setCarregandoConversa(true);
    }, 0);
    void obterConversaPortalPaciente().then((conversa) => {
      if (ativa) { setConversaPortal(conversa); setConversaLida(true); }
    }).catch((erroAtual) => {
      if (ativa) setErro({ ...descreverErroLeitura(erroAtual, 'Falha ao carregar a conversa.'), semFoco: true });
    }).finally(() => {
      if (ativa) setCarregandoConversa(false);
    });
    return () => {
      ativa = false;
      window.clearTimeout(inicioCarregamento);
    };
  }, [secao]);

  async function enviarTextoConversa(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!textoConversa.trim()) return;
    setEnviandoConversa(true);
    setErro(null);
    setEnvioFalhou(null);
    try {
      setConversaPortal(await enviarMensagemPortalPaciente(textoConversa));
      setConversaLida(true);
      setTextoConversa('');
      setSucesso('Mensagem enviada à equipe da clínica.');
    } catch (erroAtual) {
      setErro(descreverErro(erroAtual, 'Falha ao enviar a mensagem.'));
      if (!ehSessaoEncerrada(erroAtual)) setEnvioFalhou({ incerto: envioSemResposta(erroAtual) });
    } finally {
      setEnviandoConversa(false);
    }
  }

  /** Relê a conversa depois de um envio sem resposta, para ninguém mandar a mesma mensagem duas vezes. */
  async function conferirEnvio() {
    setConferindoEnvio(true);
    setErro(null);
    try {
      const texto = textoConversa.trim();
      const jaEstavam = new Set(conversaPortal?.mensagens.map((mensagem) => mensagem.id));
      const conversa = await obterConversaPortalPaciente();
      const chegou = conversaLida && conversa?.mensagens.some((mensagem) => mensagem.autor === 'paciente' && mensagem.texto.trim() === texto && !jaEstavam.has(mensagem.id));
      setConversaPortal(conversa);
      setConversaLida(true);
      if (chegou) {
        setTextoConversa('');
        setEnvioFalhou(null);
        setSucesso('Sua mensagem chegou à clínica. Não precisa enviar de novo.');
      } else if (conversaLida) {
        setEnvioFalhou({ incerto: false });
        setErro({ mensagem: 'Sua mensagem não chegou. O texto continua abaixo: envie de novo.', sessaoEncerrada: false });
      } else {
        setEnvioFalhou({ incerto: false });
        setErro({ mensagem: 'Conversa atualizada. Veja se sua mensagem já aparece antes de enviar de novo.', sessaoEncerrada: false });
      }
    } catch (erroAtual) {
      setErro(descreverErroLeitura(erroAtual, 'Ainda não conseguimos atualizar a conversa.'));
    } finally {
      setConferindoEnvio(false);
    }
  }

  useEffect(() => {
    if (!portal) return;
    const agendamento = window.setTimeout(() => setFormularioPerfil(montarFormularioPerfil(portal)), 0);
    return () => window.clearTimeout(agendamento);
  }, [portal]);

  useEffect(() => assinarOperacoesSincronizadas((tipo) => {
    if (tipo !== 'checkin') return;
    void carregar();
    setSucesso('Registro de hábitos offline sincronizado.');
  }), [carregar]);

  async function desmarcarConsulta(consultaId: string) {
    setDesmarcandoConsultaId(consultaId);
    setErro(null);
    setSucesso(null);
    try {
      await desmarcarConsultaPaciente(consultaId);
      await carregar();
      setSucesso('Consulta desmarcada.');
    } catch (erroAtual) {
      setErro(descreverErro(erroAtual, 'Falha ao desmarcar consulta.'));
    } finally {
      setDesmarcandoConsultaId(null);
      setConsultaParaDesmarcar(null);
    }
  }

  async function concluirTarefa(tarefaId: string) {
    setConcluindoTarefaId(tarefaId);
    setErro(null);
    setSucesso(null);
    try {
      await concluirTarefaPaciente(tarefaId);
      setPortal((atual) =>
        atual
          ? { ...atual, tarefasAcompanhamento: (atual.tarefasAcompanhamento ?? []).filter((tarefa) => tarefa.id !== tarefaId) }
          : atual
      );
      setSucesso('Tarefa concluída.');
    } catch (erroAtual) {
      setErro(descreverErro(erroAtual, 'Falha ao concluir tarefa.'));
    } finally {
      setConcluindoTarefaId(null);
      setTarefaParaConcluir(null);
    }
  }

  async function marcarMaterialVisualizado(envioId: string) {
    setMarcandoMaterialId(envioId);
    setErro(null);
    setSucesso(null);
    try {
      const materialAtualizado = await marcarMaterialVisualizadoPaciente(envioId);
      setPortal((atual) =>
        atual
          ? {
              ...atual,
              materiaisDisponiveis: (atual.materiaisDisponiveis ?? []).map((material) =>
                material.id === envioId ? { ...material, ...materialAtualizado } : material
              )
            }
          : atual
      );
    } catch (erroAtual) {
      setErro(descreverErro(erroAtual, 'Falha ao marcar material como lido.'));
    } finally {
      setMarcandoMaterialId(null);
    }
  }

  async function salvarPerfil(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSalvandoPerfil(true);
    setErro(null);
    setSucesso(null);
    try {
      const atualizado = await atualizarPerfilPaciente({
        nome: formularioPerfil.nome.trim() || undefined,
        email: formularioPerfil.email.trim() || undefined,
        whatsapp: formularioPerfil.whatsapp.trim() || undefined,
        dataNascimento: formularioPerfil.dataNascimento || undefined,
        prefereEmail: formularioPerfil.prefereEmail,
        prefereWhatsapp: formularioPerfil.prefereWhatsapp,
        canalPreferido: formularioPerfil.canalPreferido,
        horarioInicio: formularioPerfil.horarioInicio,
        horarioFim: formularioPerfil.horarioFim,
        timezoneComunicacao: formularioPerfil.timezoneComunicacao.trim() || undefined
      });
      setPortal((atual) =>
        atual
          ? {
              ...atual,
              paciente: atualizado.paciente,
              perfil: atualizado.perfil
            }
          : atual
      );
      setFormularioPerfil({
        nome: atualizado.paciente.nome ?? '',
        email: atualizado.perfil.email ?? '',
        whatsapp: atualizado.perfil.whatsapp ?? '',
        dataNascimento: atualizado.perfil.dataNascimento ?? '',
        prefereEmail: atualizado.perfil.preferenciasContato.email,
        prefereWhatsapp: atualizado.perfil.preferenciasContato.whatsapp,
        canalPreferido: atualizado.perfil.preferenciasContato.canalPreferido,
        horarioInicio: atualizado.perfil.preferenciasContato.horarioPermitido.inicio,
        horarioFim: atualizado.perfil.preferenciasContato.horarioPermitido.fim,
        timezoneComunicacao: atualizado.perfil.preferenciasContato.horarioPermitido.timezone
      });
      setSucesso('Perfil atualizado.');
    } catch (erroAtual) {
      setErro(descreverErro(erroAtual, 'Falha ao atualizar perfil.'));
    } finally {
      setSalvandoPerfil(false);
    }
  }

  async function abrirFormularioRespondido(respostaId: string) {
    const { signal, ehAtual } = iniciarRequisicaoDetalheFormulario();
    setCarregandoDetalheId(respostaId);
    setErro(null);
    try {
      const detalhe = await obterFormularioRespondidoPaciente(respostaId, { signal });
      if (!ehAtual()) return;
      setDetalheFormulario(detalhe);
    } catch (erroAtual) {
      if (!ehAtual()) return;
      setErro(descreverErroLeitura(erroAtual, 'Falha ao carregar formulário respondido.'));
    } finally {
      if (ehAtual()) setCarregandoDetalheId(null);
    }
  }

  async function enviarCheckinRapido(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    restaurarFocoCheckinRef.current = document.activeElement === (evento.nativeEvent as SubmitEvent).submitter;
    setSalvandoCheckin(true);
    setErro(null);
    setSucesso(null);
    try {
      const adesaoPlano = Math.max(0, Math.min(100, Number(formularioCheckin.adesaoPlano || 0)));
      const resultado = await registrarOuEnfileirarCheckinRapidoPaciente({
        pacienteIdEsperado: portal?.paciente.id,
        humor: formularioCheckin.humor,
        adesaoPlano,
        sintomas: formularioCheckin.sintomas.trim() || undefined,
        observacoes: formularioCheckin.observacoes.trim() || undefined
      });
      if (resultado.estado === 'enviado') {
        setPortal((atual) => atualizarPortalComCheckin(atual, resultado.checkin));
      }
      setFormularioCheckin(formularioCheckinInicial);
      setSucesso(resultado.estado === 'enviado'
        ? 'Registro de hábitos salvo.'
        : 'Registro de hábitos salvo neste dispositivo. Ele será enviado quando a conexão voltar.');
    } catch (erroAtual) {
      setErro(descreverErro(erroAtual, 'Falha ao salvar o registro de hábitos.'));
    } finally {
      setSalvandoCheckin(false);
    }
  }

  useEffect(() => {
    if (salvandoCheckin || !restaurarFocoCheckinRef.current) return;
    restaurarFocoCheckinRef.current = false;
    botaoCheckinRef.current?.focus();
  }, [salvandoCheckin]);

  async function registrarAceiteLgpd() {
    if (!portal) return;
    setSalvandoConsentimento(true);
    setErro(null);
    setSucesso(null);
    try {
      const resultado = await registrarConsentimentoLgpdPaciente({
        aceiteLgpd: true,
        aceiteTermosUso: true,
        aceitePoliticaPrivacidade: true,
        versaoLgpd: versaoDocumentoLegal(portal, 'consentimento_lgpd'),
        versaoTermosUso: versaoDocumentoLegal(portal, 'termos_uso'),
        versaoPoliticaPrivacidade: versaoDocumentoLegal(portal, 'politica_privacidade'),
        prefereEmail: formularioPerfil.prefereEmail,
        prefereWhatsapp: formularioPerfil.prefereWhatsapp
      });
      setPortal((atual) =>
        atual
          ? {
              ...atual,
              paciente: resultado.paciente,
              perfil: resultado.perfil,
              lgpd: resultado.lgpd
            }
          : atual
      );
      setFormularioPerfil((atual) => ({
        ...atual,
        prefereEmail: resultado.perfil.preferenciasContato.email,
        prefereWhatsapp: resultado.perfil.preferenciasContato.whatsapp
      }));
      setSucesso('Consentimento LGPD registrado.');
    } catch (erroAtual) {
      setErro(descreverErro(erroAtual, 'Falha ao registrar consentimento LGPD.'));
    } finally {
      setSalvandoConsentimento(false);
    }
  }

  async function exportarDadosLgpd() {
    setExportandoLgpd(true);
    setErro(null);
    setSucesso(null);
    try {
      const exportacao = await exportarDadosLgpdPaciente();
      const blob = new Blob([JSON.stringify(exportacao, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `octaclin-dados-${exportacao.titular.pacienteId}.json`;
      link.click();
      URL.revokeObjectURL(url);
      const hashCurto = exportacao.integridade?.hash ? ` Código de conferência: ${exportacao.integridade.hash.slice(0, 12)}.` : '';
      setSucesso(`Exportação LGPD completa gerada para ${exportacao.titular.nome}.${hashCurto}`);
    } catch (erroAtual) {
      setErro(descreverErroLeitura(erroAtual, 'Falha ao exportar dados LGPD.'));
    } finally {
      setExportandoLgpd(false);
    }
  }

  async function enviarSolicitacaoLgpd(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSolicitandoLgpd(true);
    setErro(null);
    setSucesso(null);
    try {
      const solicitacao = await registrarSolicitacaoLgpdPaciente({
        tipo: tipoSolicitacaoLgpd,
        detalhes: detalhesSolicitacaoLgpd.trim() || undefined
      });
      setDetalhesSolicitacaoLgpd('');
      await carregar();
      setSucesso(`Solicitação LGPD registrada: ${solicitacao.protocolo}.`);
    } catch (erroAtual) {
      setErro(descreverErro(erroAtual, 'Falha ao registrar solicitação LGPD.'));
    } finally {
      setSolicitandoLgpd(false);
    }
  }

  const linhaTempo = portal ? montarLinhaTempoPortal(portal) : [];
  const proximaAcao = portal ? selecionarProximaAcao(portal) : null;
  const tarefasAcompanhamento = portal?.tarefasAcompanhamento ?? [];
  const materiaisDisponiveis = portal?.materiaisDisponiveis ?? [];
  const diariosRecentes = portal?.diariosRecentes ?? [];
  const notificacoesPaciente = portal?.notificacoesPaciente ?? [];
  const notificacoesPendentes = notificacoesPaciente.filter((notificacao) => ehNotificacaoPendente(notificacao.status));
  const aceitesPendentes = (portal?.lgpd.documentosLegais ?? []).filter((documento) => documento.obrigatorio && !documento.aceito).length;
  const navegacaoPortal = secao === 'inicio' ? linksPortal : linksPortal.map((item, indice) => indice === 0 ? { ...item, href: '/portal?origem=navegacao' } : item);
  const navegacaoPortalMobile = secao === 'inicio' ? linksPortalMobile : linksPortalMobile.map((item, indice) => indice === 0 ? { ...item, href: '/portal?origem=navegacao' } : item);

  const acoesCabecalho = (
    <div className="flex flex-wrap items-center gap-2">
      <StatusPwaPortal />
      <Botao type="button" onClick={() => void carregar()} disabled={carregando}>
        <RefreshCcw className="h-4 w-4" />
        {carregando ? 'Atualizando' : 'Atualizar'}
      </Botao>
    </div>
  );

  return (
    <PortalShell
      variante="tabs"
      titulo="Portal do paciente"
      subtitulo="OctaClin"
      marca={{ icone: HeartPulse, rotulo: 'OctaClin', subrotulo: 'Portal do paciente' }}
      navegacao={portal ? navegacaoPortal : []}
      navLabel="Navegação do portal"
      navegacaoMobile={portal ? navegacaoPortalMobile : []}
      navLabelMobile="Navegação mobile do portal"
      acoes={acoesCabecalho}
      maxWidth="72rem"
    >
        {erro && portal ? (
          <div
            ref={caixaErroRef}
            role="alert"
            tabIndex={-1}
            className="flex items-start gap-2 rounded-lg border border-perigo-borda bg-perigo-suave px-4 py-3 text-sm text-perigo focus:outline-none focus-visible:ring-2 focus-visible:ring-primaria"
          >
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="grid min-w-0 gap-2">
              <p className="break-words">{erro.mensagem}</p>
              {erro.sessaoEncerrada ? <EntrarNovamente avisarTexto /> : null}
            </div>
          </div>
        ) : null}

        {sucesso ? (
          <AvisoRegiao>
            <Aviso variante="sucesso" mensagem={sucesso} aoFechar={() => setSucesso(null)} />
          </AvisoRegiao>
        ) : null}

        {portal ? (
          <>
            <ExplicacaoTela secao={secao} />
            {secao === 'inicio' ? <AcompanhamentoGestacionalPortal/> : null}
            {secao === 'receitas' ? (
              <div className="scroll-mt-4">
                <ReceitasCompartilhadasPortal />
              </div>
            ) : null}
            {secao === 'restricoes' ? (
              <section aria-label="Restrições alimentares" className="scroll-mt-4">
                <RestricoesPortal />
              </section>
            ) : null}
            {secao === 'inicio' && aceitesPendentes > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-alerta-borda bg-alerta-suave px-4 py-3 text-sm text-alerta-forte">
                <p className="min-w-0 break-words">
                  {aceitesPendentes === 1 ? 'Falta o seu aceite em 1 documento do portal.' : `Falta o seu aceite em ${aceitesPendentes} documentos do portal.`}
                </p>
                <Link href="/portal/privacidade#aceite" className={classesBotao({ variante: 'secundario' })}>Ver documentos</Link>
              </div>
            ) : null}
            <ResumoPortal
              secao={secao}
              portal={portal}
              proximaAcao={proximaAcao}
              tarefasAcompanhamento={tarefasAcompanhamento}
              materiaisDisponiveis={materiaisDisponiveis}
            />

            {portal.progresso ? (
              <Cartao className={secao === 'checkins' ? 'scroll-mt-4' : 'hidden'}>
                <CartaoCabecalho>
                  <CartaoTitulo icone={<Target className="h-4 w-4" />}>Seu progresso compartilhado</CartaoTitulo>
                </CartaoCabecalho>
                <CartaoConteudo className="grid gap-5">
                  {!portal.progresso.metricas.length ? (
                    <p className="text-sm text-texto-suave">Nenhuma métrica adicional foi compartilhada até agora.</p>
                  ) : null}
                  {portal.progresso.metricas.map((metrica) => (
                    <section key={metrica.id} aria-label={`${metrica.rotulo} compartilhado`}>
                      <GraficoEvolucao pontos={metrica.pontos} rotulo={metrica.rotulo} unidade={metrica.unidade}
                        descricao={`Registros compartilhados pela sua nutricionista. Origem: ${metrica.pontos[0]?.origem ?? 'avaliação profissional'}.`} />
                    </section>
                  ))}
                  {portal.progresso.marcos.length ? (
                    <section aria-labelledby="marcos-progresso-titulo">
                      <h3 id="marcos-progresso-titulo" className="text-sm font-semibold text-tinta">Metas destacadas</h3>
                      <ul className="mt-2 grid gap-2">
                        {portal.progresso.marcos.map((marco, indice) => (
                          <li key={`${marco.titulo}-${indice}`} className="rounded-md border border-linha p-3 text-sm">
                            <p className="font-medium text-tinta">{marco.titulo}</p>
                            <p className="mt-1 text-xs text-texto-suave">
                              Meta definida pela equipe em {formatarDataHora(marco.criadoEm)} ·{' '}
                              {marco.status === 'concluida' ? 'Concluída' : marco.status === 'em_andamento' ? 'Em andamento' : 'Pendente'}
                              {marco.vencimentoEm ? ` · até ${formatarDataHora(marco.vencimentoEm)}` : ''}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}
                  {!portal.progresso.marcos.length ? (
                    <p className="text-sm text-texto-suave">Nenhuma meta foi destacada para aparecer aqui.</p>
                  ) : null}
                </CartaoConteudo>
              </Cartao>
            ) : null}

            {portal.evolucaoPeso?.length ? (
              <Cartao className={secao === 'checkins' ? 'scroll-mt-4' : 'hidden'}>
                <CartaoCabecalho>
                  <CartaoTitulo icone={<TrendingUp className="h-4 w-4" />}>Sua evolução de peso</CartaoTitulo>
                </CartaoCabecalho>
                <CartaoConteudo>
                  <GraficoEvolucao
                    pontos={portal.evolucaoPeso.map((ponto) => ({ data: ponto.data, valor: ponto.pesoKg }))}
                    rotulo="Peso"
                    unidade="kg"
                    descricao="Medidas registradas pela sua nutricionista nas consultas. A leitura do que os números significam é feita junto com ela."
                  />
                </CartaoConteudo>
              </Cartao>
            ) : null}

            <CheckinRapidoPortal
              secao={secao}
              enviarCheckinRapido={enviarCheckinRapido}
              formularioCheckin={formularioCheckin}
              setFormularioCheckin={setFormularioCheckin}
              botaoCheckinRef={botaoCheckinRef}
              salvandoCheckin={salvandoCheckin}
              diariosRecentes={diariosRecentes}
            />

            <section id="plano" className={secao === 'plano' ? 'scroll-mt-4 grid gap-4' : 'hidden'}>
              {secao === 'plano' ? <PlanoAlimentarPaciente key={portal.paciente.id} plano={portal.planoAlimentar} usarLista habilitado /> : null}

              <AcompanhamentoPlanoPortal
                tarefasAcompanhamento={tarefasAcompanhamento}
                concluindoTarefaId={concluindoTarefaId}
                setTarefaParaConcluir={setTarefaParaConcluir}
                materiaisDisponiveis={materiaisDisponiveis}
                marcandoMaterialId={marcandoMaterialId}
                marcarMaterialVisualizado={marcarMaterialVisualizado}
              />
            </section>

            <AvisosPortal
              secao={secao}
              portal={portal}
              notificacoesPaciente={notificacoesPaciente}
              notificacoesPendentes={notificacoesPendentes}
              verTodasNotificacoes={verTodasNotificacoes}
              setVerTodasNotificacoes={setVerTodasNotificacoes}
            />

            {secao === 'mais' ? (
              <Cartao>
                <CartaoCabecalho>
                  <CartaoTitulo icone={<Menu className="h-4 w-4" />}>Mais opções</CartaoTitulo>
                </CartaoCabecalho>
                <CartaoConteudo className="grid gap-3 sm:grid-cols-2">
                  {linksPortal.slice(5).filter((item) => item.href !== '/portal/mais').map((item) => (
                    <Link
                      key={item.href}
                      href={item.href as Route}
                      className={classesBotao({ className: 'justify-between' })}
                    >
                      {item.rotulo}
                    </Link>
                  ))}
                  <Link href="/portal/receitas" className={classesBotao({ className: 'justify-between' })}>Receitas compartilhadas</Link>
                  <LinkRestricoesPortal />
                  <Link href={'/conta/ajuda' as Route} className={classesBotao({ className: 'justify-between' })}>Ajuda</Link>
                  <Link href={'/conta/novidades' as Route} className={classesBotao({ className: 'justify-between' })}>O que mudou</Link>
                </CartaoConteudo>
              </Cartao>
            ) : null}
            {secao === 'mais' ? <AparenciaPortal /> : null}

            <Cartao id="historico" className={secao === 'mais' ? 'scroll-mt-4' : 'hidden'}>
              <CartaoCabecalho>
                <CartaoTitulo icone={<Clock3 className="h-4 w-4" />}>Linha do tempo</CartaoTitulo>
              </CartaoCabecalho>
              <CartaoConteudo>
                {linhaTempo.length ? (
                  linhaTempo.map((item) => (
                    <article key={item.id} className="grid gap-2 rounded-md border border-linha bg-superficie p-3 sm:grid-cols-[150px_minmax(0,1fr)_140px] sm:items-start">
                      <Etiqueta className="w-fit">{item.tipo}</Etiqueta>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{item.titulo}</p>
                        <p className="mt-1 line-clamp-2 break-words text-xs text-texto-suave">{item.descricao}</p>
                      </div>
                      <time className="text-xs text-texto-suave sm:text-right">{formatarDataHora(item.data)}</time>
                    </article>
                  ))
                ) : (
                  <p className="text-sm text-texto-suave">Nenhuma movimentação recente registrada.</p>
                )}
              </CartaoConteudo>
            </Cartao>

            <section className="grid gap-4">
              <div className="grid gap-4">
                <PerfilPortal
                  secao={secao}
                  salvarPerfil={salvarPerfil}
                  formularioPerfil={formularioPerfil}
                  setFormularioPerfil={setFormularioPerfil}
                  portal={portal}
                  salvandoPerfil={salvandoPerfil}
                />

                <Cartao id="formularios" className={secao === 'formularios' ? 'scroll-mt-4' : 'hidden'}>
                  <CartaoCabecalho>
                    <CartaoTitulo icone={<ClipboardList className="h-4 w-4" />}>Formulários pendentes</CartaoTitulo>
                  </CartaoCabecalho>
                  <CartaoConteudo>
                    {portal.formulariosPendentes.length ? (
                      portal.formulariosPendentes.map((formulario) => (
                        <article key={formulario.envioId} className="flex flex-col gap-3 rounded-md border border-linha bg-superficie p-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-semibold">{formulario.titulo}</p>
                            <p className="text-xs text-texto-suave">
                              {rotuloStatus(formulario.status)} - expira em {formatarDataHora(formulario.expiraEm)}
                            </p>
                          </div>
                          <a
                            href={formulario.linkFormulario}
                            className={classesBotao({ variante: 'primario', tamanho: 'sm' })}
                          >
                            Responder
                          </a>
                        </article>
                      ))
                    ) : (
                      <p className="text-sm text-texto-suave">Nenhum formulário pendente.</p>
                    )}
                  </CartaoConteudo>
                </Cartao>

                <Cartao className={secao === 'formularios' ? undefined : 'hidden'}>
                  <CartaoCabecalho>
                    <CartaoTitulo icone={<CheckCircle2 className="h-4 w-4" />}>Histórico de formulários</CartaoTitulo>
                  </CartaoCabecalho>
                  <CartaoConteudo>
                    {portal.formulariosRespondidos.length ? (
                      portal.formulariosRespondidos.map((formulario) => (
                        <article key={formulario.respostaId} className="rounded-md border border-linha bg-superficie p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold">{formulario.titulo}</p>
                              <p className="text-xs text-texto-suave">
                                Respondido em {formatarDataHora(formulario.finalizadoEm ?? formulario.respondidoEm)}
                              </p>
                            </div>
                            <Etiqueta>{rotuloStatus(formulario.status)}</Etiqueta>
                          </div>
                          <Botao
                            type="button"
                            className="mt-3"
                            onClick={() => void abrirFormularioRespondido(formulario.respostaId)}
                            disabled={carregandoDetalheId === formulario.respostaId}
                          >
                            {carregandoDetalheId === formulario.respostaId ? 'Abrindo' : 'Ver respostas'}
                          </Botao>
                        </article>
                      ))
                    ) : (
                      <p className="text-sm text-texto-suave">Nenhum formulário respondido ainda.</p>
                    )}
                  </CartaoConteudo>
                </Cartao>

                {detalheFormulario && secao === 'formularios' ? (
                  <Cartao>
                    <CartaoCabecalho>
                      <div>
                        <h2 className="text-sm font-semibold">{detalheFormulario.titulo}</h2>
                        <p className="mt-1 text-xs text-texto-suave">
                          Finalizado em {formatarDataHora(detalheFormulario.finalizadoEm)}
                        </p>
                      </div>
                      <Botao type="button" variante="fantasma" onClick={() => setDetalheFormulario(null)}>
                        Fechar
                      </Botao>
                    </CartaoCabecalho>
                    <CartaoConteudo>
                      {detalheFormulario.descricao ? <p className="text-sm text-texto-suave">{detalheFormulario.descricao}</p> : null}
                      <dl className="grid gap-3">
                        {detalheFormulario.respostas.map((resposta) => (
                          <div key={resposta.perguntaId} className="rounded-md border border-linha bg-superficie p-3">
                            <dt className="flex flex-wrap items-start justify-between gap-2 text-sm font-semibold">
                              <span>{resposta.enunciado}</span>
                              <Etiqueta>{resposta.obrigatoria ? 'Obrigatória' : 'Opcional'}</Etiqueta>
                            </dt>
                            <dd className="mt-2 break-words text-sm text-texto-suave">{formatarValor(resposta.valor)}</dd>
                          </div>
                        ))}
                      </dl>
                    </CartaoConteudo>
                  </Cartao>
                ) : null}

                <ConsultasPortal
                  secao={secao}
                  portal={portal}
                  desmarcandoConsultaId={desmarcandoConsultaId}
                  setConsultaParaDesmarcar={setConsultaParaDesmarcar}
                />
              </div>

              <ConversaPortal
                secao={secao}
                carregandoConversa={carregandoConversa}
                conversaPortal={conversaPortal}
                enviarTextoConversa={enviarTextoConversa}
                textoConversa={textoConversa}
                setTextoConversa={setTextoConversa}
                envioFalhou={envioFalhou}
                conferindoEnvio={conferindoEnvio}
                conferirEnvio={conferirEnvio}
                enviandoConversa={enviandoConversa}
                portal={portal}
              />

              <PrivacidadePortal
                secao={secao}
                portal={portal}
                caixaAceiteRef={caixaAceiteRef}
                registrarAceiteLgpd={registrarAceiteLgpd}
                salvandoConsentimento={salvandoConsentimento}
                exportarDadosLgpd={exportarDadosLgpd}
                exportandoLgpd={exportandoLgpd}
                enviarSolicitacaoLgpd={enviarSolicitacaoLgpd}
                tipoSolicitacaoLgpd={tipoSolicitacaoLgpd}
                setTipoSolicitacaoLgpd={setTipoSolicitacaoLgpd}
                detalhesSolicitacaoLgpd={detalhesSolicitacaoLgpd}
                setDetalhesSolicitacaoLgpd={setDetalhesSolicitacaoLgpd}
                solicitandoLgpd={solicitandoLgpd}
              />
            </section>
          </>
        ) : (
          carregando ? (
            <PortalCarregando />
          ) : (
            <Cartao className="grid gap-4 border-perigo-borda p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-perigo-suave text-perigo">
                  <AlertTriangle size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold">{sessaoEncerrada ? 'Sua sessão terminou' : 'Portal indisponível'}</h2>
                  <p className="mt-1 break-words text-sm text-texto-suave">{sessaoEncerrada ? 'Entre novamente para ver esta tela.' : erroCarregamento ?? 'Não foi possível carregar suas informações.'}</p>
                </div>
              </div>
              <div>
                {sessaoEncerrada ? <EntrarNovamente /> : (
                  <Botao type="button" variante="primario" onClick={() => void carregar()}>
                    <RefreshCcw className="h-4 w-4" />
                    Tentar novamente
                  </Botao>
                )}
              </div>
            </Cartao>
          )
        )}
        <ModalConfirmacao
          aberto={Boolean(consultaParaDesmarcar)}
          titulo="Desmarcar consulta"
          mensagem="Essa consulta será cancelada e o horário ficará disponível novamente. Deseja continuar?"
          rotuloConfirmar="Desmarcar consulta"
          rotuloCancelar="Cancelar"
          confirmando={Boolean(consultaParaDesmarcar && desmarcandoConsultaId === consultaParaDesmarcar)}
          aoCancelar={() => setConsultaParaDesmarcar(null)}
          aoConfirmar={() => {
            if (!consultaParaDesmarcar) return;
            void desmarcarConsulta(consultaParaDesmarcar);
          }}
        />
        <ModalConfirmacao
          aberto={Boolean(tarefaParaConcluir)}
          titulo="Concluir tarefa"
          mensagem="Depois de concluída, só o profissional pode reabrir esta tarefa pelo prontuário. Deseja continuar?"
          rotuloConfirmar="Concluir tarefa"
          rotuloCancelar="Cancelar"
          confirmando={Boolean(tarefaParaConcluir && concluindoTarefaId === tarefaParaConcluir)}
          aoCancelar={() => setTarefaParaConcluir(null)}
          aoConfirmar={() => {
            if (!tarefaParaConcluir) return;
            void concluirTarefa(tarefaParaConcluir);
          }}
        />
    </PortalShell>
  );
}
