'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, Inbox, Mail, MessageCircle, Plus, RefreshCcw, Reply, Save, Send } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { AreaTexto, Campo, Rotulo, Selecao } from '@/components/ui/campo';
import { AlertaOperacional, BarraCarregamento, EstadoVazio } from '@/components/ui/feedback';
import { Abas } from '@/components/ui/abas';
import { ModalConfirmacao } from '@/components/ui/modal';
import { obterSessao } from '@/lib/auth-api';
import { INTERVALO_ATUALIZACAO_PAINEL_MS, useAtualizacaoPeriodica } from '@/lib/hooks';
import {
  CanalNotificacaoApi,
  ErroApiComunicacoes,
  MensagemNotificacaoApi,
  TemplateMensagemApi,
  TipoCanalNotificacao,
  associarContatoWhatsapp,
  carregarBootstrapComunicacoes,
  criarCanal,
  criarTemplate,
  atualizarTemplate,
  instalarTemplatesIniciais,
  listarTemplates,
  dispararMensagem,
  registrarNotaWhatsapp
} from '@/lib/comunicacoes-api';
import { PacienteResumo, ProfissionalResumo, RespostaPaginada } from '@/lib/cadastros-api';
import { CaixaRespostaPortalPaciente } from './caixa-resposta-portal-paciente';

interface UltimoStatusMeta {
  status?: string;
  timestamp?: string;
  recipientId?: string;
  errors?: unknown[];
}

interface FormularioCanal {
  tipo: TipoCanalNotificacao;
  nome: string;
  identificador: string;
  ativo: boolean;
}

interface FormularioTemplate {
  canal: TipoCanalNotificacao;
  codigoExterno: string;
  nome: string;
  eventoAutomacao: string;
  idioma: string;
  parametros: string;
  assunto: string;
  corpo: string;
  aprovado: boolean;
}

interface FormularioMensagem {
  pacienteId: string;
  canalId: string;
  templateId: string;
  destino: string;
  observacao: string;
}

interface Conversa {
  id: string;
  titulo: string;
  contato: string;
  pacienteId?: string;
  profissionalResponsavelId?: string;
  ultimaMensagem: string;
  ultimaData?: string;
  total: number;
  recebidas: number;
  enviadas: number;
  pendentes: number;
  canaisUsados: TipoCanalNotificacao[];
  statusAtendimento?: 'acompanhamento' | 'resolvido';
  mensagens: MensagemNotificacaoApi[];
}

const canalInicial: FormularioCanal = {
  tipo: 'email',
  nome: 'Email transacional',
  identificador: 'OctaClin <octaclinsys@gmail.com>',
  ativo: true
};

const templateInicial: FormularioTemplate = {
  canal: 'email',
  codigoExterno: '',
  nome: 'Lembrete de check-in',
  eventoAutomacao: '',
  idioma: 'pt_BR',
  parametros: '',
  assunto: 'Seu check-in OctaClin',
  corpo: 'Olá {{nome}}, seu check-in está disponível.',
  aprovado: true
};

const eventosTemplate = [
  { valor: '', rotulo: 'Uso manual' },
  { valor: 'agenda.consulta.agendada', rotulo: 'Consulta agendada' },
  { valor: 'agenda.consulta.lembrete', rotulo: 'Lembrete de consulta' },
  { valor: 'agenda.consulta.confirmacao', rotulo: 'Confirmação de consulta' },
  { valor: 'agenda.consulta.remarcada', rotulo: 'Consulta remarcada' },
  { valor: 'agenda.consulta.cancelada', rotulo: 'Consulta cancelada' },
  { valor: 'agenda.consulta.reagendamento_proativo', rotulo: 'Contato após falta para reagendamento' }
];

const mensagemInicial: FormularioMensagem = {
  pacienteId: '',
  canalId: '',
  templateId: '',
  destino: 'octaclinsys@gmail.com',
  observacao: 'Disparo manual pelo console OctaClin.'
};

function iconeCanal(tipo: TipoCanalNotificacao) {
  if (tipo === 'whatsapp') return MessageCircle;
  if (tipo === 'push') return Bell;
  return Mail;
}

function montarConfiguracao(formulario: FormularioCanal): Record<string, unknown> {
  if (formulario.tipo === 'whatsapp') return { phoneNumberId: formulario.identificador };
  if (formulario.tipo === 'push') return { appId: formulario.identificador };
  return { remetente: formulario.identificador };
}

function montarConteudo(formulario: FormularioTemplate): Record<string, unknown> {
  const evento = formulario.eventoAutomacao.trim();
  if (formulario.canal === 'email') {
    return {
      assunto: formulario.assunto,
      corpo: formulario.corpo,
      ...(evento ? { evento } : {})
    };
  }

  const parametros = formulario.parametros
    .split(',')
    .map((parametro) => parametro.trim())
    .filter(Boolean);

  return {
    corpo: formulario.corpo,
    ...(evento ? { evento } : {}),
    ...(formulario.canal === 'whatsapp' ? { idioma: formulario.idioma.trim() || 'pt_BR' } : {}),
    ...(parametros.length ? { parametros } : {})
  };
}

// R4-703-16: o disparo reserva estes nomes exatos para o rastro do provedor (R4-703-14/15).
const CHAVES_RESERVADAS_TEMPLATE = ['idExterno', 'resultadoEnvio'] as const;
const PADRAO_VARIAVEL_TEMPLATE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

function chaveReservadaTemplate(chave: string): string | undefined {
  const raiz = chave.split('.')[0];
  return CHAVES_RESERVADAS_TEMPLATE.find((reservada) => reservada === raiz);
}

type CampoTemplate = 'Assunto' | 'Corpo' | 'Parâmetros do corpo';
type ChaveReservadaEncontrada = { chave: string; campos: CampoTemplate[] };

function chavesReservadasNoTemplate(
  textos: Array<{ campo: CampoTemplate; texto: string }>,
  parametros: string
): ChaveReservadaEncontrada[] {
  const encontradas = new Map<string, Set<CampoTemplate>>();
  const registrar = (chave: string, campo: CampoTemplate) => {
    const reservada = chaveReservadaTemplate(chave);
    if (!reservada) return;
    const campos = encontradas.get(reservada) ?? new Set<CampoTemplate>();
    campos.add(campo);
    encontradas.set(reservada, campos);
  };
  for (const { campo, texto } of textos) {
    for (const [, chave] of texto.matchAll(PADRAO_VARIAVEL_TEMPLATE)) registrar(chave, campo);
  }
  // Parâmetros do WhatsApp são nomes de chave separados por vírgula, sem chaves duplas.
  for (const parametro of parametros.split(',')) registrar(parametro.trim(), 'Parâmetros do corpo');
  const ordemCampos: CampoTemplate[] = ['Assunto', 'Parâmetros do corpo', 'Corpo'];
  return CHAVES_RESERVADAS_TEMPLATE.filter((chave) => encontradas.has(chave)).map((chave) => ({
    chave,
    campos: ordemCampos.filter((campo) => encontradas.get(chave)?.has(campo))
  }));
}

function campoTemReservada(encontradas: ChaveReservadaEncontrada[], campo: CampoTemplate): boolean {
  return encontradas.some((item) => item.campos.includes(campo));
}

function visualizarTextoTemplate(texto: string): string {
  return texto.replace(PADRAO_VARIAVEL_TEMPLATE, (_, chave: string) => {
    if (chaveReservadaTemplate(chave)) return '';
    return chave === 'nome' ? 'Paciente exemplo' : 'valor de exemplo';
  });
}

function pacientePorId(pacientes: PacienteResumo[], id: string) {
  return pacientes.find((paciente) => paciente.id === id);
}

function obterTextoPayload(payload: Record<string, unknown>, chave: string) {
  const valor = payload[chave];
  return typeof valor === 'string' && valor.trim() ? valor : undefined;
}

function obterTextoTemplate(template: TemplateMensagemApi, chave: string) {
  const valor = template.conteudo[chave];
  return typeof valor === 'string' && valor.trim() ? valor : undefined;
}

function resumirTemplateInventario(template: TemplateMensagemApi) {
  const evento = obterTextoTemplate(template, 'evento');
  return `${template.aprovado ? 'Aprovado' : 'Rascunho'}: ${template.nome}${evento ? ` (${evento})` : ''}`;
}

