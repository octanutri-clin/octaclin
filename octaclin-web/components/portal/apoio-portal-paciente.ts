/** Textos, datas e contas do portal do paciente, sem tela. */
import {
  CheckinRapidoPacienteApi,
  HumorCheckinRapidoPaciente,
  CanalPreferidoComunicacaoPaciente,
  PortalPacienteApi
} from '@/lib/portal-api';
import { ehSessaoEncerrada } from '@/components/portal/entrar-novamente';
import { montarEventoCalendario } from '@/lib/evento-calendario';
import { mensagemErro, mensagemErroAcao } from '@/lib/erros-interface';

export interface FormularioPerfilPaciente {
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

export interface ItemLinhaTempoPortal {
  id: string;
  tipo: string;
  titulo: string;
  descricao: string;
  data?: string;
}

export interface FormularioCheckinRapido {
  humor: HumorCheckinRapidoPaciente;
  adesaoPlano: string;
  sintomas: string;
  observacoes: string;
}

export const formularioPerfilVazio: FormularioPerfilPaciente = {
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

export const formularioCheckinInicial: FormularioCheckinRapido = {
  humor: 'bem',
  adesaoPlano: '80',
  sintomas: '',
  observacoes: ''
};

/** Mesmo limite do backend (`dtos-conversa-portal-paciente.ts`). */
export const LIMITE_MENSAGEM = 5000;

/** O histórico abre curto; o botão mostra o restante que o servidor já mandou. */
export const NOTIFICACOES_INICIAIS = 6;

export interface ErroTela {
  mensagem: string;
  sessaoEncerrada: boolean;
  /** Falha de uma leitura automática: não tira o foco de onde a pessoa está. */
  semFoco?: boolean;
}

export function descreverErro(erro: unknown, padrao: string): ErroTela {
  return { mensagem: mensagemErroAcao(erro, padrao), sessaoEncerrada: ehSessaoEncerrada(erro) };
}

/** Falha ao abrir ou baixar: nada foi enviado, então não há o que conferir. */
export function descreverErroLeitura(erro: unknown, padrao: string): ErroTela {
  return { mensagem: mensagemErro(erro, padrao), sessaoEncerrada: ehSessaoEncerrada(erro) };
}

/** Sem resposta, ou com erro do servidor no meio do caminho, a mensagem pode ter sido gravada. */
export function envioSemResposta(erro: unknown): boolean {
  return erro instanceof TypeError || (typeof erro === 'object' && erro !== null && 'status' in erro && Number(erro.status) >= 500);
}

export function formatarQuantidade(valor: number) {
  return new Intl.NumberFormat('pt-BR').format(valor);
}

export const classeCampo =
  'h-10 rounded-md border border-linha bg-white px-3 text-sm outline-none focus:border-primaria focus:ring-2 focus:ring-primaria-suave';

export function formatarDataHora(valor?: string) {
  if (!valor) return 'Sem data';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return 'Sem data';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(data);
}

export function rotuloStatus(status: string) {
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

export function rotuloCanalNotificacao(canal: string) {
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

export function ehNotificacaoPendente(status: string) {
  return ['pendente', 'agendada', 'processando', 'em_fila'].includes(status);
}

/** O arquivo leva só "Consulta" e o horário: o calendário do celular pode aparecer na tela bloqueada. */
export function baixarEventoCalendario(inicioEm: string, fimEm: string) {
  const endereco = URL.createObjectURL(new Blob([montarEventoCalendario(inicioEm, fimEm)], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = endereco;
  link.download = 'consulta.ics';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
}

export function rotuloPrioridade(prioridade: string) {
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
export const CATEGORIAS_TAREFA_CONCLUIVEIS_PELO_PACIENTE = ['meta', 'tarefa'];

export function rotuloCategoriaTarefa(categoria: string) {
  const mapa: Record<string, string> = {
    meta: 'Meta',
    tarefa: 'Tarefa',
    checkin: 'Check-in',
    orientacao: 'Orientação'
  };
  return mapa[categoria] ?? categoria;
}

export function rotuloTipoMaterial(tipo: string) {
  const mapa: Record<string, string> = {
    link: 'Link',
    pdf_url: 'PDF',
    orientacao: 'Orientação'
  };
  return mapa[tipo] ?? tipo;
}

export function rotuloHumor(humor: string) {
  const mapa: Record<string, string> = {
    muito_bem: 'Muito bem',
    bem: 'Bem',
    neutro: 'Neutro',
    mal: 'Mal',
    muito_mal: 'Muito mal'
  };
  return mapa[humor] ?? humor;
}

export function rotuloConsentimento(tipo: string) {
  const mapa: Record<string, string> = {
    primeiro_acesso_paciente: 'Primeiro acesso',
    portal_paciente_lgpd: 'Portal do paciente',
    termos_uso: 'Termos de uso',
    politica_privacidade: 'Política de privacidade',
    consentimento_lgpd: 'Consentimento LGPD'
  };
  return mapa[tipo] ?? tipo;
}

export function rotuloTipoSolicitacaoLgpd(tipo: string) {
  const mapa: Record<string, string> = {
    retificacao: 'Retificação de dados',
    exclusao: 'Exclusão de dados'
  };
  return mapa[tipo] ?? tipo;
}

export function rotuloStatusSolicitacaoLgpd(status: string) {
  const mapa: Record<string, string> = {
    recebida: 'Recebida',
    em_tratamento: 'Em tratamento',
    concluida: 'Concluída',
    indeferida: 'Indeferida'
  };
  return mapa[status] ?? status;
}

export function formatarValor(valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return 'Sem resposta';
  if (Array.isArray(valor)) return valor.length ? valor.map(formatarValor).join(', ') : 'Sem resposta';
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (typeof valor === 'number') return new Intl.NumberFormat('pt-BR').format(valor);
  if (typeof valor === 'string') return valor;
  return JSON.stringify(valor);
}

export function montarFormularioPerfil(portal: PortalPacienteApi): FormularioPerfilPaciente {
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

export function versaoDocumentoLegal(portal: PortalPacienteApi, tipo: string): string {
  return portal.lgpd.documentosLegais?.find((documento) => documento.tipo === tipo)?.versao ?? portal.lgpd.versaoAtual;
}

export function timestampLinhaTempo(valor?: string) {
  if (!valor) return 0;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? 0 : data.getTime();
}

export function montarLinhaTempoPortal(portal: PortalPacienteApi): ItemLinhaTempoPortal[] {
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

export function atualizarPortalComCheckin(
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

export type ProximaAcao =
  | { tipo: 'formulario'; formulario: PortalPacienteApi['formulariosPendentes'][number] }
  | { tipo: 'tarefa'; tarefa: NonNullable<PortalPacienteApi['tarefasAcompanhamento']>[number] };

export function selecionarProximaAcao(portal: PortalPacienteApi): ProximaAcao | null {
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

export type SecaoPortal = 'inicio' | 'agenda' | 'checkins' | 'plano' | 'receitas' | 'formularios' | 'mensagens' | 'perfil' | 'privacidade' | 'mais' | 'restricoes';
