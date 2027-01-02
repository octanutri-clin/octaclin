/** Alimentos do catálogo escolhidos há pouco. Só na memória do editor aberto: fechar o plano ou recarregar esquece. */
export const LIMITE_RECENTES = 6;

export function incluirRecente<T extends { id: string }>(recentes: readonly T[], alimento: T): T[] {
  return [alimento, ...recentes.filter((item) => item.id !== alimento.id)].slice(0, LIMITE_RECENTES);
}

/** Os recentes sobem ao topo; entre os demais, a ordem do servidor é mantida. */
export function recentesPrimeiro<T extends { id: string }>(resultados: readonly T[], usados: readonly { id: string }[]): T[] {
  const ordem = new Map(usados.map((item, indice) => [item.id, indice]));
  return resultados.filter((item) => ordem.has(item.id)).sort((a, b) => ordem.get(a.id)! - ordem.get(b.id)!)
    .concat(resultados.filter((item) => !ordem.has(item.id)));
}