function obterUltimoStatusMeta(payload: Record<string, unknown>): UltimoStatusMeta | undefined {
  const status = payload.ultimoStatusMeta;
  if (!status || typeof status !== 'object' || Array.isArray(status)) return undefined;
  return status as UltimoStatusMeta;
}

/**
 * Status de entrega do WhatsApp: le a coluna de primeira classe
 * `statusEntregaWhatsapp`; cai para o JSON legado (`payload.ultimoStatusMeta`)
 * so em mensagens gravadas antes da coluna existir.
 */
function obterStatusEntregaWhatsapp(mensagem: MensagemNotificacaoApi, ultimoStatusMeta?: UltimoStatusMeta) {
  return mensagem.statusEntregaWhatsapp ?? ultimoStatusMeta?.status;
}

function obterDirecaoMensagem(mensagem: MensagemNotificacaoApi) {
  return obterTextoPayload(mensagem.payload, 'direcao') ?? (mensagem.status === 'recebido' ? 'recebida' : 'enviada');
}

function formatarStatusMeta(status?: string) {
  if (!status) return 'Aguardando Meta';

  const mapa: Record<string, string> = {
    accepted: 'Aceito',
    sent: 'Enviado',
    delivered: 'Entregue',
    read: 'Lido',
    failed: 'Falhou'
  };

  return mapa[status] ?? status;
}

function rotuloStatusMensagem(status: MensagemNotificacaoApi['status']) {
  if (status === 'falhou') return 'Não entregue';
  if (status === 'enviado') return 'Enviada';
  if (status === 'processando') return 'Enviando';
  if (status === 'recebido') return 'Recebida';
  if (status === 'nota') return 'Nota interna';
  return 'Aguardando envio';
}

function formatarDataIso(data?: string) {
  if (!data) return undefined;
  const dataFormatada = new Date(data);
  if (Number.isNaN(dataFormatada.getTime())) return undefined;

  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(dataFormatada);
}

