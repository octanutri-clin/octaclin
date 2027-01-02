const emUtc = (data: Date) => data.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/**
 * Arquivo de calendário (.ics) de uma consulta. O calendário do celular sincroniza com outros serviços e aparece na tela bloqueada:
 * por isso vai só "Consulta", sem clínica, profissional, local, link ou motivo.
 */
export function montarEventoCalendario(inicioEm: string, fimEm: string, agora = new Date()): string {
  const inicio = emUtc(new Date(inicioEm));
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OctaClin//Portal//PT-BR',
    'BEGIN:VEVENT',
    // O mesmo horário gera o mesmo evento: adicionar de novo não duplica.
    `UID:consulta-${inicio}@octaclin`,
    `DTSTAMP:${emUtc(agora)}`,
    `DTSTART:${inicio}`,
    `DTEND:${emUtc(new Date(fimEm))}`,
    'SUMMARY:Consulta',
    'DESCRIPTION:Veja os detalhes no portal.',
    'END:VEVENT',
    'END:VCALENDAR',
    ''
  ].join('\r\n');
}
