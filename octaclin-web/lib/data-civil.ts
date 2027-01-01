/**
 * Dia de hoje no relógio de quem usa (`AAAA-MM-DD`), para preencher campos de data.
 * `toISOString()` responde em UTC: no Brasil, depois das 21h, já seria o dia seguinte.
 */
export function dataCivilDeHoje(agora = new Date()): string {
  const doisDigitos = (valor: number) => String(valor).padStart(2, '0');
  return `${agora.getFullYear()}-${doisDigitos(agora.getMonth() + 1)}-${doisDigitos(agora.getDate())}`;
}
