'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRequisicaoCancelavel } from '@/lib/hooks';
import {
  AlertTriangle,
  BellRing,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock3,
  ClipboardList,
  ExternalLink,
  HeartPulse,
  Menu,
  MessageCircle,
  Send,
  RefreshCcw,
  Save,
  ShieldCheck,
  SmilePlus,
  TrendingUp,
  Target,
  UserRound
} from 'lucide-react';
import { Botao, classesBotao } from '@/components/ui/botao';
import { GraficoEvolucao } from '@/components/ui/grafico-evolucao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { Etiqueta } from '@/components/ui/etiqueta';
import { Aviso, AvisoRegiao } from '@/components/ui/feedback';
import { ModalConfirmacao } from '@/components/ui/modal';
import { PortalShell } from '@/components/app/portal-shell';
import {
  atualizarPerfilPaciente,
  ConversaPortalPacienteApi,
  CheckinRapidoPacienteApi,
  concluirTarefaPaciente,
  DetalheFormularioRespondidoApi,
  desmarcarConsultaPaciente,
  exportarDadosLgpdPaciente,
  HumorCheckinRapidoPaciente,
  obterFormularioRespondidoPaciente,
  obterConversaPortalPaciente,
  CanalPreferidoComunicacaoPaciente,
  PortalPacienteApi,
  registrarOuEnfileirarCheckinRapidoPaciente,
  registrarConsentimentoLgpdPaciente,
  registrarSolicitacaoLgpdPaciente,
  marcarMaterialVisualizadoPaciente,
  enviarMensagemPortalPaciente
} from '@/lib/portal-api';
import { ehSessaoEncerrada, EntrarNovamente } from '@/components/portal/entrar-novamente';
import { usePortalPaciente } from '@/components/portal/portal-contexto';
import { AcompanhamentoGestacionalPortal } from '@/components/portal/acompanhamento-gestacional-portal';
import { LinkRestricoesPortal } from '@/components/portal/link-restricoes-portal';
import { parteSobDemanda } from '@/components/ui/parte-sob-demanda';
import { StatusPwaPortal } from '@/components/pwa/status-pwa-portal';
import { assinarOperacoesSincronizadas } from '@/lib/pwa-private-queue';
import { montarEventoCalendario } from '@/lib/evento-calendario';
import { CopiarTexto } from '@/components/portal/copiar-texto';
import { mensagemErro, mensagemErroAcao } from '@/lib/erros-interface';

// Cada uma só baixa na própria tela: quem abre o portal para ver a consulta não espera pelo resto.
const PlanoAlimentarPaciente = parteSobDemanda('o plano', () => import('@/components/portal/plano-alimentar-paciente').then((parte) => parte.PlanoAlimentarPaciente), { compacta: true });
const ReceitasCompartilhadasPortal = parteSobDemanda('as receitas', () => import('@/components/portal/receitas-compartilhadas-portal').then((parte) => parte.ReceitasCompartilhadasPortal), { compacta: true });
const RestricoesPortal = parteSobDemanda('as restrições', () => import('@/components/portal/restricoes-portal').then((parte) => parte.RestricoesPortal), { compacta: true });
const PARTE_DA_SECAO: Partial<Record<SecaoPortal, { adiantar: () => void }>> = {
  plano: PlanoAlimentarPaciente,
  receitas: ReceitasCompartilhadasPortal,
  restricoes: RestricoesPortal
};

interface FormularioPerfilPaciente {
  nome: string;
  email: string;
  whatsapp: string;
  dataNascimento: string;
  prefereEmail: boolean;
  prefereWhatsapp: boolean;
  canalPreferido: CanalPreferidoComunicacaoPaciente;
  horarioInicio: string;
  horarioFim: string;
  timezoneComunicacao: string;
}

interface ItemLinhaTempoPortal {
  id: string;
  tipo: string;
  titulo: string;
  descricao: string;
  data?: string;
}

interface FormularioCheckinRapido {
  humor: HumorCheckinRapidoPaciente;
  adesaoPlano: string;
  sintomas: string;
  observacoes: string;
}

const formularioPerfilVazio: FormularioPerfilPaciente = {
  nome: '',
  email: '',
  whatsapp: '',
  dataNascimento: '',
  prefereEmail: true,
  prefereWhatsapp: true,
  canalPreferido: 'qualquer',
  horarioInicio: '08:00',
  horarioFim: '20:00',
  timezoneComunicacao: 'America/Sao_Paulo'
};

const formularioCheckinInicial: FormularioCheckinRapido = {
  humor: 'bem',
  adesaoPlano: '80',
  sintomas: '',
  observacoes: ''
};

/** Mesmo limite do backend (`dtos-conversa-portal-paciente.ts`). */
const LIMITE_MENSAGEM = 5000;

/** O histórico abre curto; o botão mostra o restante que o servidor já mandou. */
const NOTIFICACOES_INICIAIS = 6;

interface ErroTela {
  mensagem: string;
  sessaoEncerrada: boolean;
  /** Falha de uma leitura automática: não tira o foco de onde a pessoa está. */
  semFoco?: boolean;
}

function descreverErro(erro: unknown, padrao: string): ErroTela {
  return { mensagem: mensagemErroAcao(erro, padrao), sessaoEncerrada: ehSessaoEncerrada(erro) };
}

/** Falha ao abrir ou baixar: nada foi enviado, então não há o que conferir. */
function descreverErroLeitura(erro: unknown, padrao: string): ErroTela {
  return { mensagem: mensagemErro(erro, padrao), sessaoEncerrada: ehSessaoEncerrada(erro) };
}

/** Sem resposta, ou com erro do servidor no meio do caminho, a mensagem pode ter sido gravada. */
function envioSemResposta(erro: unknown): boolean {
  return erro instanceof TypeError || (typeof erro === 'object' && erro !== null && 'status' in erro && Number(erro.status) >= 500);
}

function formatarQuantidade(valor: number) {
  return new Intl.NumberFormat('pt-BR').format(valor);
}

const classeCampo =
  'h-10 rounded-md border border-linha bg-white px-3 text-sm outline-none focus:border-primaria focus:ring-2 focus:ring-primaria-suave';

function formatarDataHora(valor?: string) {
  if (!valor) return 'Sem data';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return 'Sem data';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(data);
}

function rotuloStatus(status: string) {
  const mapa: Record<string, string> = {
    agendada: 'Agendada',
    pendente: 'Pendente',
    em_andamento: 'Em andamento',
    concluida: 'Concluída',
    cancelada: 'Cancelada',
    enviado: 'Disponível',
    visualizado: 'Visualizado',
    respondido: 'Respondido',
    enviado_meta: 'Enviado',
    processando: 'Processando',
    em_fila: 'Em fila',
    falha: 'Falha'
  };
  return mapa[status] ?? status;
}

