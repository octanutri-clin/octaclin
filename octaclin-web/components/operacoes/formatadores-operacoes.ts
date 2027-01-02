import {
  AcaoRetencaoDadosOperacional,
  AuditoriaOperacional,
  DadosOperacionais,
  FalhaComunicacaoOperacional,
  MotivoEventoGoogleBloqueado,
  SolicitacaoAssinaturaOperacional,
  SolicitacaoLgpdOperacional,
  StatusSolicitacaoLgpd
} from '@/lib/operacoes-api';

export function formatarData(valor?: string) {
  if (!valor) return '-';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(data);
}

/** Data e hora no fuso da consulta, com o nome do fuso: "01/07/2026, 12:00 (Horário Padrão de Brasília)". */
export function formatarDataNoFuso(valor: string, fuso: string) {
  const partes = (timeZone: string) => {
    const data = new Date(valor);
    const texto = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone }).format(data);
    const nome = new Intl.DateTimeFormat('pt-BR', { timeZone, timeZoneName: 'longGeneric' }).formatToParts(data).find(({ type }) => type === 'timeZoneName')?.value;
    return `${texto} (${nome ?? timeZone})`;
  };
  try {
    return partes(fuso);
  } catch {
    // Fuso que o navegador não conhece: mostra um que ele conhece, com o nome.
    return partes('UTC');
  }
}

export function rotuloOrigemFalha(origem: FalhaComunicacaoOperacional['origem']) {
  const mapa: Record<FalhaComunicacaoOperacional['origem'], string> = {
    mensagem: 'Mensagem',
    outbox: 'Outbox',
    google_calendar: 'Google Calendar'
  };
  return mapa[origem];
}

/** Uma tentativa posterior pode ter usado outra agenda: a data da consulta não limita a busca (R4-780-01). */
export const ONDE_PROCURAR_EVENTO_GOOGLE = 'em todas as agendas do Google que o OctaClin possa ter usado, de qualquer época e de qualquer conta';

/** O que aconteceu e o que fazer com o evento que o OctaClin não conseguiu apagar no Google. */
export function orientacaoEventoGoogle(motivo: MotivoEventoGoogleBloqueado) {
  const mapa: Record<MotivoEventoGoogleBloqueado, string> = {
    sem_conexao:
      `Não há Google Agenda conectado para esta consulta, e o OctaClin não sabe se um evento chegou a ser criado. Se a clínica nunca usou o Google Agenda com o OctaClin, não há o que apagar. Se já usou, procure o evento ${ONDE_PROCURAR_EVENTO_GOOGLE}, e apague onde achar.`,
    google_desconectado:
      `O Google Agenda do profissional está desconectado. Peça para ele reconectar na tela Agenda: o OctaClin tenta apagar de novo. Ou ele mesmo procura o evento ${ONDE_PROCURAR_EVENTO_GOOGLE}, e apaga onde achar.`,
    conexao_trocada:
      `O OctaClin usou outra agenda do Google nas tentativas de criar este evento, e só alcança a que está conectada hoje. Peça para o profissional procurar o evento ${ONDE_PROCURAR_EVENTO_GOOGLE}, e apagar onde achar. Se ele reconectar a anterior, o OctaClin tenta de novo.`,
    conta_desconhecida:
      `O OctaClin não conseguiu confirmar se este evento chegou a ser criado, nem em qual agenda ele pode estar. Peça para o profissional procurar ${ONDE_PROCURAR_EVENTO_GOOGLE}, e apagar onde achar. Se não der para conferir todas, deixe o evento nesta lista.`,
    falha_google_calendar:
      `A remoção deste evento ficou sem confirmação, mesmo depois de várias tentativas. Peça para o profissional procurar o evento ${ONDE_PROCURAR_EVENTO_GOOGLE}, e apagar onde achar.`,
    ficha_nao_eliminada: 'A ficha desta consulta não consta como eliminada. Não apague nada no Google e fale com o suporte.'
  };
  return mapa[motivo] ?? mapa.falha_google_calendar;
}

export function rotuloCanalFalha(canal: FalhaComunicacaoOperacional['canal']) {
  const mapa: Record<FalhaComunicacaoOperacional['canal'], string> = {
    email: 'E-mail',
    whatsapp: 'WhatsApp',
    push: 'Push',
    google_calendar: 'Google Calendar',
    outbox: 'Outbox',
    outro: 'Outro'
  };
  return mapa[canal];
}

