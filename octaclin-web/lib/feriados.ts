/** Domingo de Páscoa (calendário gregoriano, algoritmo de Meeus/Jones/Butcher). */
function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const resto = h + l - 7 * m + 114;
  return new Date(ano, Math.floor(resto / 31) - 1, (resto % 31) + 1);
}

const FIXOS: Record<string, string> = {
  '1-1': 'Confraternização Universal',
  '4-21': 'Tiradentes',
  '5-1': 'Dia do Trabalho',
  '9-7': 'Independência do Brasil',
  '10-12': 'Nossa Senhora Aparecida',
  '11-2': 'Finados',
  '11-15': 'Proclamação da República',
  '12-25': 'Natal'
};

/**
 * Feriado nacional do dia, pelo calendário local. Só informa: não bloqueia a agenda.
 * Ponto facultativo (Carnaval, Corpus Christi) e feriado estadual ou municipal ficam fora.
 */
export function feriadoNacional(dia: Date): string | undefined {
  const fixo = FIXOS[`${dia.getMonth() + 1}-${dia.getDate()}`];
  if (fixo) return fixo;
  // Nacional desde a Lei 14.759/2023.
  if (dia.getMonth() === 10 && dia.getDate() === 20 && dia.getFullYear() >= 2024) return 'Consciência Negra';
  const domingo = pascoa(dia.getFullYear());
  const sexta = new Date(domingo.getFullYear(), domingo.getMonth(), domingo.getDate() - 2);
  return dia.getMonth() === sexta.getMonth() && dia.getDate() === sexta.getDate() ? 'Sexta-feira Santa' : undefined;
}
