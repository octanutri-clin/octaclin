interface ConsultaParaMensagem {
  pacienteNome?: string;
  profissionalNome?: string;
  inicioEm: string;
  timezone: string;
  modalidade: 'presencial' | 'online';
  local?: string;
}

/** Texto de confirmação para a equipe copiar e mandar. Sem motivo, observação nem link da sala. */
export function montarMensagemConfirmacao(consulta: ConsultaParaMensagem): string {
  const data = new Date(consulta.inicioEm);
  const formatar = (opcoes: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { ...opcoes, timeZone: consulta.timezone }).format(data);
  const nome = consulta.pacienteNome?.trim().split(/\s+/)[0];
  const profissional = consulta.profissionalNome?.trim();
  const local = consulta.local?.trim();
  return [
    nome ? `Olá, ${nome}!` : 'Olá!',
    `Sua consulta${profissional ? ` com ${profissional}` : ''} é ${formatar({ weekday: 'long', day: '2-digit', month: '2-digit' })}, às ${formatar({ hour: '2-digit', minute: '2-digit' })}.`,
    consulta.modalidade === 'online' ? 'Será online. O link da sala aparece no portal 1 hora antes.' : local ? `Local: ${local}.` : undefined,
    'Você confirma a presença?'
  ].filter(Boolean).join('\n');
}
