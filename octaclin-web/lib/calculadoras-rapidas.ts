/**
 * Contas das calculadoras rápidas. Nenhuma classifica nem recomenda: mostram o número e a conta.
 * Ficam desligadas (`OCTACLIN_WEB_CALCULADORAS_RAPIDAS`) até uma nutricionista conferir as fórmulas e as medidas.
 */
export const ML_POR_MEDIDA = { 'colher de chá': 5, 'colher de sobremesa': 10, 'colher de sopa': 15, 'copo americano': 190, xícara: 240 } as const;
export type Medida = keyof typeof ML_POR_MEDIDA;
export const KJ_POR_KCAL = 4.184;

/** Aceita vírgula ou ponto decimal. Vazio, texto, zero e negativo não viram número. */
export function lerNumero(texto: string): number | undefined {
  const limpo = texto.trim();
  if (!/^\d+([.,]\d+)?$/.test(limpo)) return undefined;
  const numero = Number(limpo.replace(',', '.'));
  return numero > 0 ? numero : undefined;
}

const entre = (valor: number | undefined, minimo: number, maximo: number) => (valor !== undefined && valor >= minimo && valor <= maximo ? valor : undefined);

/** Peso (kg) dividido pela altura (m) ao quadrado. Altura em centímetros, para não confundir 1,70 com 170. */
export function calcularImc(pesoKg: number | undefined, alturaCm: number | undefined): number | undefined {
  const peso = entre(pesoKg, 1, 500);
  const altura = entre(alturaCm, 40, 250);
  return peso === undefined || altura === undefined ? undefined : peso / (altura / 100) ** 2;
}

/** Peso (kg) vezes os mililitros por quilo que a profissional escolheu. */
export function calcularAguaMl(pesoKg: number | undefined, mlPorKg: number | undefined): number | undefined {
  const peso = entre(pesoKg, 1, 500);
  const fator = entre(mlPorKg, 1, 200);
  return peso === undefined || fator === undefined ? undefined : peso * fator;
}

export function medidaEmMl(quantidade: number | undefined, medida: Medida): number | undefined {
  return quantidade === undefined ? undefined : quantidade * ML_POR_MEDIDA[medida];
}

export function kcalEmKj(kcal: number | undefined): number | undefined {
  return kcal === undefined ? undefined : kcal * KJ_POR_KCAL;
}
