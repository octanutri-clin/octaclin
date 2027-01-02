/** Divide o modo de preparo em passos: uma linha por passo, sem o número ou o marcador que a pessoa digitou. */
export function passosDaReceita(instrucoes: string | null | undefined): string[] {
  return (instrucoes ?? '').split(/\r?\n/)
    .map((linha) => linha.trim().replace(/^(?:\d{1,2}[.)ºª-]\s+|passo\s+\d{1,2}\s*[:.-]\s*|[-•*]\s+)/i, '').trim())
    .filter(Boolean);
}

/** `mm:ss`, ou `h:mm:ss` a partir de uma hora. Arredonda para cima: o zero só aparece quando acabou. */
export function relogio(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const horas = Math.floor(total / 3600);
  const dois = (valor: number) => String(valor).padStart(2, '0');
  const resto = `${dois(Math.floor((total % 3600) / 60))}:${dois(total % 60)}`;
  return horas ? `${horas}:${resto}` : resto;
}

/** Minutos digitados no cronômetro: inteiro de 1 a 300. */
export function minutosValidos(texto: string): number | null {
  const valor = texto.trim();
  if (!/^\d{1,3}$/.test(valor)) return null;
  const minutos = Number(valor);
  return minutos >= 1 && minutos <= 300 ? minutos : null;
}
