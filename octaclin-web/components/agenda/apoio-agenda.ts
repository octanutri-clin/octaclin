/** Textos, datas e situações das consultas na agenda, sem tela. */
import { feriadoNacional } from '@/lib/feriados';
import { LinkAgendamentoPublicoApi } from '@/lib/agendamento-publico-api';
import { PacienteResumo, ProfissionalResumo } from '@/lib/cadastros-api';
import {
  ConsultaAgendaApi,
  ModalidadeConsulta,
  NotificacoesConsultaAgenda,
  FormaPagamentoConsulta,
  ROTULOS_FORMA_PAGAMENTO
} from '@/lib/agenda-api';

export const FORMAS_PAGAMENTO = Object.keys(ROTULOS_FORMA_PAGAMENTO).filter(
  // Pacote nao e escolha manual: vem de consulta vinculada a pacote de sessoes.
  (forma): forma is FormaPagamentoConsulta => forma !== 'pacote'
);

export interface FormularioAgenda {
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

export const formularioInicial: FormularioAgenda = {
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

export function valorDatetimeLocal(data: Date) {
  const deslocamento = data.getTimezoneOffset() * 60 * 1000;
  return new Date(data.getTime() - deslocamento).toISOString().slice(0, 16);
}

export function proximoHorarioPadrao() {
  const data = new Date();
  data.setDate(data.getDate() + 1);
  data.setHours(9, 0, 0, 0);
  return valorDatetimeLocal(data);
}

export function formatarDataHora(valor: string) {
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

export function duracaoConsultaMinutos(consulta: ConsultaAgendaApi) {
  const inicio = new Date(consulta.inicioEm).getTime();
  const fim = new Date(consulta.fimEm).getTime();
  if (Number.isNaN(inicio) || Number.isNaN(fim) || fim <= inicio) return 50;
  return Math.round((fim - inicio) / 60000);
}

export function pacientePorId(pacientes: PacienteResumo[], id: string) {
  return pacientes.find((paciente) => paciente.id === id);
}

export function profissionalPorId(profissionais: ProfissionalResumo[], id?: string) {
  return profissionais.find((profissional) => profissional.id === id);
}

export function contatoEmail(contato?: string) {
  return contato?.includes('@') ? contato : '';
}

export function contatoWhatsapp(contato?: string) {
  if (!contato || contato.includes('@')) return '';
  return contato.replace(/\D/g, '');
}

export const MOTIVO_CONSULTA_PASSADA = 'consulta_passada';

export const MOTIVO_ENVIO_PARADO = 'envio_parado';

export const MOTIVO_CANAL_RECUSADO = 'preferencia_desativada';

export function statusNotificacao(notificacoes: NotificacoesConsultaAgenda, canal: 'email' | 'whatsapp') {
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

export const MOTIVO_EVENTO_GOOGLE_CANCELADO = 'evento_google_cancelado';

export function statusGoogle(consulta: ConsultaAgendaApi, conectado?: boolean) {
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

export function integracoesPrecisamAtencao(consulta: ConsultaAgendaApi, googleConectado?: boolean) {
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

export function statusLembrete(notificacoes: NotificacoesConsultaAgenda) {
  const lembrete = notificacoes?.lembrete24h;
  if (lembrete?.status === 'processado') return 'Lembrete 24h enviado';
  if (lembrete?.status === 'ignorado') return 'Lembrete ignorado';
  if (lembrete?.status === 'falhou') return 'Lembrete falhou';
  return 'Lembrete pendente';
}

export function statusConfirmacao(notificacoes: NotificacoesConsultaAgenda) {
  const confirmacao = notificacoes?.confirmacaoPaciente;
  if (confirmacao?.status === 'confirmada') return 'Paciente confirmou';
  return 'Aguardando confirmação';
}

export function rotuloStatusConsulta(status: ConsultaAgendaApi['status']) {
  const rotulos: Record<ConsultaAgendaApi['status'], string> = {
    agendada: 'Agendada',
    reagendada: 'Reagendada',
    concluida: 'Concluída',
    falta: 'Falta',
    cancelada: 'Cancelada'
  };
  return rotulos[status];
}

export function origemCancelamentoConsulta(consulta: ConsultaAgendaApi): 'profissional' | 'paciente' | 'google' | undefined {
  const historico = Array.isArray((consulta.payload as { historico?: unknown })?.historico)
    ? ((consulta.payload as { historico: unknown[] }).historico as Array<Record<string, unknown>>)
    : [];
  const ultimo = historico[historico.length - 1];
  const origem = ultimo?.origem;
  return origem === 'profissional' || origem === 'paciente' || origem === 'google' ? origem : undefined;
}

export function rotuloStatusConsultaCompleto(consulta: ConsultaAgendaApi) {
  if (consulta.status !== 'cancelada') return rotuloStatusConsulta(consulta.status);
  const origem = origemCancelamentoConsulta(consulta);
  if (origem === 'paciente') return 'Desmarcada pelo paciente';
  if (origem === 'profissional') return 'Cancelada pelo profissional';
  if (origem === 'google') return 'Cancelada na Google Agenda';
  return rotuloStatusConsulta(consulta.status);
}

export function consultaAtiva(consulta: ConsultaAgendaApi) {
  return consulta.status === 'agendada' || consulta.status === 'reagendada';
}

/** Alinhado ao lembrete de 24h ja existente: cobre o dobro da janela dele. */
export const JANELA_NAO_CONFIRMADAS_MS = 48 * 60 * 60 * 1000;

export function consultaNaoConfirmada(consulta: ConsultaAgendaApi, agora: number) {
  if (!consultaAtiva(consulta)) return false;
  const inicio = new Date(consulta.inicioEm).getTime();
  if (Number.isNaN(inicio) || inicio <= agora || inicio > agora + JANELA_NAO_CONFIRMADAS_MS) return false;
  return !consulta.notificacoes?.confirmacaoPaciente;
}

export function descricaoLinkPublico(linkPublico: LinkAgendamentoPublicoApi | null) {
  if (!linkPublico) return 'Nenhum link ativo. Rotacione para gerar o primeiro endereço público.';
  return linkPublico.urlPublica ?? linkPublico.mensagemUrlPublica;
}

/** Texto da confirmação ao soltar a consulta em outro horário. */
export function descreverMudancaDeHorario(consulta: ConsultaAgendaApi, novoInicio: Date) {
  const feriado = feriadoNacional(novoInicio);
  return `${consulta.pacienteNome ?? consulta.titulo}: de ${formatarDataHora(consulta.inicioEm)} para ${formatarDataHora(novoInicio.toISOString())}. Duração, local e modalidade continuam iguais.${feriado ? ` O novo dia é feriado nacional: ${feriado}.` : ''}`;
}