export function resumirMetadados(metadados: AuditoriaOperacional['metadados']) {
  const pares = Object.entries(metadados ?? {});
  if (!pares.length) return '-';
  return pares.map(([chave, valor]) => `${chave}: ${String(valor)}`).join(' | ');
}

export function rotuloTipoLgpd(tipo: SolicitacaoLgpdOperacional['tipo']) {
  return tipo === 'retificacao' ? 'Retificacao' : 'Exclusao';
}

export function rotuloStatusLgpd(status: StatusSolicitacaoLgpd) {
  const mapa: Record<StatusSolicitacaoLgpd, string> = {
    recebida: 'Recebida',
    em_tratamento: 'Em tratamento',
    concluida: 'Concluída',
    indeferida: 'Indeferida'
  };
  return mapa[status];
}

export function classeStatusLgpd(status: StatusSolicitacaoLgpd) {
  const mapa: Record<StatusSolicitacaoLgpd, string> = {
    recebida: 'bg-superficie-hover text-primaria-forte',
    em_tratamento: 'bg-alerta-suave text-alerta-forte',
    concluida: 'bg-sucesso-suave text-sucesso-forte',
    indeferida: 'bg-perigo-suave text-perigo'
  };
  return mapa[status];
}

export function rotuloAcaoRetencao(acao: AcaoRetencaoDadosOperacional) {
  const mapa: Record<AcaoRetencaoDadosOperacional, string> = {
    preservar: 'Preservar',
    anonimizar: 'Anonimizar',
    excluir: 'Excluir',
    arquivar_exportar: 'Arquivar/exportar'
  };
  return mapa[acao];
}

export function pluralizarItensRetencao(total: number) {
  return `${total} ${total === 1 ? 'item vencido' : 'itens vencidos'}`;
}

export function rotuloPlano(plano: SolicitacaoAssinaturaOperacional['planoAtualId']) {
  const mapa: Record<SolicitacaoAssinaturaOperacional['planoAtualId'], string> = {
    gratuito: 'Gratuito',
    profissional: 'Profissional',
    clinica: 'Clínica',
    enterprise: 'Enterprise'
  };
  return mapa[plano];
}

export function rotuloStatusAssinatura(status: SolicitacaoAssinaturaOperacional['status']) {
  const mapa: Record<SolicitacaoAssinaturaOperacional['status'], string> = {
    pendente: 'Pendente',
    concluida: 'Concluída',
    cancelada: 'Cancelada'
  };
  return mapa[status];
}

export function classeStatusAssinatura(status: SolicitacaoAssinaturaOperacional['status']) {
  const mapa: Record<SolicitacaoAssinaturaOperacional['status'], string> = {
    pendente: 'bg-alerta-suave text-alerta-forte',
    concluida: 'bg-sucesso-suave text-sucesso-forte',
    cancelada: 'bg-perigo-suave text-perigo'
  };
  return mapa[status];
}

export function rotuloStatusAlertas(status: DadosOperacionais['alertasOperacionais']['status']) {
  const mapa: Record<DadosOperacionais['alertasOperacionais']['status'], string> = {
    ok: 'OK',
    informativo: 'Informativo',
    atencao: 'Atenção',
    critico: 'Critico'
  };
  return mapa[status];
}

export function classeSeveridadeAlerta(
  severidade: DadosOperacionais['alertasOperacionais']['itens'][number]['severidade']
) {
  const mapa: Record<DadosOperacionais['alertasOperacionais']['itens'][number]['severidade'], string> = {
    critico: 'border-perigo bg-perigo-suave text-perigo',
    atencao: 'border-alerta-borda bg-alerta-suave text-alerta-forte',
    informativo: 'border-primaria-suave bg-superficie text-primaria'
  };
  return mapa[severidade];
}

export function chaveSolicitacaoAssinatura(solicitacao: SolicitacaoAssinaturaOperacional) {
  return `${solicitacao.tenantId}:${solicitacao.solicitadoEm}:${solicitacao.planoDesejado ?? solicitacao.planoAtualId}`;
}
