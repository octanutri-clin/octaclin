const TOLERANCIA_MIN = 60;

function emMinutos(horario?: string): number | undefined {
  const partes = /^(\d{2}):(\d{2})/.exec(horario ?? '');
  return partes ? Number(partes[1]) * 60 + Number(partes[2]) : undefined;
}

/** A refeição de agora (até uma hora antes ou depois do horário) ou, se não houver, a próxima do dia. */
export function refeicaoDoMomento(refeicoes: readonly { id: string; horarioLocal?: string }[], agora: Date): { id: string; momento: 'agora' | 'proxima' } | undefined {
  const minutoAtual = agora.getHours() * 60 + agora.getMinutes();
  const comHorario = refeicoes.flatMap((refeicao) => {
    const minuto = emMinutos(refeicao.horarioLocal);
    return minuto === undefined ? [] : [{ id: refeicao.id, minuto }];
  });
  const maisPerto = [...comHorario].sort((a, b) => Math.abs(a.minuto - minutoAtual) - Math.abs(b.minuto - minutoAtual))[0];
  if (maisPerto && Math.abs(maisPerto.minuto - minutoAtual) <= TOLERANCIA_MIN) return { id: maisPerto.id, momento: 'agora' };
  const proxima = comHorario.filter((refeicao) => refeicao.minuto > minutoAtual).sort((a, b) => a.minuto - b.minuto)[0];
  return proxima && { id: proxima.id, momento: 'proxima' };
}
