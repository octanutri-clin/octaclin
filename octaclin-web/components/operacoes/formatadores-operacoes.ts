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

export function rotuloOrigemFalha(origem: FalhaComunicacaoOperacional['origem']) {
  const mapa: Record<FalhaComunicacaoOperacional['origem'], string> = {
    mensagem: 'Mensagem',
    outbox: 'Outbox',
    google_calendar: 'Google Calendar'
  };
  return mapa[origem];
}

/** O que aconteceu e o que fazer com o evento que o OctaClin não conseguiu apagar no Google. */
export function orientacaoEventoGoogle(motivo: MotivoEventoGoogleBloqueado) {
  const mapa: Record<MotivoEventoGoogleBloqueado, string> = {
    sem_conexao:
      'Não há Google Agenda conectado para esta consulta, e o OctaClin não consegue saber se um evento foi criado antes. Se a clínica nunca usou o Google Agenda, não há o que apagar. Se já usou, procure o evento na conta daquela época e apague.',
    google_desconectado:
      'O Google Agenda do profissional está desconectado. Peça para ele reconectar na tela Agenda: o OctaClin apaga sozinho. Ou ele mesmo apaga o evento no Google.',
    conexao_trocada:
      'O evento foi criado em outra conta do Google, diferente da conectada hoje. Peça para o profissional abrir a conta que usava antes e apagar o evento, se ele ainda existir.',
    conta_desconhecida:
      'O OctaClin já procurou na agenda conectada hoje e apagou o que achou, mas não sabe em qual conta do Google o evento foi criado. Se a agenda sempre foi desta mesma conta, não falta apagar nada. Se a conta já foi trocada, peça para o profissional conferir na anterior.',
    falha_google_calendar:
      'O Google recusou o pedido ou não respondeu em várias tentativas. Peça para o profissional abrir o Google Agenda e apagar o evento, se ele ainda existir.',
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
    concluida: 'Concluida',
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
    concluida: 'Concluida',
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
    atencao: 'Atencao',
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
