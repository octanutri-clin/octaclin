/** Idade em `hoje` (`AAAA-MM-DD`) a partir de `AAAA-MM-DD`. Antes dos dois anos, em meses. Data ausente, inválida ou futura não vira idade. */
export function descreverIdade(dataNascimento: string | undefined, hoje: string): string | undefined {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(dataNascimento ?? '');
  if (!partes) return undefined;
  const [ano, mes, dia] = partes.slice(1).map(Number);
  // 31 de fevereiro viraria 3 de março: data que não existe não vira idade.
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) return undefined;
  const [anoHoje, mesHoje, diaHoje] = hoje.split('-').map(Number);
  const meses = (anoHoje - ano) * 12 + mesHoje - mes - (diaHoje < dia ? 1 : 0);
  if (meses < 0) return undefined;
  if (meses === 0) return 'menos de 1 mês';
  if (meses < 24) return meses === 1 ? '1 mês' : `${meses} meses`;
  return `${Math.floor(meses / 12)} anos`;
}
