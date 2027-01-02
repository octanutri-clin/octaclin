export type Sentido = 'crescente' | 'decrescente';
export interface Ordem<C extends string> { coluna: C; sentido: Sentido }

/** Primeiro toque: crescente. Segundo: decrescente. Terceiro: volta à ordem original. */
export function proximaOrdem<C extends string>(atual: Ordem<C> | null, coluna: C): Ordem<C> | null {
  if (atual?.coluna !== coluna) return { coluna, sentido: 'crescente' };
  return atual.sentido === 'crescente' ? { coluna, sentido: 'decrescente' } : null;
}

/** Não muda a lista recebida. Sem valor fica sempre no fim, nos dois sentidos. */
export function ordenarPor<T>(itens: readonly T[], valorDe: (item: T) => string | number | null | undefined, sentido: Sentido): T[] {
  const fator = sentido === 'crescente' ? 1 : -1;
  const vazio = (valor: unknown) => valor === null || valor === undefined || valor === '';
  return itens
    .map((item) => ({ item, valor: valorDe(item) }))
    .sort((a, b) => {
      if (vazio(a.valor) || vazio(b.valor)) return Number(vazio(a.valor)) - Number(vazio(b.valor));
      if (typeof a.valor === 'number' && typeof b.valor === 'number') return fator * (a.valor - b.valor);
      return fator * String(a.valor).localeCompare(String(b.valor), 'pt-BR', { numeric: true, sensitivity: 'base' });
    })
    .map(({ item }) => item);
}