function rotuloCanalNotificacao(canal: string) {
  const mapa: Record<string, string> = {
    email: 'E-mail',
    whatsapp: 'WhatsApp',
    sms: 'SMS',
    canal_configurado: 'Canal configurado',
    portal: 'Portal do paciente',
    indefinido: 'Canal indefinido'
  };
  return mapa[canal] ?? canal;
}

function ehNotificacaoPendente(status: string) {
  return ['pendente', 'agendada', 'processando', 'em_fila'].includes(status);
}

/** O arquivo leva só "Consulta" e o horário: o calendário do celular pode aparecer na tela bloqueada. */
function baixarEventoCalendario(inicioEm: string, fimEm: string) {
  const endereco = URL.createObjectURL(new Blob([montarEventoCalendario(inicioEm, fimEm)], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = endereco;
  link.download = 'consulta.ics';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
}

function rotuloPrioridade(prioridade: string) {
  const mapa: Record<string, string> = {
    baixa: 'Baixa',
    media: 'Média',
    alta: 'Alta'
  };
  return mapa[prioridade] ?? prioridade;
}

/**
 * Fase 257, Incremento 3: decisao de produto (2026-09-10). Apenas `meta` e
 * `tarefa` sao acoes discretas conclusiveis pelo paciente; `checkin` tem
 * fluxo proprio de registro e `orientacao` e informativa. Espelha
 * CATEGORIAS_TAREFA_CONCLUIVEIS_PELO_PACIENTE no backend.
 */
const CATEGORIAS_TAREFA_CONCLUIVEIS_PELO_PACIENTE = ['meta', 'tarefa'];

function rotuloCategoriaTarefa(categoria: string) {
  const mapa: Record<string, string> = {
    meta: 'Meta',
    tarefa: 'Tarefa',
    checkin: 'Check-in',
    orientacao: 'Orientação'
  };
  return mapa[categoria] ?? categoria;
}

function rotuloTipoMaterial(tipo: string) {
  const mapa: Record<string, string> = {
    link: 'Link',
    pdf_url: 'PDF',
    orientacao: 'Orientação'
  };
  return mapa[tipo] ?? tipo;
}

function rotuloHumor(humor: string) {
  const mapa: Record<string, string> = {
    muito_bem: 'Muito bem',
    bem: 'Bem',
    neutro: 'Neutro',
    mal: 'Mal',
    muito_mal: 'Muito mal'
  };
  return mapa[humor] ?? humor;
}

function rotuloConsentimento(tipo: string) {
  const mapa: Record<string, string> = {
    primeiro_acesso_paciente: 'Primeiro acesso',
    portal_paciente_lgpd: 'Portal do paciente',
    termos_uso: 'Termos de uso',
    politica_privacidade: 'Política de privacidade',
    consentimento_lgpd: 'Consentimento LGPD'
  };
  return mapa[tipo] ?? tipo;
}

function rotuloTipoSolicitacaoLgpd(tipo: string) {
  const mapa: Record<string, string> = {
    retificacao: 'Retificação de dados',
    exclusao: 'Exclusão de dados'
  };
  return mapa[tipo] ?? tipo;
}

function rotuloStatusSolicitacaoLgpd(status: string) {
  const mapa: Record<string, string> = {
    recebida: 'Recebida',
    em_tratamento: 'Em tratamento',
    concluida: 'Concluída',
    indeferida: 'Indeferida'
  };
  return mapa[status] ?? status;
}

function formatarValor(valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return 'Sem resposta';
  if (Array.isArray(valor)) return valor.length ? valor.map(formatarValor).join(', ') : 'Sem resposta';
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (typeof valor === 'number') return new Intl.NumberFormat('pt-BR').format(valor);
  if (typeof valor === 'string') return valor;
  return JSON.stringify(valor);
}

function montarFormularioPerfil(portal: PortalPacienteApi): FormularioPerfilPaciente {
  return {
    nome: portal.paciente.nome ?? '',
    email: portal.perfil.email ?? (portal.perfil.contato?.includes('@') ? portal.perfil.contato : ''),
    whatsapp: portal.perfil.whatsapp ?? (portal.perfil.contato?.includes('@') ? '' : portal.perfil.contato ?? ''),
    dataNascimento: portal.perfil.dataNascimento ?? '',
    prefereEmail: portal.perfil.preferenciasContato?.email ?? true,
    prefereWhatsapp: portal.perfil.preferenciasContato?.whatsapp ?? true,
    canalPreferido: portal.perfil.preferenciasContato?.canalPreferido ?? 'qualquer',
    horarioInicio: portal.perfil.preferenciasContato?.horarioPermitido?.inicio ?? '08:00',
    horarioFim: portal.perfil.preferenciasContato?.horarioPermitido?.fim ?? '20:00',
    timezoneComunicacao: portal.perfil.preferenciasContato?.horarioPermitido?.timezone ?? 'America/Sao_Paulo'
  };
}

function versaoDocumentoLegal(portal: PortalPacienteApi, tipo: string): string {
  return portal.lgpd.documentosLegais?.find((documento) => documento.tipo === tipo)?.versao ?? portal.lgpd.versaoAtual;
}

function timestampLinhaTempo(valor?: string) {
  if (!valor) return 0;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? 0 : data.getTime();
}

function montarLinhaTempoPortal(portal: PortalPacienteApi): ItemLinhaTempoPortal[] {
  const tarefas = portal.tarefasAcompanhamento ?? [];
  const materiais = portal.materiaisDisponiveis ?? [];
  const diarios = portal.diariosRecentes ?? [];
  const itens: ItemLinhaTempoPortal[] = [
    ...portal.consultasProximas.map((consulta) => ({
      id: `consulta-${consulta.id}`,
      tipo: 'Agenda',
      titulo: consulta.titulo,
      descricao: `${rotuloStatus(consulta.status)}${consulta.local ? ` - ${consulta.local}` : ''}`,
      data: consulta.inicioEm
    })),
    ...portal.formulariosPendentes.map((formulario) => ({
      id: `formulario-pendente-${formulario.envioId}`,
      tipo: 'Formulário pendente',
      titulo: formulario.titulo,
      descricao: `${rotuloStatus(formulario.status)} - responder até ${formatarDataHora(formulario.expiraEm)}`,
      data: formulario.expiraEm
    })),
    ...portal.formulariosRespondidos.map((formulario) => ({
      id: `formulario-respondido-${formulario.respostaId}`,
      tipo: 'Formulário respondido',
      titulo: formulario.titulo,
      descricao: rotuloStatus(formulario.status),
      data: formulario.finalizadoEm ?? formulario.respondidoEm
    })),
    ...portal.mensagensRecentes.map((mensagem) => ({
      id: `mensagem-${mensagem.id}`,
      tipo: 'Mensagem',
      titulo: mensagem.titulo,
      descricao: mensagem.texto || 'Mensagem registrada no acompanhamento.',
      data: mensagem.enviadoEm ?? mensagem.criadoEm
    })),
    ...tarefas.map((tarefa) => ({
      id: `tarefa-${tarefa.id}`,
      tipo: 'Tarefa',
      titulo: tarefa.titulo,
      descricao: `${rotuloStatus(tarefa.status)} - ${rotuloCategoriaTarefa(tarefa.categoria)}`,
      data: tarefa.vencimentoEm ?? tarefa.atualizadoEm
    })),
    ...materiais.map((material) => ({
      id: `material-${material.id}`,
      tipo: 'Material',
      titulo: material.titulo,
      descricao: material.resumo || material.observacao || rotuloTipoMaterial(material.tipo),
      data: material.enviadoEm ?? material.criadoEm
    })),
    ...diarios.map((diario) => ({
      id: `diario-${diario.id}`,
      tipo: 'Registro de hábitos',
      titulo: `Humor ${rotuloHumor(diario.humor)}`,
      descricao: `Adesão ${diario.adesaoPlano}%${diario.sintomas ? ` - ${diario.sintomas}` : ''}`,
      data: diario.registradoEm
    })),
    ...portal.lgpd.consentimentos.map((consentimento) => ({
      id: `lgpd-${consentimento.id}`,
      tipo: 'Privacidade',
      titulo: rotuloConsentimento(consentimento.tipo),
      descricao: `Versão ${consentimento.versao}`,
      data: consentimento.aceitoEm
    }))
  ];

  return itens
    .sort((a, b) => timestampLinhaTempo(b.data) - timestampLinhaTempo(a.data))
    .slice(0, 8);
}

function atualizarPortalComCheckin(
  portal: PortalPacienteApi | null,
  checkin: CheckinRapidoPacienteApi
): PortalPacienteApi | null {
  if (!portal) return portal;
  const diariosRecentes = [checkin, ...(portal.diariosRecentes ?? []).filter((item) => item.id !== checkin.id)].slice(0, 5);

  return {
    ...portal,
    paciente: { ...portal.paciente, ultimoCheckinEm: checkin.registradoEm },
    perfil: { ...portal.perfil, ultimoCheckinEm: checkin.registradoEm },
    resumo: {
      ...portal.resumo,
      checkinsRecentes: diariosRecentes.length
    },
    diariosRecentes
  };
}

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

type ProximaAcao =
  | { tipo: 'formulario'; formulario: PortalPacienteApi['formulariosPendentes'][number] }
  | { tipo: 'tarefa'; tarefa: NonNullable<PortalPacienteApi['tarefasAcompanhamento']>[number] };

function selecionarProximaAcao(portal: PortalPacienteApi): ProximaAcao | null {
  const tarefasPendentes = (portal.tarefasAcompanhamento ?? []).filter((tarefa) => tarefa.status !== 'concluida');

  const candidatos: { prazo: number | null; ordem: number; acao: ProximaAcao }[] = [
    ...portal.formulariosPendentes.map((formulario, indice) => ({
      prazo: formulario.expiraEm ? new Date(formulario.expiraEm).getTime() : null,
      ordem: indice,
      acao: { tipo: 'formulario' as const, formulario }
    })),
    ...tarefasPendentes.map((tarefa, indice) => ({
      prazo: tarefa.vencimentoEm ? new Date(tarefa.vencimentoEm).getTime() : null,
      ordem: 1000 + indice,
      acao: { tipo: 'tarefa' as const, tarefa }
    }))
  ];

  if (!candidatos.length) return null;

  const comPrazo = candidatos.filter((candidato) => candidato.prazo !== null);
  if (comPrazo.length) {
    comPrazo.sort((a, b) => (a.prazo as number) - (b.prazo as number));
    return comPrazo[0].acao;
  }

  candidatos.sort((a, b) => a.ordem - b.ordem);
  return candidatos[0].acao;
}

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

type SecaoPortal = 'inicio' | 'agenda' | 'checkins' | 'plano' | 'receitas' | 'formularios' | 'mensagens' | 'perfil' | 'privacidade' | 'mais' | 'restricoes';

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
            {secao === 'inicio' ? <AcompanhamentoGestacionalPortal/> : null}
            {secao === 'receitas' ? (
              <section aria-label="Receitas compartilhadas" className="scroll-mt-4">
                <ReceitasCompartilhadasPortal />
              </section>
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
            <section id="resumo" className={secao === 'inicio' ? 'scroll-mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))]' : 'hidden'}>
              <div className="self-center">
                <p className="text-sm text-texto-suave">Olá, {portal.paciente.nome}</p>
                <h2 className="mt-1 text-2xl font-semibold text-tinta">Seu acompanhamento hoje</h2>
                <p className="mt-2 text-sm text-texto-suave">Situação {rotuloStatus(portal.paciente.statusAdesao)}</p>
              </div>

              <Cartao className="grid gap-3 p-4">
                <div>
                  <h3 className="text-sm font-semibold text-tinta">Próxima ação</h3>
                  {proximaAcao?.tipo === 'formulario' ? (
                    <>
                      <p className="mt-2 text-sm font-medium text-tinta">{proximaAcao.formulario.titulo}</p>
                      <p className="mt-1 text-xs text-texto-suave">Responda até {formatarDataHora(proximaAcao.formulario.expiraEm)}</p>
                    </>
                  ) : proximaAcao?.tipo === 'tarefa' ? (
                    <>
                      <p className="mt-2 text-sm font-medium text-tinta">{proximaAcao.tarefa.titulo}</p>
                      <p className="mt-1 text-xs text-texto-suave">Vencimento {formatarDataHora(proximaAcao.tarefa.vencimentoEm)}</p>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-texto-suave">Nenhuma ação pendente agora.</p>
                  )}
                </div>
                {proximaAcao?.tipo === 'formulario' ? (
                  <a
                    href={proximaAcao.formulario.linkFormulario}
                    className={classesBotao({ variante: 'primario' })}
                  >
                    Responder agora
                  </a>
                ) : proximaAcao?.tipo === 'tarefa' ? (
                  <Link href="/portal/plano" className={classesBotao({ variante: 'primario' })}>
                    Ver no plano
                  </Link>
                ) : null}
              </Cartao>

              <Cartao className="grid gap-3 p-4">
                <div>
                  <h3 className="text-sm font-semibold text-tinta">Próxima consulta</h3>
                  {portal.consultasProximas[0] ? (
                    <>
                      <p className="mt-2 text-sm font-medium text-tinta">{portal.consultasProximas[0].titulo}</p>
                      <p className="mt-1 text-xs text-texto-suave">{formatarDataHora(portal.consultasProximas[0].inicioEm)}</p>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-texto-suave">Nenhuma consulta futura agendada.</p>
                  )}
                </div>
                {portal.consultasProximas[0]?.googleEventHtmlLink ? (
                  <a
                    href={portal.consultasProximas[0].googleEventHtmlLink}
                    className={classesBotao()}
                  >
                    Abrir agenda
                  </a>
                ) : null}
              </Cartao>

              <Cartao className="grid gap-3 p-4">
                <div>
                  <h3 className="text-sm font-semibold text-tinta">Plano em andamento</h3>
                  <p className="mt-2 text-sm font-medium text-tinta">
                    {portal.resumo.tarefasPendentes ?? tarefasAcompanhamento.length} tarefas e {portal.resumo.materiaisDisponiveis ?? materiaisDisponiveis.length} materiais
                  </p>
                  <p className="mt-1 text-xs text-texto-suave">Revise seu plano para manter o acompanhamento em dia.</p>
                </div>
                <Link
                  href="/portal/plano"
                  className={classesBotao()}
                >
                  Ver plano
                </Link>
              </Cartao>
            </section>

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

            <section id="checkin-rapido" className={secao === 'checkins' ? 'scroll-mt-4 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]' : 'hidden'}>
              <Cartao>
                <CartaoCabecalho>
                  <CartaoTitulo icone={<SmilePlus className="h-4 w-4" />}>Registro de hábitos</CartaoTitulo>
                </CartaoCabecalho>
                <form onSubmit={enviarCheckinRapido} className="grid gap-3 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1 text-xs font-medium text-texto-suave">
                      Humor de hoje
                      <select
                        className={classeCampo}
                        value={formularioCheckin.humor}
                        onChange={(evento) =>
                          setFormularioCheckin((atual) => ({
                            ...atual,
                            humor: evento.target.value as HumorCheckinRapidoPaciente
                          }))
                        }
                      >
                        <option value="muito_bem">Muito bem</option>
                        <option value="bem">Bem</option>
                        <option value="neutro">Neutro</option>
                        <option value="mal">Mal</option>
                        <option value="muito_mal">Muito mal</option>
                      </select>
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-texto-suave">
                      Adesão ao plano
                      <input
                        type="number"
                        min={0}
                        max={100}
                        className={classeCampo}
                        value={formularioCheckin.adesaoPlano}
                        onChange={(evento) => setFormularioCheckin((atual) => ({ ...atual, adesaoPlano: evento.target.value }))}
                      />
                    </label>
                  </div>
                  <label className="grid gap-1 text-xs font-medium text-texto-suave">
                    Sintomas ou sinais
                    <input
                      className={classeCampo}
                      value={formularioCheckin.sintomas}
                      onChange={(evento) => setFormularioCheckin((atual) => ({ ...atual, sintomas: evento.target.value }))}
                      maxLength={500}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium text-texto-suave">
                    Observações do dia
                    <textarea
                      className="min-h-24 rounded-md border border-linha bg-white px-3 py-2 text-sm outline-none focus:border-primaria focus:ring-2 focus:ring-primaria-suave"
                      value={formularioCheckin.observacoes}
                      onChange={(evento) => setFormularioCheckin((atual) => ({ ...atual, observacoes: evento.target.value }))}
                      maxLength={1000}
                    />
                  </label>
                  <div className="flex justify-end border-t border-linha pt-3">
                    <Botao ref={botaoCheckinRef} type="submit" variante="primario" disabled={salvandoCheckin}>
                      <Save className="h-4 w-4" />
                      {salvandoCheckin ? 'Registrando' : 'Registrar hábitos'}
                    </Botao>
                  </div>
                </form>
              </Cartao>

              <Cartao>
                <CartaoCabecalho>
                  <CartaoTitulo icone={<Clock3 className="h-4 w-4" />}>Diário recente</CartaoTitulo>
                </CartaoCabecalho>
                <CartaoConteudo>
                  {diariosRecentes.length ? (
                    diariosRecentes.map((diario) => (
                      <article key={diario.id} className="rounded-md border border-linha bg-superficie p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold">Humor {rotuloHumor(diario.humor)}</p>
                            <p className="mt-1 text-xs text-texto-suave">{formatarDataHora(diario.registradoEm)}</p>
                          </div>
                          <Etiqueta>Adesão {diario.adesaoPlano}%</Etiqueta>
                        </div>
                        {diario.sintomas ? <p className="mt-3 break-words text-sm text-texto-suave">{diario.sintomas}</p> : null}
                        {diario.observacoes ? <p className="mt-2 break-words text-sm text-texto-forte">{diario.observacoes}</p> : null}
                        <p className="mt-2 text-xs text-texto-suave">{diario.revisadoEm
                          ? `Visto pela equipe em ${formatarDataHora(diario.revisadoEm)}. A avaliação clínica acontece no atendimento.`
                          : 'Aguardando revisão pela equipe.'}</p>
                      </article>
                    ))
                  ) : (
                    <p className="text-sm text-texto-suave">Nenhum registro de hábitos ainda.</p>
                  )}
                </CartaoConteudo>
              </Cartao>
            </section>

            <section id="plano" className={secao === 'plano' ? 'scroll-mt-4 grid gap-4' : 'hidden'}>
              {secao === 'plano' ? <PlanoAlimentarPaciente key={portal.paciente.id} plano={portal.planoAlimentar} usarLista habilitado /> : null}

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] print:hidden">
              <Cartao>
                <CartaoCabecalho>
                  <CartaoTitulo icone={<Target className="h-4 w-4" />}>Plano de acompanhamento</CartaoTitulo>
                </CartaoCabecalho>
                <CartaoConteudo>
                  {tarefasAcompanhamento.length ? (
                    tarefasAcompanhamento.map((tarefa) => (
                      <article key={tarefa.id} className="rounded-md border border-linha bg-superficie p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold">{tarefa.titulo}</p>
                            <p className="mt-1 text-xs text-texto-suave">
                              {rotuloCategoriaTarefa(tarefa.categoria)} - vencimento {formatarDataHora(tarefa.vencimentoEm)}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-2">
                            <Etiqueta>{rotuloStatus(tarefa.status)}</Etiqueta>
                            <Etiqueta>{rotuloPrioridade(tarefa.prioridade)}</Etiqueta>
                          </div>
                        </div>
                        {tarefa.descricao ? <p className="mt-3 break-words text-sm text-texto-suave">{tarefa.descricao}</p> : null}
                        {CATEGORIAS_TAREFA_CONCLUIVEIS_PELO_PACIENTE.includes(tarefa.categoria) ? (
                          <div className="mt-3">
                            <Botao
                              type="button"
                              tamanho="sm"
                              disabled={concluindoTarefaId === tarefa.id}
                              onClick={() => setTarefaParaConcluir(tarefa.id)}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {concluindoTarefaId === tarefa.id ? 'Concluindo' : 'Marcar como concluída'}
                            </Botao>
                          </div>
                        ) : null}
                      </article>
                    ))
                  ) : (
                    <p className="text-sm text-texto-suave">Nenhuma tarefa ativa no plano.</p>
                  )}
                </CartaoConteudo>
              </Cartao>

              <Cartao>
                <CartaoCabecalho>
                  <CartaoTitulo icone={<BookOpen className="h-4 w-4" />}>Materiais do plano</CartaoTitulo>
                </CartaoCabecalho>
                <CartaoConteudo>
                  {materiaisDisponiveis.length ? (
                    materiaisDisponiveis.map((material) => (
                      <article key={material.id} className="rounded-md border border-linha bg-superficie p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold">{material.titulo}</p>
                            <p className="mt-1 text-xs text-texto-suave">
                              {rotuloTipoMaterial(material.tipo)}
                              {material.categoria ? ` - ${material.categoria}` : ''}
                            </p>
                          </div>
                          <Etiqueta>{rotuloStatus(material.status)}</Etiqueta>
                        </div>
                        {material.resumo ? <p className="mt-3 break-words text-sm text-texto-suave">{material.resumo}</p> : null}
                        {material.observacao ? <p className="mt-2 break-words text-xs text-texto-suave">{material.observacao}</p> : null}
                        {material.conteudo ? <p className="mt-3 line-clamp-4 break-words text-sm text-texto-forte">{material.conteudo}</p> : null}
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {material.url ? (
                            <a
                              href={material.url}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Abrir material: ${material.titulo}`}
                              className={classesBotao({ tamanho: 'sm', className: 'max-w-full' })}
                            >
                              <ExternalLink className="h-4 w-4 shrink-0" />
                              <span className="truncate">Abrir material</span>
                            </a>
                          ) : null}
                          {material.visualizadoEm ? (
                            <p className="text-xs text-texto-suave">Lido em {formatarDataHora(material.visualizadoEm)}</p>
                          ) : (
                            <Botao
                              type="button"
                              tamanho="sm"
                              disabled={marcandoMaterialId === material.id}
                              onClick={() => void marcarMaterialVisualizado(material.id)}
                            >
                              {marcandoMaterialId === material.id ? 'Marcando' : 'Marcar como lido'}
                            </Botao>
                          )}
                        </div>
                      </article>
                    ))
                  ) : (
                    <p className="text-sm text-texto-suave">Nenhum material disponível no plano.</p>
                  )}
                </CartaoConteudo>
              </Cartao>
              </div>
            </section>

            <Cartao id="notificacoes" className={secao === 'mensagens' ? 'scroll-mt-4' : 'hidden'}>
              <CartaoCabecalho>
                <div className="flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-texto-suave" />
                  <h2 className="text-sm font-semibold">Notificações do paciente</h2>
                </div>
                <span className="rounded-full border border-linha bg-superficie px-2 py-1 text-xs font-semibold text-texto-suave">
                  {portal.resumo.notificacoesHistorico ?? notificacoesPaciente.length} no histórico
                </span>
              </CartaoCabecalho>
              <CartaoConteudo className="grid gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
                <div className="grid gap-3">
                  <div>
                    <p className="text-sm font-semibold">Pendentes</p>
                    <p className="mt-1 text-xs text-texto-suave">Mensagens ainda aguardando envio ou processamento.</p>
                  </div>
                  {notificacoesPendentes.length ? (
                    notificacoesPendentes.map((notificacao) => (
                      <article key={notificacao.id} className="rounded-md border border-linha bg-alerta-suave p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold">{notificacao.titulo}</p>
                            <p className="mt-1 text-xs text-texto-suave">{rotuloCanalNotificacao(notificacao.canal)}</p>
                          </div>
                          <Etiqueta>{rotuloStatus(notificacao.status)}</Etiqueta>
                        </div>
                        <p className="mt-3 line-clamp-3 break-words text-sm text-texto-suave">
                          {notificacao.texto || 'Notificação registrada no acompanhamento.'}
                        </p>
                        <p className="mt-3 text-xs text-texto-suave">
                          {notificacao.agendadoPara ? `Agendada para ${formatarDataHora(notificacao.agendadoPara)}` : `Criada em ${formatarDataHora(notificacao.criadoEm)}`}
                        </p>
                      </article>
                    ))
                  ) : (
                    <p className="rounded-md border border-linha bg-superficie p-3 text-sm text-texto-suave">Nenhuma notificação pendente.</p>
                  )}
                </div>

                <div className="grid gap-3">
                  <div>
                    <p className="text-sm font-semibold">Histórico</p>
                    <p className="mt-1 text-xs text-texto-suave">Últimas notificações registradas para este paciente.</p>
                  </div>
                  {notificacoesPaciente.length ? (
                    notificacoesPaciente.slice(0, verTodasNotificacoes ? undefined : NOTIFICACOES_INICIAIS).map((notificacao) => (
                      <article key={notificacao.id} className="rounded-md border border-linha bg-superficie p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold">{notificacao.titulo}</p>
                            <p className="mt-1 text-xs text-texto-suave">{rotuloCanalNotificacao(notificacao.canal)}</p>
                          </div>
                          <Etiqueta>{rotuloStatus(notificacao.status)}</Etiqueta>
                        </div>
                        <p className="mt-2 line-clamp-2 break-words text-sm text-texto-suave">
                          {notificacao.texto || 'Notificação registrada no acompanhamento.'}
                        </p>
                        {(notificacao.evento === 'plano_publicado_portal' || notificacao.evento === 'lembrete_plano_portal') && portal.planoAlimentar ? (
                          <Link href="/portal/plano" className="mt-3 inline-flex text-sm font-medium text-primario underline">
                            Consultar plano alimentar
                          </Link>
                        ) : null}
                        {notificacao.evento === 'material_nao_visualizado_portal' ? (
                          <Link href="/portal" className="mt-3 inline-flex text-sm font-medium text-primario underline">
                            Acessar materiais no portal
                          </Link>
                        ) : null}
                        {notificacao.evento === 'lembrete_tarefa_portal' ? (
                          <Link href="/portal/plano" className="mt-3 inline-flex text-sm font-medium text-primario underline">
                            Consultar tarefas
                          </Link>
                        ) : null}
                        <dl className="mt-3 grid gap-2 text-xs text-texto-suave sm:grid-cols-2">
                          <div>
                            <dt className="font-medium text-texto-forte">Criada em</dt>
                            <dd>{formatarDataHora(notificacao.criadoEm)}</dd>
                          </div>
                          <div>
                            <dt className="font-medium text-texto-forte">Enviada em</dt>
                            <dd>{formatarDataHora(notificacao.enviadoEm ?? notificacao.agendadoPara)}</dd>
                          </div>
                        </dl>
                        {notificacao.erro ? <p className="mt-3 break-words text-xs text-perigo">{notificacao.erro}</p> : null}
                      </article>
                    ))
                  ) : (
                    <p className="rounded-md border border-linha bg-superficie p-3 text-sm text-texto-suave">Nenhuma notificação registrada.</p>
                  )}
                  {notificacoesPaciente.length > NOTIFICACOES_INICIAIS ? (
                    <Botao type="button" aria-expanded={verTodasNotificacoes} onClick={() => setVerTodasNotificacoes((atual) => !atual)}>
                      {verTodasNotificacoes ? 'Mostrar menos notificações' : `Ver todas as ${notificacoesPaciente.length} notificações`}
                    </Botao>
                  ) : null}
                </div>
              </CartaoConteudo>
            </Cartao>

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
                </CartaoConteudo>
              </Cartao>
            ) : null}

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
                <Cartao id="perfil" className={secao === 'perfil' ? 'scroll-mt-4' : 'hidden'}>
                  <CartaoCabecalho>
                    <CartaoTitulo icone={<UserRound className="h-4 w-4" />}>Meu perfil</CartaoTitulo>
                  </CartaoCabecalho>
                  <form onSubmit={salvarPerfil} className="grid gap-3 p-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="grid gap-1 text-xs font-medium text-texto-suave">
                        Nome
                        <input
                          className={classeCampo}
                          value={formularioPerfil.nome}
                          onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, nome: evento.target.value }))}
                          maxLength={180}
                        />
                      </label>
                      <label className="grid gap-1 text-xs font-medium text-texto-suave">
                        Nascimento
                        <input
                          type="date"
                          className={classeCampo}
                          value={formularioPerfil.dataNascimento}
                          onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, dataNascimento: evento.target.value }))}
                        />
                      </label>
                      <label className="grid gap-1 text-xs font-medium text-texto-suave">
                        E-mail
                        <input
                          type="email"
                          className={classeCampo}
                          value={formularioPerfil.email}
                          onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, email: evento.target.value }))}
                          maxLength={180}
                        />
                      </label>
                      <label className="grid gap-1 text-xs font-medium text-texto-suave">
                        WhatsApp
                        <input
                          className={classeCampo}
                          value={formularioPerfil.whatsapp}
                          onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, whatsapp: evento.target.value }))}
                          maxLength={30}
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <label className="inline-flex items-center gap-2 rounded-md border border-linha bg-superficie px-3 py-2 text-sm font-medium">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-primaria"
                          checked={formularioPerfil.prefereEmail}
                          onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, prefereEmail: evento.target.checked }))}
                        />
                        Receber e-mail
                      </label>
                      <label className="inline-flex items-center gap-2 rounded-md border border-linha bg-superficie px-3 py-2 text-sm font-medium">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-primaria"
                          checked={formularioPerfil.prefereWhatsapp}
                          onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, prefereWhatsapp: evento.target.checked }))}
                        />
                        Receber WhatsApp
                      </label>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px_120px]">
                      <label className="grid gap-1 text-xs font-medium text-texto-suave">
                        Canal preferido
                        <select
                          className={classeCampo}
                          value={formularioPerfil.canalPreferido}
                          onChange={(evento) =>
                            setFormularioPerfil((atual) => ({
                              ...atual,
                              canalPreferido: evento.target.value as CanalPreferidoComunicacaoPaciente
                            }))
                          }
                        >
                          <option value="qualquer">Qualquer canal</option>
                          <option value="email">E-mail</option>
                          <option value="whatsapp">WhatsApp</option>
                        </select>
                      </label>
                      <label className="grid gap-1 text-xs font-medium text-texto-suave">
                        Início
                        <input
                          type="time"
                          className={classeCampo}
                          value={formularioPerfil.horarioInicio}
                          onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, horarioInicio: evento.target.value }))}
                        />
                      </label>
                      <label className="grid gap-1 text-xs font-medium text-texto-suave">
                        Fim
                        <input
                          type="time"
                          className={classeCampo}
                          value={formularioPerfil.horarioFim}
                          onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, horarioFim: evento.target.value }))}
                        />
                      </label>
                    </div>
                    <label className="grid gap-1 text-xs font-medium text-texto-suave sm:max-w-xs">
                      Fuso horário
                      <input
                        className={classeCampo}
                        value={formularioPerfil.timezoneComunicacao}
                        onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, timezoneComunicacao: evento.target.value }))}
                        maxLength={80}
                      />
                    </label>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-3">
                      <div className="text-xs text-texto-suave">
                        Último registro de hábitos {formatarDataHora(portal.perfil.ultimoCheckinEm)} - status {rotuloStatus(portal.paciente.statusAdesao)}
                      </div>
                      <Botao type="submit" variante="primario" disabled={salvandoPerfil}>
                        <Save className="h-4 w-4" />
                        {salvandoPerfil ? 'Salvando' : 'Salvar perfil'}
                      </Botao>
                    </div>
                  </form>
                </Cartao>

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

                <Cartao className={secao === 'agenda' ? undefined : 'hidden'}>
                  <CartaoCabecalho>
                    <CartaoTitulo icone={<CalendarDays className="h-4 w-4" />}>Próximas consultas</CartaoTitulo>
                  </CartaoCabecalho>
                  <CartaoConteudo>
                    {portal.consultasProximas.length ? (
                      portal.consultasProximas.map((consulta) => (
                        <article key={consulta.id} className="rounded-md border border-linha bg-superficie p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold">{consulta.titulo}</p>
                              <p className="text-xs text-texto-suave">{formatarDataHora(consulta.inicioEm)}</p>
                            </div>
                            <Etiqueta>{rotuloStatus(consulta.status)}</Etiqueta>
                          </div>
                          {consulta.modalidade === 'online' ? (
                            <p className="mt-2 text-sm text-texto-suave">
                              Consulta online.{' '}
                              {consulta.linkTeleconsulta
                                ? 'A sala já está aberta.'
                                : 'O link para entrar aparece aqui 1 hora antes do horário.'}
                            </p>
                          ) : consulta.local ? (
                            <p className="mt-2 text-sm text-texto-suave">{consulta.local}</p>
                          ) : null}
                          <div className="mt-3 flex flex-wrap items-center gap-3">
                            {consulta.linkTeleconsulta ? (
                              <a
                                className={classesBotao({ variante: 'primario' })}
                                href={consulta.linkTeleconsulta}
                                target="_blank"
                                rel="noreferrer noopener"
                              >
                                Entrar na consulta
                              </a>
                            ) : null}
                            {consulta.googleEventHtmlLink ? (
                              <a className="inline-flex text-sm font-semibold text-primaria" href={consulta.googleEventHtmlLink}>
                                Abrir no Google Agenda
                              </a>
                            ) : null}
                            {consulta.status === 'agendada' || consulta.status === 'reagendada' ? (
                              <Botao type="button" onClick={() => baixarEventoCalendario(consulta.inicioEm, consulta.fimEm)}>
                                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                                Adicionar ao calendário
                              </Botao>
                            ) : null}
                            {consulta.status === 'agendada' ? (
                              <Botao
                                type="button"
                                variante="perigo"
                                disabled={desmarcandoConsultaId === consulta.id}
                                onClick={() => setConsultaParaDesmarcar(consulta.id)}
                              >
                                {desmarcandoConsultaId === consulta.id ? 'Desmarcando' : 'Desmarcar'}
                              </Botao>
                            ) : null}
                          </div>
                        </article>
                      ))
                    ) : (
                      <p className="text-sm text-texto-suave">Nenhuma consulta futura agendada.</p>
                    )}
                  </CartaoConteudo>
                </Cartao>
              </div>

              <Cartao id="mensagens" className={secao === 'mensagens' ? 'scroll-mt-4' : 'hidden'}>
                <CartaoCabecalho>
                  <CartaoTitulo icone={<MessageCircle className="h-4 w-4" />}>Conversa com a clínica</CartaoTitulo>
                </CartaoCabecalho>
                <CartaoConteudo>
                  <section aria-label="Conversa segura com a clínica" className="mb-5 grid gap-3">
                    <p className="text-sm text-texto-suave">Envie uma mensagem pelo portal seguro. A equipe responderá por aqui.</p>
                    {carregandoConversa ? <p role="status" className="text-sm text-texto-suave">Carregando conversa…</p> : null}
                    {conversaPortal ? (
                      <div aria-live="polite" className="grid max-h-96 gap-2 overflow-y-auto rounded-md border border-linha bg-superficie p-3">
                        {conversaPortal.mensagens.map((mensagem) => (
                          <article key={mensagem.id} className={`max-w-[90%] rounded-md border border-linha bg-white p-3 ${mensagem.autor === 'paciente' ? 'ml-auto' : ''}`}>
                            <p className="text-xs font-semibold">{mensagem.autor === 'paciente' ? 'Você' : 'Equipe da clínica'}</p>
                            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{mensagem.texto}</p>
                            <time className="mt-2 block text-xs text-texto-suave" dateTime={mensagem.criadoEm}>{formatarDataHora(mensagem.criadoEm)}</time>
                          </article>
                        ))}
                      </div>
                    ) : null}
                    {conversaPortal?.status === 'aguardando_clinica' ? (
                      <p className="rounded-md border border-alerta-borda bg-alerta-suave p-3 text-sm">Sua mensagem está aguardando a resposta da clínica.</p>
                    ) : null}
                    <form onSubmit={enviarTextoConversa} className="grid gap-2">
                      <label htmlFor="mensagem-portal-paciente" className="text-sm font-semibold">Nova mensagem</label>
                      <textarea
                        id="mensagem-portal-paciente"
                        className={`${classeCampo} min-h-24 py-2`}
                        maxLength={LIMITE_MENSAGEM}
                        required
                        aria-describedby="contador-mensagem-portal"
                        value={textoConversa}
                        onChange={(evento) => setTextoConversa(evento.target.value)}
                      />
                      <p id="contador-mensagem-portal" className="text-xs text-texto-suave">
                        {formatarQuantidade(textoConversa.length)} de {formatarQuantidade(LIMITE_MENSAGEM)} caracteres
                      </p>
                      {/* Só o limite é anunciado: ler o contador a cada letra atrapalharia quem usa leitor de tela. */}
                      <p role="status" className="text-sm text-alerta-forte">
                        {textoConversa.length >= LIMITE_MENSAGEM ? 'Você chegou ao limite. Se colou um texto maior, o final ficou de fora.' : ''}
                      </p>
                      {envioFalhou && textoConversa.trim() ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {envioFalhou.incerto ? (
                            <Botao type="button" variante="secundario" carregando={conferindoEnvio} onClick={() => void conferirEnvio()}>
                              <RefreshCcw size={16} aria-hidden="true" />Ver se a mensagem chegou
                            </Botao>
                          ) : null}
                          <CopiarTexto texto={textoConversa} rotulo="Copiar mensagem" />
                        </div>
                      ) : null}
                      <div className="flex justify-end">
                        <Botao type="submit" disabled={enviandoConversa || conferindoEnvio || !textoConversa.trim()}>
                          <Send className="mr-2 h-4 w-4" />{enviandoConversa ? 'Enviando' : 'Enviar mensagem'}
                        </Botao>
                      </div>
                    </form>
                  </section>
                  {portal.mensagensRecentes.length ? (
                    portal.mensagensRecentes.map((mensagem) => (
                      <article key={mensagem.id} className="rounded-md border border-linha bg-superficie p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className="text-sm font-semibold">{mensagem.titulo}</p>
                          <Etiqueta>{rotuloStatus(mensagem.status)}</Etiqueta>
                        </div>
                        <p className="mt-2 text-sm text-texto-suave">{mensagem.texto || 'Mensagem registrada no acompanhamento.'}</p>
                        <p className="mt-3 text-xs text-texto-suave">{formatarDataHora(mensagem.enviadoEm ?? mensagem.criadoEm)}</p>
                      </article>
                    ))
                  ) : (
                    <p className="text-sm text-texto-suave">Nenhuma mensagem recente.</p>
                  )}
                </CartaoConteudo>
              </Cartao>

              <Cartao id="privacidade" className={secao === 'privacidade' ? 'scroll-mt-4' : 'hidden'}>
                <CartaoCabecalho>
                  <CartaoTitulo icone={<ShieldCheck className="h-4 w-4" />}>Privacidade</CartaoTitulo>
                </CartaoCabecalho>
                <CartaoConteudo>
                  <div className="rounded-md border border-linha bg-superficie p-3">
                    <p className="text-xs text-texto-suave">Versão atual</p>
                    <p className="mt-1 text-sm font-semibold">{portal.lgpd.versaoAtual}</p>
                    <p className="mt-1 text-xs text-texto-suave">Último aceite {formatarDataHora(portal.lgpd.ultimoAceiteEm)}</p>
                  </div>
                  <div
                    id="aceite"
                    ref={caixaAceiteRef}
                    role="group"
                    aria-labelledby="aceite-titulo"
                    tabIndex={-1}
                    className="grid scroll-mt-4 gap-3 rounded-md border border-linha bg-superficie p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-primaria"
                  >
                    <div>
                      <p id="aceite-titulo" className="text-sm font-semibold">Documentos legais</p>
                      <p className="mt-1 text-xs text-texto-suave">Versões obrigatórias aplicáveis ao portal do paciente.</p>
                    </div>
                    <div className="grid gap-2">
                      {(portal.lgpd.documentosLegais ?? []).map((documento) => (
                        <article key={`${documento.tipo}-${documento.versao}`} className="rounded-md border border-linha bg-white p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold">{documento.titulo}</p>
                              <p className="mt-1 text-xs text-texto-suave">Versão {documento.versao}</p>
                            </div>
                            <span className="rounded-full border border-linha bg-superficie px-2 py-1 text-xs font-semibold text-texto-suave">
                              {documento.aceito ? 'Aceito' : 'Pendente'}
                            </span>
                          </div>
                          <p className="mt-2 break-words text-xs text-texto-suave">{documento.resumo}</p>
                          {documento.aceitoEm ? <p className="mt-2 text-xs text-texto-suave">Aceito em {formatarDataHora(documento.aceitoEm)}</p> : null}
                        </article>
                      ))}
                      {!(portal.lgpd.documentosLegais ?? []).length ? (
                        <p className="text-sm text-texto-suave">Nenhum documento legal versionado retornado.</p>
                      ) : null}
                    </div>
                    <Botao type="button" variante="primario" onClick={() => void registrarAceiteLgpd()} disabled={salvandoConsentimento}>
                      <ShieldCheck className="h-4 w-4" />
                      {salvandoConsentimento ? 'Registrando' : 'Registrar aceite'}
                    </Botao>
                  </div>
                  <div className="grid gap-3 rounded-md border border-linha bg-superficie p-3">
                    <div>
                      <p className="text-sm font-semibold">Meus dados</p>
                      <p className="mt-1 text-xs text-texto-suave">Baixe uma cópia do seu perfil, consultas, formulários, mensagens e histórico LGPD.</p>
                    </div>
                    <Botao type="button" onClick={() => void exportarDadosLgpd()} disabled={exportandoLgpd}>
                      <ShieldCheck className="h-4 w-4" />
                      {exportandoLgpd ? 'Gerando' : 'Baixar meus dados'}
                    </Botao>
                  </div>
                  <form onSubmit={enviarSolicitacaoLgpd} className="grid gap-3 rounded-md border border-linha bg-superficie p-3">
                    <div>
                      <p className="text-sm font-semibold">Solicitações LGPD</p>
                      <p className="mt-1 text-xs text-texto-suave">Abra um protocolo para corrigir seus dados ou solicitar exclusão conforme avaliação legal.</p>
                    </div>
                    <label className="grid gap-1 text-xs font-medium text-texto-suave">
                      Tipo de solicitação LGPD
                      <select
                        value={tipoSolicitacaoLgpd}
                        onChange={(evento) => setTipoSolicitacaoLgpd(evento.target.value as 'retificacao' | 'exclusao')}
                        className="h-10 rounded-md border border-linha bg-white px-3 text-sm text-tinta"
                      >
                        <option value="retificacao">Retificação de dados</option>
                        <option value="exclusao">Exclusão de dados</option>
                      </select>
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-texto-suave">
                      Detalhes da solicitação
                      <textarea
                        value={detalhesSolicitacaoLgpd}
                        onChange={(evento) => setDetalhesSolicitacaoLgpd(evento.target.value)}
                        maxLength={1000}
                        className="min-h-24 rounded-md border border-linha bg-white px-3 py-2 text-sm text-tinta"
                      />
                    </label>
                    <Botao type="submit" variante="primario" disabled={solicitandoLgpd}>
                      {solicitandoLgpd ? 'Enviando' : 'Enviar solicitação LGPD'}
                    </Botao>
                  </form>
                  <div className="grid gap-2">
                    <div>
                      <p className="text-sm font-semibold">Meus protocolos LGPD</p>
                      <p className="mt-1 text-xs text-texto-suave">Acompanhe as solicitações abertas pelo portal e o andamento registrado pela equipe.</p>
                    </div>
                    {portal.lgpd.solicitacoes.length ? (
                      portal.lgpd.solicitacoes.map((solicitacao) => (
                        <article key={solicitacao.protocolo} className="rounded-md border border-linha bg-superficie p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold">{solicitacao.protocolo}</p>
                              <p className="mt-1 text-xs text-texto-suave">{rotuloTipoSolicitacaoLgpd(solicitacao.tipo)}</p>
                            </div>
                            <Etiqueta>{rotuloStatusSolicitacaoLgpd(solicitacao.status)}</Etiqueta>
                          </div>
                          {solicitacao.detalhes ? <p className="mt-2 break-words text-sm text-texto-forte">{solicitacao.detalhes}</p> : null}
                          <dl className="mt-3 grid gap-2 text-xs text-texto-suave sm:grid-cols-2">
                            <div>
                              <dt className="font-medium text-texto-forte">Aberto em</dt>
                              <dd>{formatarDataHora(solicitacao.abertoEm)}</dd>
                            </div>
                            <div>
                              <dt className="font-medium text-texto-forte">Atualizado em</dt>
                              <dd>{formatarDataHora(solicitacao.atualizadoEm)}</dd>
                            </div>
                          </dl>
                        </article>
                      ))
                    ) : (
                      <p className="text-sm text-texto-suave">Nenhum protocolo LGPD aberto.</p>
                    )}
                  </div>
                  <div className="grid gap-2">
                    {portal.lgpd.consentimentos.length ? (
                      portal.lgpd.consentimentos.map((consentimento) => (
                        <article key={consentimento.id} className="rounded-md border border-linha bg-superficie p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="text-sm font-semibold">{rotuloConsentimento(consentimento.tipo)}</p>
                            <Etiqueta>{consentimento.versao}</Etiqueta>
                          </div>
                          <p className="mt-2 text-xs text-texto-suave">{formatarDataHora(consentimento.aceitoEm)}</p>
                        </article>
                      ))
                    ) : (
                      <p className="text-sm text-texto-suave">Nenhum consentimento registrado.</p>
                    )}
                  </div>
                </CartaoConteudo>
              </Cartao>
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