function obterTimestamp(data?: string) {
  if (!data) return 0;
  const timestamp = new Date(data).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function nomeCanal(canais: CanalNotificacaoApi[], mensagem: MensagemNotificacaoApi) {
  return canais.find((canal) => canal.id === mensagem.canalId)?.nome ?? 'Canal removido';
}

function obterCanal(canais: CanalNotificacaoApi[], mensagem: MensagemNotificacaoApi) {
  return canais.find((canal) => canal.id === mensagem.canalId);
}

function nomeTemplate(templates: TemplateMensagemApi[], mensagem: MensagemNotificacaoApi) {
  if (obterDirecaoMensagem(mensagem) === 'nota') return 'Nota interna';
  if (obterDirecaoMensagem(mensagem) === 'recebida') return 'Mensagem recebida';
  return templates.find((template) => template.id === mensagem.templateId)?.nome ?? 'Template removido';
}

function corStatusMensagem(status: MensagemNotificacaoApi['status']) {
  if (status === 'nota') return 'border-alerta-borda bg-alerta-suave text-alerta-forte';
  if (status === 'recebido') return 'border-sucesso-borda bg-sucesso-suave text-sucesso-forte';
  if (status === 'enviado') return 'border-sucesso-borda bg-sucesso-suave text-sucesso-forte';
  if (status === 'falhou') return 'border-perigo-borda bg-perigo-suave text-perigo-forte';
  if (status === 'processando') return 'border-primaria-suave bg-superficie-hover text-primaria-forte';
  return 'border-linha bg-superficie-hover text-texto-suave';
}

function corStatusMeta(status?: string) {
  if (status === 'delivered' || status === 'read') return 'border-sucesso-borda bg-sucesso-suave text-sucesso-forte';
  if (status === 'failed') return 'border-perigo-borda bg-perigo-suave text-perigo-forte';
  if (status === 'sent' || status === 'accepted') return 'border-primaria-suave bg-superficie-hover text-primaria-forte';
  return 'border-linha bg-white text-texto-suave';
}

function obterContatoMensagem(mensagem: MensagemNotificacaoApi, ultimoStatusMeta?: UltimoStatusMeta) {
  if (obterDirecaoMensagem(mensagem) === 'nota') {
    return obterTextoPayload(mensagem.payload, 'contato') ?? 'Contato não informado';
  }

  if (obterDirecaoMensagem(mensagem) === 'recebida') {
    return obterTextoPayload(mensagem.payload, 'remetente') ?? 'Remetente não informado';
  }

  return obterTextoPayload(mensagem.payload, 'destino') ?? ultimoStatusMeta?.recipientId ?? 'Destino não informado';
}

function resumirMensagem(mensagem: MensagemNotificacaoApi, templates: TemplateMensagemApi[]) {
  if (obterDirecaoMensagem(mensagem) === 'nota') {
    return obterTextoPayload(mensagem.payload, 'texto') ?? 'Nota interna';
  }

  if (obterDirecaoMensagem(mensagem) === 'recebida') {
    return obterTextoPayload(mensagem.payload, 'texto') ?? obterTextoPayload(mensagem.payload, 'tipo') ?? 'Mensagem recebida';
  }

  return obterTextoPayload(mensagem.payload, 'observacao') ?? nomeTemplate(templates, mensagem);
}

function nomePaciente(pacientes: PacienteResumo[], pacienteId?: string) {
  return pacientes.find((paciente) => paciente.id === pacienteId)?.nome;
}

function nomeProfissional(profissionais: ProfissionalResumo[], profissionalId?: string) {
  if (!profissionalId) return undefined;
  return profissionais.find((profissional) => profissional.id === profissionalId)?.nome;
}

function obterCanalDaMensagem(mensagem: MensagemNotificacaoApi, canais: CanalNotificacaoApi[]): TipoCanalNotificacao | undefined {
  const canal = obterCanal(canais, mensagem);
  if (canal) return canal.tipo;
  if (mensagem.payload.origem === 'whatsapp') return 'whatsapp';
  return undefined;
}

/**
 * Agrupa mensagens de todos os canais (WhatsApp, email, push) numa unica
 * conversa por paciente ou contato — antes o agrupamento existia so para
 * WhatsApp e o email ficava numa lista plana separada, sem cruzar canal.
 */
function montarConversas(
  mensagens: MensagemNotificacaoApi[],
  canais: CanalNotificacaoApi[],
  templates: TemplateMensagemApi[],
  pacientes: PacienteResumo[]
): Conversa[] {
  const grupos = new Map<
    string,
    Conversa & { ultimaOrdenacao: number; statusAtendimentoOrdenacao: number; canaisUsadosSet: Set<TipoCanalNotificacao> }
  >();

  for (const mensagem of mensagens) {
    const canalMensagem = obterCanalDaMensagem(mensagem, canais);
    const ultimoStatusMeta = obterUltimoStatusMeta(mensagem.payload);
    const contato = obterContatoMensagem(mensagem, ultimoStatusMeta);
    const chave = mensagem.pacienteId ?? contato;
    const dataOrdenacao = new Date(mensagem.criadoEm).getTime();
    const conversa = grupos.get(chave);
    const recebida = obterDirecaoMensagem(mensagem) === 'recebida';
    const nota = obterDirecaoMensagem(mensagem) === 'nota';
    const titulo = nomePaciente(pacientes, mensagem.pacienteId) ?? (recebida ? 'Contato sem vínculo' : 'Paciente sem vínculo');
    const statusAtendimento = nota ? obterTextoPayload(mensagem.payload, 'statusAtendimento') : undefined;
    const profissionalResponsavelId = pacientes.find((paciente) => paciente.id === mensagem.pacienteId)?.profissionalResponsavelId;

    if (!conversa) {
      grupos.set(chave, {
        id: chave,
        titulo,
        contato,
        pacienteId: mensagem.pacienteId,
        profissionalResponsavelId,
        ultimaMensagem: resumirMensagem(mensagem, templates),
        ultimaData: formatarDataIso(mensagem.criadoEm),
        total: 1,
        recebidas: recebida ? 1 : 0,
        enviadas: recebida || nota ? 0 : 1,
        pendentes: mensagem.status === 'falhou' ? 1 : 0,
        canaisUsados: [],
        canaisUsadosSet: new Set(canalMensagem ? [canalMensagem] : []),
        statusAtendimento:
          statusAtendimento === 'acompanhamento' || statusAtendimento === 'resolvido' ? statusAtendimento : undefined,
        statusAtendimentoOrdenacao: statusAtendimento ? dataOrdenacao : 0,
        mensagens: [mensagem],
        ultimaOrdenacao: dataOrdenacao
      });
      continue;
    }

    conversa.total += 1;
    conversa.recebidas += recebida ? 1 : 0;
    conversa.enviadas += recebida || nota ? 0 : 1;
    conversa.pendentes += mensagem.status === 'falhou' ? 1 : 0;
    conversa.mensagens.push(mensagem);
    if (canalMensagem) conversa.canaisUsadosSet.add(canalMensagem);
    if (!conversa.pacienteId && mensagem.pacienteId) conversa.pacienteId = mensagem.pacienteId;
    if (!conversa.profissionalResponsavelId && profissionalResponsavelId) {
      conversa.profissionalResponsavelId = profissionalResponsavelId;
    }
    if (
      (statusAtendimento === 'acompanhamento' || statusAtendimento === 'resolvido') &&
      dataOrdenacao > conversa.statusAtendimentoOrdenacao
    ) {
      conversa.statusAtendimento = statusAtendimento;
      conversa.statusAtendimentoOrdenacao = dataOrdenacao;
    }
    if (dataOrdenacao > conversa.ultimaOrdenacao) {
      conversa.ultimaMensagem = resumirMensagem(mensagem, templates);
      conversa.ultimaData = formatarDataIso(mensagem.criadoEm);
      conversa.ultimaOrdenacao = dataOrdenacao;
    }
  }

  return [...grupos.values()]
    .sort((a, b) => b.ultimaOrdenacao - a.ultimaOrdenacao)
    .map((conversa) => ({
      id: conversa.id,
      titulo: conversa.titulo,
      contato: conversa.contato,
      pacienteId: conversa.pacienteId,
      profissionalResponsavelId: conversa.profissionalResponsavelId,
      ultimaMensagem: conversa.ultimaMensagem,
      ultimaData: conversa.ultimaData,
      total: conversa.total,
      recebidas: conversa.recebidas,
      enviadas: conversa.enviadas,
      pendentes: conversa.pendentes,
      canaisUsados: [...conversa.canaisUsadosSet],
      statusAtendimento: conversa.statusAtendimento,
      mensagens: conversa.mensagens.sort((a, b) => obterTimestamp(a.criadoEm) - obterTimestamp(b.criadoEm))
    }));
}

export function PainelComunicacoes() {
  const [areaAtiva, setAreaAtiva] = useState<'conversas' | 'nova' | 'configuracoes'>('conversas');
  const [canais, setCanais] = useState<CanalNotificacaoApi[]>([]);
  const [templates, setTemplates] = useState<TemplateMensagemApi[]>([]);
  const [mensagens, setMensagens] = useState<MensagemNotificacaoApi[]>([]);
  const [pacientes, setPacientes] = useState<RespostaPaginada<PacienteResumo> | null>(null);
  const [profissionais, setProfissionais] = useState<ProfissionalResumo[]>([]);
  const [formularioCanal, setFormularioCanal] = useState<FormularioCanal>(canalInicial);
  const [formularioTemplate, setFormularioTemplate] = useState<FormularioTemplate>(templateInicial);
  const chavesReservadasEditor = chavesReservadasNoTemplate(
    [
      ...(formularioTemplate.canal === 'email' ? [{ campo: 'Assunto' as const, texto: formularioTemplate.assunto }] : []),
      { campo: 'Corpo' as const, texto: formularioTemplate.corpo }
    ],
    formularioTemplate.canal === 'whatsapp' ? formularioTemplate.parametros : ''
  );
  const avisoReservadasDo = (campo: CampoTemplate) =>
    campoTemReservada(chavesReservadasEditor, campo) ? 'template-aviso-reservadas' : undefined;
  const temAvisoReservadas = chavesReservadasEditor.length > 0;
  const [templateSelecionadoId, setTemplateSelecionadoId] = useState('');
  const [editandoTemplateId, setEditandoTemplateId] = useState<string | null>(null);
  const [formularioMensagem, setFormularioMensagem] = useState<FormularioMensagem>(mensagemInicial);
  const [confirmacaoOptOut, setConfirmacaoOptOut] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [conversaSelecionadaId, setConversaSelecionadaId] = useState<string | null>(null);
  const [filtroConversas, setFiltroConversas] = useState<'todas' | 'recebidas' | 'falhas' | 'acompanhamento'>('todas');
  const [filtroResponsavelId, setFiltroResponsavelId] = useState('todos');
  const [buscaConversas, setBuscaConversas] = useState('');
  const [pacienteAssociacaoId, setPacienteAssociacaoId] = useState('');
  const [atualizarContatoPaciente, setAtualizarContatoPaciente] = useState(true);
  const [textoNotaWhatsapp, setTextoNotaWhatsapp] = useState('');
  const [statusAtendimentoNota, setStatusAtendimentoNota] = useState<'acompanhamento' | 'resolvido'>('acompanhamento');
  const [podeConfigurar, setPodeConfigurar] = useState(false);

  const templatesCompativeis = useMemo(
    () => templates.filter((template) => template.canal === canais.find((canal) => canal.id === formularioMensagem.canalId)?.tipo),
    [canais, formularioMensagem.canalId, templates]
  );
  const canalMensagemSelecionado = useMemo(
    () => canais.find((canal) => canal.id === formularioMensagem.canalId),
    [canais, formularioMensagem.canalId]
  );
  const templateMensagemSelecionado = useMemo(
    () => templates.find((template) => template.id === formularioMensagem.templateId),
    [formularioMensagem.templateId, templates]
  );
  const conversas = useMemo(
    () => montarConversas(mensagens, canais, templates, pacientes?.itens ?? []),
    [canais, mensagens, pacientes?.itens, templates]
  );
  const conversasFiltradas = useMemo(() => {
    const termo = buscaConversas.trim().toLocaleLowerCase('pt-BR');
    return conversas.filter((conversa) => {
      if (filtroConversas === 'recebidas' && conversa.recebidas === 0) return false;
      if (filtroConversas === 'falhas' && conversa.pendentes === 0) return false;
      if (filtroConversas === 'acompanhamento' && conversa.statusAtendimento !== 'acompanhamento') return false;
      if (filtroResponsavelId !== 'todos' && conversa.profissionalResponsavelId !== filtroResponsavelId) return false;
      return !termo || [conversa.titulo, conversa.contato, conversa.ultimaMensagem].some((texto) => texto.toLocaleLowerCase('pt-BR').includes(termo));
    });
  }, [buscaConversas, conversas, filtroConversas, filtroResponsavelId]);
  const conversaSelecionada = useMemo(
    () => conversas.find((conversa) => conversa.id === conversaSelecionadaId) ?? conversasFiltradas[0],
    [conversaSelecionadaId, conversasFiltradas, conversas]
  );
  const pacienteAssociacaoIdEfetivo = pacienteAssociacaoId || pacientes?.itens[0]?.id || '';

  // `silencioso` e a atualizacao automatica da Fase 210: a inbox se atualiza sem
  // spinner e sem limpar o que o usuario acabou de digitar no formulario. Falha
  // de poll nao vira erro na tela — a proxima rodada corrige.
  async function carregar(silencioso = false) {
    if (!silencioso) {
      setCarregando(true);
      setErro(null);
      setSucesso(null);
    }
    try {
      const bootstrap = await carregarBootstrapComunicacoes();
      setCanais(bootstrap.canais);
      setTemplates(bootstrap.templates);
      setMensagens(bootstrap.mensagens);
      setPacientes(bootstrap.pacientes);
      setProfissionais(bootstrap.profissionais);
      setFormularioMensagem((atual) => ({
        ...atual,
        pacienteId: atual.pacienteId || bootstrap.pacientes.itens[0]?.id || '',
        canalId: atual.canalId || bootstrap.canais[0]?.id || '',
        templateId: atual.templateId || bootstrap.templates[0]?.id || ''
      }));
      if (silencioso) setErro(null);
    } catch (erroAtual) {
      if (silencioso) return;
      setErro(erroAtual instanceof Error ? erroAtual.message : 'Falha ao carregar comunicações.');
    } finally {
      if (!silencioso) setCarregando(false);
    }
  }

  useAtualizacaoPeriodica(() => void carregar(true), INTERVALO_ATUALIZACAO_PAINEL_MS);

  async function salvarCanal(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSalvando(true);
    setErro(null);
    setSucesso(null);
    try {
      const criado = await criarCanal({
        tipo: formularioCanal.tipo,
        nome: formularioCanal.nome.trim(),
        configuracao: montarConfiguracao(formularioCanal),
        ativo: formularioCanal.ativo
      });
      setCanais((atuais) => [criado, ...atuais]);
      setFormularioMensagem((atual) => ({ ...atual, canalId: criado.id, templateId: '' }));
      setSucesso('Canal criado.');
    } catch (erroAtual) {
      setErro(erroAtual instanceof Error ? erroAtual.message : 'Falha ao criar canal.');
    } finally {
      setSalvando(false);
    }
  }

  async function salvarTemplate(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSalvando(true);
    setErro(null);
    setSucesso(null);
    try {
      const entrada = {
        canal: formularioTemplate.canal,
        codigoExterno: formularioTemplate.codigoExterno.trim() || undefined,
        nome: formularioTemplate.nome.trim(),
        conteudo: montarConteudo(formularioTemplate),
        aprovado: formularioTemplate.aprovado
      };
      const salvo = editandoTemplateId
        ? await atualizarTemplate(editandoTemplateId, entrada)
        : await criarTemplate(entrada);
      setTemplates((atuais) => editandoTemplateId
        ? atuais.map((template) => template.id === salvo.id ? salvo : template)
        : [salvo, ...atuais]);
      setTemplateSelecionadoId(salvo.id);
      setFormularioMensagem((atual) => ({ ...atual, templateId: salvo.id }));
      setFormularioTemplate((atual) => ({ ...atual, aprovado: salvo.aprovado }));
      setEditandoTemplateId(null);
      setSucesso(editandoTemplateId ? 'Template atualizado.' : 'Template criado.');
    } catch (erroAtual) {
      setErro(erroAtual instanceof Error ? erroAtual.message : 'Falha ao criar template.');
    } finally {
      setSalvando(false);
    }
  }

  async function adicionarTemplatesIniciais() {
    setSalvando(true);
    setErro(null);
    setSucesso(null);
    try {
      const resultado = await instalarTemplatesIniciais();
      const atualizados = await listarTemplates();
      setTemplates(atualizados);
      setSucesso(`${resultado.quantidadeCriada} modelo(s) inicial(is) adicionado(s).`);
    } catch (erroAtual) {
      setErro(erroAtual instanceof Error ? erroAtual.message : 'Falha ao adicionar modelos iniciais.');
    } finally {
      setSalvando(false);
    }
  }

  function editarTemplateSelecionado() {
    const template = templates.find((item) => item.id === templateSelecionadoId);
    if (!template) return;
    setFormularioTemplate({
      canal: template.canal,
      codigoExterno: template.codigoExterno ?? '',
      nome: template.nome,
      eventoAutomacao: obterTextoTemplate(template, 'evento') ?? '',
      idioma: obterTextoTemplate(template, 'idioma') ?? 'pt_BR',
      parametros: Array.isArray(template.conteudo.parametros) ? template.conteudo.parametros.join(', ') : '',
      assunto: obterTextoTemplate(template, 'assunto') ?? '',
      corpo: obterTextoTemplate(template, 'corpo') ?? '',
      aprovado: template.aprovado
    });
    setEditandoTemplateId(template.id);
    setErro(null);
  }

  async function enviarMensagem(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    await dispararMensagemFormulario(false);
  }

  async function dispararMensagemFormulario(ignorarOptOut: boolean) {
    setSalvando(true);
    setErro(null);
    setSucesso(null);
    try {
      const paciente = pacientePorId(pacientes?.itens ?? [], formularioMensagem.pacienteId);
      const mensagem = await dispararMensagem({
        pacienteId: formularioMensagem.pacienteId,
        canalId: formularioMensagem.canalId,
        templateId: formularioMensagem.templateId,
        payload: {
          destino: formularioMensagem.destino.trim(),
          ...(canalMensagemSelecionado?.tipo === 'whatsapp' && typeof templateMensagemSelecionado?.conteudo.idioma === 'string'
            ? { idioma: templateMensagemSelecionado.conteudo.idioma }
            : {}),
          nome: paciente?.nome ?? 'Paciente',
          observacao: formularioMensagem.observacao
        },
        ignorarOptOut
      });
      setConfirmacaoOptOut(null);
      setMensagens((atuais) => [mensagem, ...atuais].slice(0, 200));
      setSucesso(
        mensagem.status === 'falhou'
          ? 'Não foi possível entregar a mensagem. Revise os dados e tente novamente.'
          : `Mensagem ${rotuloStatusMensagem(mensagem.status).toLocaleLowerCase('pt-BR')}.`
      );
    } catch (erroAtual) {
      if (erroAtual instanceof ErroApiComunicacoes && erroAtual.status === 409) {
        setConfirmacaoOptOut(erroAtual.message);
      } else {
        setErro(erroAtual instanceof Error ? erroAtual.message : 'Falha ao disparar mensagem.');
      }
    } finally {
      setSalvando(false);
    }
  }

  function prepararRespostaWhatsapp(conversa: Conversa, mensagemFalha?: MensagemNotificacaoApi) {
    const canalWhatsapp = canais.find((canal) => canal.id === mensagemFalha?.canalId) ?? canais.find((canal) => canal.tipo === 'whatsapp' && canal.ativo);
    const templateWhatsapp = templates.find((template) => template.id === mensagemFalha?.templateId) ??
      templates.find((template) => template.canal === 'whatsapp' && template.aprovado && template.codigoExterno === 'hello_world') ??
      templates.find((template) => template.canal === 'whatsapp' && template.aprovado);
    const pacienteId = conversa.pacienteId ?? formularioMensagem.pacienteId;
    const destino = mensagemFalha
      ? obterContatoMensagem(mensagemFalha, obterUltimoStatusMeta(mensagemFalha.payload))
      : conversa.contato;

    setFormularioMensagem((atual) => ({
      ...atual,
      pacienteId,
      canalId: canalWhatsapp?.id ?? atual.canalId,
      templateId: templateWhatsapp?.id ?? atual.templateId,
      destino,
      observacao: `Resposta manual para ${conversa.titulo}.`
    }));
    setAreaAtiva('nova');
    setSucesso(mensagemFalha ? 'Mensagem preparada para uma nova tentativa.' : 'Conversa preparada para resposta.');
  }

  async function associarConversaWhatsapp(conversa: Conversa) {
    if (!pacienteAssociacaoIdEfetivo) {
      setErro('Selecione um paciente para associar.');
      return;
    }

    setSalvando(true);
    setErro(null);
    setSucesso(null);
    try {
      const resultado = await associarContatoWhatsapp({
        contato: conversa.contato,
        pacienteId: pacienteAssociacaoIdEfetivo,
        atualizarContatoPaciente
      });
      setSucesso(`${resultado.mensagensAtualizadas} mensagens vinculadas ao paciente.`);
      setConversaSelecionadaId(pacienteAssociacaoId);
      await carregar();
    } catch (erroAtual) {
      setErro(erroAtual instanceof Error ? erroAtual.message : 'Falha ao associar contato.');
    } finally {
      setSalvando(false);
    }
  }

  async function registrarNotaConversaWhatsapp(conversa: Conversa) {
    if (!textoNotaWhatsapp.trim()) {
      setErro('Informe a nota interna.');
      return;
    }

    setSalvando(true);
    setErro(null);
    setSucesso(null);
    try {
      const nota = await registrarNotaWhatsapp({
        contato: conversa.contato,
        pacienteId: conversa.pacienteId,
        texto: textoNotaWhatsapp.trim(),
        statusAtendimento: statusAtendimentoNota
      });
      setMensagens((atuais) => [nota, ...atuais].slice(0, 200));
      setTextoNotaWhatsapp('');
      setSucesso(statusAtendimentoNota === 'resolvido' ? 'Conversa marcada como resolvida.' : 'Nota interna registrada.');
    } catch (erroAtual) {
      setErro(erroAtual instanceof Error ? erroAtual.message : 'Falha ao registrar nota interna.');
    } finally {
      setSalvando(false);
    }
  }

  useEffect(() => {
    void carregar();
    void obterSessao().then((sessao) => {
      const permissoes = sessao?.permissoes ?? [];
      setPodeConfigurar(
        permissoes.includes('comunicacoes.canais.gerenciar') && permissoes.includes('comunicacoes.templates.gerenciar')
      );
    });
  }, []);

  useEffect(() => {
    if (!templatesCompativeis.some((template) => template.id === formularioMensagem.templateId)) {
      setFormularioMensagem((atual) => ({ ...atual, templateId: templatesCompativeis[0]?.id ?? '' }));
    }
  }, [formularioMensagem.templateId, templatesCompativeis]);

  const templateEmEdicao = templates.find((item) => item.id === editandoTemplateId);

  return (
    <section className="grid gap-4">
      <Cartao>
      <CartaoConteudo className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-base font-semibold">Comunicações</h2>
          <p className="mt-1 text-sm text-texto-suave">
            {canais.length} canais, {templates.length} templates, {mensagens.length} mensagens persistidas
          </p>
        </div>
        <Botao onClick={() => void carregar()} disabled={carregando}>
          <RefreshCcw size={16} />
          {carregando ? 'Atualizando' : 'Atualizar'}
        </Botao>
      </CartaoConteudo>
      </Cartao>

      {erro ? <AlertaOperacional mensagem={erro} /> : null}
      <BarraCarregamento visivel={carregando} />
      {sucesso ? (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-sucesso-borda bg-sucesso-suave px-4 py-3 text-sm text-sucesso-forte">
          <CheckCircle2 size={16} />
          {sucesso}
        </div>
      ) : null}

      <Abas
        identificador="comunicacoes"
        rotulo="Áreas de comunicação"
        abas={[
          { id: 'conversas', rotulo: 'Conversas' },
          { id: 'nova', rotulo: 'Nova mensagem' },
          ...(podeConfigurar ? [{ id: 'configuracoes', rotulo: 'Configurações' }] : [])
        ]}
        ativaId={areaAtiva}
        aoMudar={(id) => setAreaAtiva(id as typeof areaAtiva)}
      />

      {areaAtiva === 'configuracoes' ? (
      <section id="comunicacoes-configuracoes-painel" role="tabpanel" aria-labelledby="comunicacoes-configuracoes-aba" className="grid gap-4 xl:grid-cols-2">
        <Cartao>
          <CartaoCabecalho><CartaoTitulo>Modelos de mensagem</CartaoTitulo></CartaoCabecalho>
          <CartaoConteudo className="grid gap-3">
            <p className="text-sm text-texto-suave">Modelos genéricos de e-mail para revisar e adaptar à clínica. Adicioná-los não envia mensagens.</p>
            <Botao type="button" variante="secundario" onClick={() => void adicionarTemplatesIniciais()} disabled={salvando}>
              Adicionar modelos iniciais
            </Botao>
            <div className="grid gap-1">
              <Rotulo htmlFor="template-para-editar">Template para editar</Rotulo>
              <Selecao id="template-para-editar" value={templateSelecionadoId} onChange={(evento) => setTemplateSelecionadoId(evento.target.value)}>
                <option value="">Selecione um template</option>
                {templates.map((template) => <option key={template.id} value={template.id}>{template.nome} ({template.canal})</option>)}
              </Selecao>
            </div>
            <Botao type="button" variante="secundario" onClick={editarTemplateSelecionado} disabled={!templateSelecionadoId || salvando}>
              Editar template
            </Botao>
          </CartaoConteudo>
        </Cartao>
        <Cartao>
        <form onSubmit={salvarCanal}>
          <CartaoCabecalho>
            <CartaoTitulo icone={<Plus size={18} className="text-primaria" />}>Novo canal</CartaoTitulo>
          </CartaoCabecalho>
          <CartaoConteudo>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Rotulo htmlFor="canal-tipo">Tipo</Rotulo>
              <Selecao
                id="canal-tipo"
                value={formularioCanal.tipo}
                onChange={(evento) =>
                  setFormularioCanal((atual) => ({ ...atual, tipo: evento.target.value as TipoCanalNotificacao }))
                }
              >
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp</option>
              </Selecao>
            </div>
            <div className="space-y-1.5">
              <Rotulo htmlFor="canal-nome">Nome</Rotulo>
              <Campo
                id="canal-nome"
                value={formularioCanal.nome}
                onChange={(evento) => setFormularioCanal((atual) => ({ ...atual, nome: evento.target.value }))}
                required
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Rotulo htmlFor="canal-identificador">Identificador</Rotulo>
              <Campo
                id="canal-identificador"
                value={formularioCanal.identificador}
                onChange={(evento) => setFormularioCanal((atual) => ({ ...atual, identificador: evento.target.value }))}
                required
              />
            </div>
          </div>
          <label className="mt-3 flex items-center justify-between rounded-md border border-linha bg-fundo px-3 py-2">
            <span className="text-sm font-medium text-tinta">Ativo</span>
            <input
              type="checkbox"
              checked={formularioCanal.ativo}
              onChange={(evento) => setFormularioCanal((atual) => ({ ...atual, ativo: evento.target.checked }))}
              className="h-5 w-5 accent-primaria"
            />
          </label>
          <div className="mt-3 flex justify-end">
            <Botao type="submit" variante="primario" disabled={salvando}>
              <Save size={16} />
              Salvar canal
            </Botao>
          </div>
          </CartaoConteudo>
        </form>
        </Cartao>

        <Cartao>
        <form onSubmit={salvarTemplate}>
          <CartaoCabecalho>
            <CartaoTitulo icone={<Plus size={18} className="text-primaria" />}>{editandoTemplateId ? 'Editar template' : 'Novo template'}</CartaoTitulo>
          </CartaoCabecalho>
          <CartaoConteudo>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Rotulo htmlFor="template-canal">Canal</Rotulo>
              <Selecao
                id="template-canal"
                value={formularioTemplate.canal}
                disabled={Boolean(editandoTemplateId)}
                onChange={(evento) =>
                  setFormularioTemplate((atual) => ({ ...atual, canal: evento.target.value as TipoCanalNotificacao }))
                }
              >
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp</option>
              </Selecao>
            </div>
            <div className="space-y-1.5">
              <Rotulo htmlFor="template-codigo">{formularioTemplate.canal === 'whatsapp' ? 'Nome Meta' : 'Código externo'}</Rotulo>
              <Campo
                id="template-codigo"
                value={formularioTemplate.codigoExterno}
                disabled={templateEmEdicao?.canal === 'email' && Boolean(templateEmEdicao.codigoExterno?.startsWith('octaclin_inicial_'))}
                onChange={(evento) => setFormularioTemplate((atual) => ({ ...atual, codigoExterno: evento.target.value }))}
                placeholder={formularioTemplate.canal === 'whatsapp' ? 'consulta_agendada' : undefined}
              />
            </div>
            <div className="space-y-1.5">
              <Rotulo htmlFor="template-evento">Evento</Rotulo>
              <Selecao
                id="template-evento"
                value={formularioTemplate.eventoAutomacao}
                onChange={(evento) => setFormularioTemplate((atual) => ({ ...atual, eventoAutomacao: evento.target.value }))}
              >
                {eventosTemplate.map((eventoTemplate) => (
                  <option key={eventoTemplate.valor || 'manual'} value={eventoTemplate.valor}>
                    {eventoTemplate.rotulo}
                  </option>
                ))}
              </Selecao>
            </div>
            {formularioTemplate.canal === 'whatsapp' ? (
              <div className="space-y-1.5">
                <Rotulo htmlFor="template-idioma">Idioma Meta</Rotulo>
                <Campo
                  id="template-idioma"
                  value={formularioTemplate.idioma}
                  onChange={(evento) => setFormularioTemplate((atual) => ({ ...atual, idioma: evento.target.value }))}
                  placeholder="pt_BR"
                />
              </div>
            ) : null}
            <div className="space-y-1.5 md:col-span-2">
              <Rotulo htmlFor="template-nome">Nome</Rotulo>
              <Campo
                id="template-nome"
                value={formularioTemplate.nome}
                onChange={(evento) => setFormularioTemplate((atual) => ({ ...atual, nome: evento.target.value }))}
                required
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Rotulo htmlFor="template-assunto">Assunto</Rotulo>
              <Campo
                id="template-assunto"
                value={formularioTemplate.assunto}
                onChange={(evento) => setFormularioTemplate((atual) => ({ ...atual, assunto: evento.target.value }))}
                aria-describedby={avisoReservadasDo('Assunto')}
              />
            </div>
            {formularioTemplate.canal === 'whatsapp' ? (
              <div className="space-y-1.5 md:col-span-2">
                <Rotulo htmlFor="template-parametros">Parâmetros do corpo</Rotulo>
                <Campo
                  id="template-parametros"
                  value={formularioTemplate.parametros}
                  onChange={(evento) => setFormularioTemplate((atual) => ({ ...atual, parametros: evento.target.value }))}
                  placeholder="nomePaciente, dataConsulta, horaConsulta"
                  aria-describedby={avisoReservadasDo('Parâmetros do corpo')}
                />
              </div>
            ) : null}
            <div className="space-y-1.5 md:col-span-2">
              <Rotulo htmlFor="template-corpo">Corpo</Rotulo>
              <AreaTexto
                id="template-corpo"
                value={formularioTemplate.corpo}
                onChange={(evento) => setFormularioTemplate((atual) => ({ ...atual, corpo: evento.target.value }))}
                aria-describedby={avisoReservadasDo('Corpo')}
                required
              />
              <p
                id="template-aviso-reservadas"
                role="status"
                aria-atomic="true"
                className={temAvisoReservadas ? 'rounded-md border border-linha bg-fundo px-3 py-2 text-sm text-tinta' : 'sr-only'}
              >
                {temAvisoReservadas ? (
                  <>
                    As referências {chavesReservadasEditor.map(({ chave, campos }) => `{{${chave}}} (${campos.join(', ')})`).join('; ')} ficam vazias na prévia.
                    O sistema reserva os nomes idExterno e resultadoEnvio para registrar o envio. Se o disparo informar uma referência, use {'{{referencia}}'}.
                  </>
                ) : null}
              </p>
            </div>
            <div role="region" aria-label="Prévia do template" className="space-y-1 rounded-md border border-linha bg-fundo p-3 text-sm md:col-span-2">
              <p className="font-semibold">Prévia com dados fictícios</p>
              {formularioTemplate.canal === 'email' ? <p>{visualizarTextoTemplate(formularioTemplate.assunto) || 'Sem assunto'}</p> : null}
              <p className="whitespace-pre-wrap">{visualizarTextoTemplate(formularioTemplate.corpo) || 'Sem corpo'}</p>
            </div>
          </div>
          <label className="mt-3 flex items-center justify-between rounded-md border border-linha bg-fundo px-3 py-2">
            <span className="text-sm font-medium text-tinta">Aprovado para envio</span>
            <input
              type="checkbox"
              checked={formularioTemplate.aprovado}
              onChange={(evento) => setFormularioTemplate((atual) => ({ ...atual, aprovado: evento.target.checked }))}
              className="h-5 w-5 accent-primaria"
            />
          </label>
          <div className="mt-3 flex justify-end">
            {editandoTemplateId ? <Botao type="button" variante="fantasma" onClick={() => { setEditandoTemplateId(null); setFormularioTemplate(templateInicial); }}>Cancelar edição</Botao> : null}
            <Botao type="submit" variante="primario" disabled={salvando}>
              <Save size={16} />
              {editandoTemplateId ? 'Salvar alterações' : 'Salvar template'}
            </Botao>
          </div>
          </CartaoConteudo>
        </form>
        </Cartao>
      </section>
      ) : null}

      {areaAtiva === 'nova' ? (
      <section id="comunicacoes-nova-painel" role="tabpanel" aria-labelledby="comunicacoes-nova-aba" className="grid gap-4">
        <Cartao>
        <form onSubmit={enviarMensagem}>
          <CartaoCabecalho>
            <CartaoTitulo icone={<Send size={18} className="text-primaria" />}>Disparo manual</CartaoTitulo>
          </CartaoCabecalho>
          <CartaoConteudo>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1.5">
              <Rotulo htmlFor="mensagem-paciente">Paciente</Rotulo>
              <Selecao
                id="mensagem-paciente"
                value={formularioMensagem.pacienteId}
                onChange={(evento) => setFormularioMensagem((atual) => ({ ...atual, pacienteId: evento.target.value }))}
                required
              >
                <option value="" disabled>
                  Selecione
                </option>
                {pacientes?.itens.map((paciente) => (
                  <option key={paciente.id} value={paciente.id}>
                    {paciente.nome}
                  </option>
                ))}
              </Selecao>
            </div>
            <div className="space-y-1.5">
              <Rotulo htmlFor="mensagem-canal">Canal</Rotulo>
              <Selecao
                id="mensagem-canal"
                value={formularioMensagem.canalId}
                onChange={(evento) => setFormularioMensagem((atual) => ({ ...atual, canalId: evento.target.value }))}
                required
              >
                <option value="" disabled>
                  Selecione
                </option>
                {canais
                  .filter((canal) => canal.ativo)
                  .map((canal) => (
                    <option key={canal.id} value={canal.id}>
                      {canal.nome}
                    </option>
                  ))}
              </Selecao>
            </div>
            <div className="space-y-1.5">
              <Rotulo htmlFor="mensagem-template">Template</Rotulo>
              <Selecao
                id="mensagem-template"
                value={formularioMensagem.templateId}
                onChange={(evento) => setFormularioMensagem((atual) => ({ ...atual, templateId: evento.target.value }))}
                required
              >
                <option value="" disabled>
                  Selecione
                </option>
                {templatesCompativeis.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.nome}
                  </option>
                ))}
              </Selecao>
            </div>
            <div className="space-y-1.5 md:col-span-3">
              <Rotulo htmlFor="mensagem-destino">{canalMensagemSelecionado?.tipo === 'whatsapp' ? 'WhatsApp de destino' : 'Email de destino'}</Rotulo>
              <Campo
                id="mensagem-destino"
                type={canalMensagemSelecionado?.tipo === 'email' ? 'email' : 'text'}
                value={formularioMensagem.destino}
                onChange={(evento) => setFormularioMensagem((atual) => ({ ...atual, destino: evento.target.value }))}
                placeholder={canalMensagemSelecionado?.tipo === 'whatsapp' ? '5511999999999' : undefined}
                required
              />
            </div>
            <div className="space-y-1.5 md:col-span-3">
              <Rotulo htmlFor="mensagem-observacao">Observação</Rotulo>
              <AreaTexto
                id="mensagem-observacao"
                value={formularioMensagem.observacao}
                onChange={(evento) => setFormularioMensagem((atual) => ({ ...atual, observacao: evento.target.value }))}
              />
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Botao type="submit" variante="primario" disabled={salvando || !formularioMensagem.templateId || !formularioMensagem.destino.trim()}>
              <Send size={16} />
              Disparar
            </Botao>
          </div>
          </CartaoConteudo>
        </form>
        </Cartao>
      </section>
      ) : null}

      {areaAtiva === 'configuracoes' ? (
      <section className="grid gap-4">
        <Cartao>
          <CartaoCabecalho>
            <CartaoTitulo>Inventario ativo</CartaoTitulo>
          </CartaoCabecalho>
          <div tabIndex={0} aria-label="Inventario de canais e templates" className="max-h-[420px] divide-y divide-linha overflow-auto">
            {canais.length ? (
              canais.map((canal) => {
                const Icone = iconeCanal(canal.tipo);
                return (
                  <div key={canal.id} className="grid gap-2 px-4 py-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2 font-semibold">
                        <Icone size={16} className="shrink-0 text-primaria" />
                        <span className="truncate">{canal.nome}</span>
                      </span>
                      <span className="rounded-sm bg-superficie-hover px-2 py-1 text-xs font-semibold text-texto-suave">{canal.tipo}</span>
                    </div>
                    <p className="text-xs text-texto-suave">{canal.ativo ? 'Ativo' : 'Inativo'}</p>
                    <div className="grid gap-1">
                      {templates
                        .filter((template) => template.canal === canal.tipo)
                        .slice(0, 3)
                        .map((template) => (
                          <p key={template.id} className="truncate text-xs text-texto-suave">
                            {resumirTemplateInventario(template)}
                          </p>
                        ))}
                    </div>
                  </div>
                );
              })
            ) : (
              <EstadoVazio titulo="Nenhum canal carregado." />
            )}
          </div>
        </Cartao>
      </section>
      ) : null}

      {areaAtiva === 'conversas' ? (
      <div id="comunicacoes-conversas-painel" role="tabpanel" aria-labelledby="comunicacoes-conversas-aba" className="grid gap-4">
      <CaixaRespostaPortalPaciente />
      <Cartao>
        <CartaoCabecalho className="flex-col items-start md:flex-row md:items-center">
          <div className="flex items-center gap-2">
            <Inbox size={18} className="text-primaria" />
            <div>
              <h3 className="text-sm font-semibold">Conversas</h3>
              <p className="text-xs text-texto-suave">
                {conversas.length} conversas, {canais.length} canais, {mensagens.filter((mensagem) => obterDirecaoMensagem(mensagem) === 'recebida').length} entradas
              </p>
            </div>
          </div>
          <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2">
            <Campo value={buscaConversas} onChange={(evento) => setBuscaConversas(evento.target.value)} placeholder="Buscar conversa" aria-label="Buscar conversa por paciente, contato ou mensagem" className="w-full sm:w-56" />
            {profissionais.length > 1 ? (
              <Selecao
                value={filtroResponsavelId}
                onChange={(evento) => setFiltroResponsavelId(evento.target.value)}
                aria-label="Filtrar conversas por profissional responsável"
                className="w-full sm:w-48"
              >
                <option value="todos">Todos os responsáveis</option>
                {profissionais.map((profissional) => (
                  <option key={profissional.id} value={profissional.id}>
                    {profissional.nome}
                  </option>
                ))}
              </Selecao>
            ) : null}
            <div className="flex max-w-full shrink-0 overflow-x-auto rounded-md border border-linha bg-fundo p-1 text-xs font-semibold text-texto-suave [&>*]:shrink-0">
            {(['todas', 'recebidas', 'acompanhamento', 'falhas'] as const).map((filtro) => (
              <button
                key={filtro}
                type="button"
                onClick={() => setFiltroConversas(filtro)}
                className={`rounded px-3 py-1.5 ${filtroConversas === filtro ? 'bg-white text-tinta shadow-sm' : ''}`}
              >
                {filtro === 'todas' ? 'Todas' : filtro === 'recebidas' ? 'Com entrada' : filtro === 'acompanhamento' ? 'Acompanhar' : 'Com falha'}
              </button>
            ))}
            </div>
          </div>
        </CartaoCabecalho>
        {conversasFiltradas.length ? (
          <div className="grid min-h-[420px] lg:grid-cols-[360px_1fr]">
            <div className="divide-y divide-linha border-b border-linha lg:border-b-0 lg:border-r">
              {conversasFiltradas.map((conversa) => {
                const selecionada = conversaSelecionada?.id === conversa.id;
                return (
                  <button
                    key={conversa.id}
                    type="button"
                    onClick={() => setConversaSelecionadaId(conversa.id)}
                    className={`grid w-full gap-2 px-4 py-3 text-left text-sm ${selecionada ? 'bg-sucesso-suave' : 'bg-white hover:bg-fundo'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <strong className="block truncate">{conversa.titulo}</strong>
                        <p className="mt-1 truncate text-xs text-texto-suave">{conversa.contato}</p>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-texto-suave">{conversa.ultimaData ?? 'sem data'}</span>
                    </div>
                    <p className="truncate text-xs text-texto-suave">{conversa.ultimaMensagem}</p>
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-sm border border-sucesso-borda bg-sucesso-suave px-2 py-1 text-xs font-semibold text-sucesso-forte">
                        {conversa.recebidas} recebidas
                      </span>
                      <span className="rounded-sm border border-linha bg-white px-2 py-1 text-xs font-semibold text-texto-suave">
                        {conversa.enviadas} enviadas
                      </span>
                      {conversa.pendentes ? (
                        <span className="rounded-sm border border-perigo-borda bg-perigo-suave px-2 py-1 text-xs font-semibold text-perigo-forte">
                          {conversa.pendentes} falhas
                        </span>
                      ) : null}
                      {conversa.statusAtendimento ? (
                        <span className="rounded-sm border border-alerta-borda bg-alerta-suave px-2 py-1 text-xs font-semibold text-alerta-forte">
                          {conversa.statusAtendimento === 'resolvido' ? 'resolvida' : 'em acompanhamento'}
                        </span>
                      ) : null}
                    </div>
                    {conversa.canaisUsados.length ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-texto-suave">
                        {conversa.canaisUsados.map((tipoCanal) => {
                          const IconeCanal = iconeCanal(tipoCanal);
                          return (
                            <span key={tipoCanal} className="flex items-center gap-1 rounded-sm border border-linha bg-fundo px-1.5 py-0.5 text-[11px] font-semibold">
                              <IconeCanal size={12} />
                              {tipoCanal}
                            </span>
                          );
                        })}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="grid min-h-[420px] grid-rows-[auto_1fr]">
              {conversaSelecionada ? (
                <>
                  <div className="flex flex-col gap-3 border-b border-linha px-4 py-3 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <strong className="block truncate text-sm">{conversaSelecionada.titulo}</strong>
                      <p className="mt-1 truncate text-xs text-texto-suave">
                        {conversaSelecionada.contato}
                        {conversaSelecionada.statusAtendimento
                          ? `, ${conversaSelecionada.statusAtendimento === 'resolvido' ? 'resolvida' : 'em acompanhamento'}`
                          : ''}
                      </p>
                    </div>
                    {conversaSelecionada.canaisUsados.includes('whatsapp') ? (
                      <Botao type="button" onClick={() => prepararRespostaWhatsapp(conversaSelecionada)}>
                        <Reply size={16} />
                        Responder
                      </Botao>
                    ) : null}
                  </div>
                  {!conversaSelecionada.pacienteId ? (
                    <div className="grid gap-3 border-b border-linha bg-alerta-suave px-4 py-3 text-sm lg:grid-cols-[1fr_auto] lg:items-end">
                      <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
                        <div className="space-y-1.5">
                          <Rotulo htmlFor="whatsapp-associar-paciente">Associar contato a paciente</Rotulo>
                          <Selecao
                            id="whatsapp-associar-paciente"
                            value={pacienteAssociacaoIdEfetivo}
                            onChange={(evento) => setPacienteAssociacaoId(evento.target.value)}
                          >
                            <option value="" disabled>
                              Selecione
                            </option>
                            {pacientes?.itens.map((paciente) => (
                              <option key={paciente.id} value={paciente.id}>
                                {paciente.nome}
                              </option>
                            ))}
                          </Selecao>
                        </div>
                        <label className="flex items-center gap-2 rounded-md border border-linha bg-white px-3 py-2 text-xs font-medium text-texto-suave">
                          <input
                            type="checkbox"
                            checked={atualizarContatoPaciente}
                            onChange={(evento) => setAtualizarContatoPaciente(evento.target.checked)}
                            className="h-4 w-4 accent-primaria"
                          />
                          salvar telefone no paciente
                        </label>
                      </div>
                      <Botao
                        type="button"
                        variante="primario"
                        disabled={salvando || !pacienteAssociacaoIdEfetivo}
                        onClick={() => associarConversaWhatsapp(conversaSelecionada)}
                      >
                        <Save size={16} />
                        Associar
                      </Botao>
                    </div>
                  ) : null}
                  {conversaSelecionada.canaisUsados.includes('whatsapp') ? (
                  <div className="grid gap-3 border-b border-linha bg-white px-4 py-3 text-sm lg:grid-cols-[1fr_190px_auto] lg:items-end">
                    <div className="space-y-1.5">
                      <Rotulo htmlFor="whatsapp-nota-interna">Nota interna</Rotulo>
                      <AreaTexto
                        id="whatsapp-nota-interna"
                        value={textoNotaWhatsapp}
                        onChange={(evento) => setTextoNotaWhatsapp(evento.target.value)}
                        placeholder="Registre contexto, combinados ou próximo passo da conversa."
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Rotulo htmlFor="whatsapp-status-atendimento">Situação</Rotulo>
                      <Selecao
                        id="whatsapp-status-atendimento"
                        value={statusAtendimentoNota}
                        onChange={(evento) =>
                          setStatusAtendimentoNota(evento.target.value as 'acompanhamento' | 'resolvido')
                        }
                      >
                        <option value="acompanhamento">Em acompanhamento</option>
                        <option value="resolvido">Resolvido</option>
                      </Selecao>
                    </div>
                    <Botao
                      type="button"
                      variante="primario"
                      disabled={salvando || !textoNotaWhatsapp.trim()}
                      onClick={() => registrarNotaConversaWhatsapp(conversaSelecionada)}
                    >
                      <Save size={16} />
                      Registrar
                    </Botao>
                  </div>
                  ) : null}
                  <div className="max-h-[520px] space-y-3 overflow-auto bg-fundo p-4">
                    {conversaSelecionada.mensagens.map((mensagem) => {
                      const recebida = obterDirecaoMensagem(mensagem) === 'recebida';
                      const nota = obterDirecaoMensagem(mensagem) === 'nota';
                      const ultimoStatusMeta = obterUltimoStatusMeta(mensagem.payload);
                      const statusEntregaWhatsapp = obterStatusEntregaWhatsapp(mensagem, ultimoStatusMeta);
                      const canalDaMensagem = !nota ? obterCanalDaMensagem(mensagem, canais) : undefined;
                      return (
                        <div key={mensagem.id} className={`flex ${nota ? 'justify-center' : recebida ? 'justify-start' : 'justify-end'}`}>
                          <div
                            className={`max-w-[78%] rounded-lg border px-3 py-2 text-sm shadow-sm ${
                              nota ? 'border-alerta-borda bg-alerta-suave' : recebida ? 'border-linha bg-white' : 'border-sucesso-borda bg-sucesso-suave'
                            }`}
                          >
                            <p className="break-words">{resumirMensagem(mensagem, templates)}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-texto-suave">
                              <span>{nota ? 'Nota interna' : recebida ? 'Recebida' : 'Enviada'} {formatarDataIso(mensagem.criadoEm) ?? 'sem data'}</span>
                              {conversaSelecionada.canaisUsados.length > 1 && canalDaMensagem ? (
                                <span className="rounded-sm border border-linha bg-white px-1.5 py-0.5">{canalDaMensagem}</span>
                              ) : null}
                              <span className={`rounded-sm border px-1.5 py-0.5 ${corStatusMensagem(mensagem.status)}`}>{rotuloStatusMensagem(mensagem.status)}</span>
                              {nota ? (
                                <span className="rounded-sm border border-alerta-borda bg-white px-1.5 py-0.5 text-alerta-forte">
                                  {obterTextoPayload(mensagem.payload, 'statusAtendimento') === 'resolvido' ? 'resolvido' : 'acompanhamento'}
                                </span>
                              ) : null}
                              {!recebida && statusEntregaWhatsapp ? (
                                <span className={`rounded-sm border px-1.5 py-0.5 ${corStatusMeta(statusEntregaWhatsapp)}`}>
                                  Entrega: {formatarStatusMeta(statusEntregaWhatsapp)}
                                </span>
                              ) : null}
                            </div>
                            {mensagem.status === 'falhou' ? (
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <p className="text-xs font-medium text-perigo-forte">Não foi possível concluir o envio.</p>
                                <Botao type="button" variante="fantasma" onClick={() => prepararRespostaWhatsapp(conversaSelecionada, mensagem)}>
                                  <RefreshCcw size={14} />
                                  Tentar novamente
                                </Botao>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <EstadoVazio titulo="Selecione uma conversa." />
              )}
            </div>
          </div>
        ) : (
          <EstadoVazio titulo="Nenhuma conversa carregada." />
        )}
      </Cartao>

      <Cartao>
        <CartaoCabecalho>
          <CartaoTitulo>Mensagens recentes</CartaoTitulo>
        </CartaoCabecalho>
        <div tabIndex={0} aria-label="Lista de mensagens recentes" className="max-h-[420px] divide-y divide-linha overflow-auto">
          {mensagens.length ? (
            mensagens.map((mensagem) => {
              const canalMensagem = obterCanal(canais, mensagem);
              const ultimoStatusMeta = obterUltimoStatusMeta(mensagem.payload);
              const statusEntregaWhatsapp = obterStatusEntregaWhatsapp(mensagem, ultimoStatusMeta);
              const direcao = obterDirecaoMensagem(mensagem);
              const destino = obterContatoMensagem(mensagem, ultimoStatusMeta);
              const criadoEm = formatarDataIso(mensagem.criadoEm);
              const enviadoEm = formatarDataIso(mensagem.enviadoEm);

              return (
                <div key={mensagem.id} className="grid gap-3 px-4 py-3 text-sm lg:grid-cols-[1fr_160px_170px] lg:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="truncate">{canalMensagem?.nome ?? nomeCanal(canais, mensagem)}</strong>
                      <span className="rounded-sm bg-superficie-hover px-2 py-1 text-xs font-semibold text-texto-suave">
                        {nomeTemplate(templates, mensagem)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-texto-suave">{destino}</p>
                    <p className="mt-1 truncate text-xs text-texto-suave">
                      {direcao === 'nota' ? 'Nota interna' : direcao === 'recebida' ? 'Recebida' : 'Criada'} {criadoEm ?? 'sem data'}{enviadoEm ? `, enviada ${enviadoEm}` : ''}
                    </p>
                    {direcao === 'recebida' || direcao === 'nota' ? (
                      <p className="mt-1 break-words text-xs text-texto-suave">{resumirMensagem(mensagem, templates)}</p>
                    ) : null}
                    {mensagem.status === 'falhou' ? <p className="mt-1 text-xs font-medium text-perigo-forte">Não foi possível concluir o envio.</p> : null}
                  </div>
                  <span
                    className={`w-fit rounded-sm border px-2 py-1 text-xs font-semibold ${corStatusMensagem(mensagem.status)}`}
                  >
                    {mensagem.status}
                  </span>
                  {canalMensagem?.tipo === 'whatsapp' && direcao !== 'recebida' ? (
                    <span
                      className={`w-fit rounded-sm border px-2 py-1 text-xs font-semibold ${corStatusMeta(statusEntregaWhatsapp)}`}
                    >
                      Meta: {formatarStatusMeta(statusEntregaWhatsapp)}
                    </span>
                  ) : direcao === 'recebida' ? (
                    <span className="w-fit rounded-sm border border-sucesso-borda bg-sucesso-suave px-2 py-1 text-xs font-semibold text-sucesso-forte">
                      Entrada
                    </span>
                  ) : direcao === 'nota' ? (
                    <span className="w-fit rounded-sm border border-alerta-borda bg-alerta-suave px-2 py-1 text-xs font-semibold text-alerta-forte">
                      Nota interna
                    </span>
                  ) : (
                    <span className="w-fit rounded-sm border border-linha bg-white px-2 py-1 text-xs font-semibold text-texto-suave">
                      {canalMensagem?.tipo ?? 'canal'}
                    </span>
                  )}
                </div>
              );
            })
          ) : (
            <EstadoVazio titulo="Nenhuma mensagem persistida." />
          )}
        </div>
      </Cartao>
      </div>
      ) : null}
      <ModalConfirmacao
        aberto={Boolean(confirmacaoOptOut)}
        titulo="Paciente optou por não receber neste canal"
        mensagem={confirmacaoOptOut ?? ''}
        rotuloConfirmar="Enviar mesmo assim"
        rotuloCancelar="Cancelar"
        confirmando={salvando}
        aoCancelar={() => setConfirmacaoOptOut(null)}
        aoConfirmar={() => void dispararMensagemFormulario(true)}
      />
    </section>
  );
}
