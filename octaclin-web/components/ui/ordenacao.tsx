'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { ordenarPor, proximaOrdem, type Ordem } from '@/lib/ordenar';
import { cn } from '@/lib/utils';

export type ValoresOrdenacao<T, C extends string> = Record<C, (item: T) => string | number | null | undefined>;

/** Ordena o que já está na tela. Não pede nada ao servidor: numa lista em páginas, vale só para a página aberta. */
export function useOrdenacao<T, C extends string>(itens: readonly T[], valores: ValoresOrdenacao<T, C>) {
  const [ordem, setOrdem] = useState<Ordem<C> | null>(null);
  const ordenados = useMemo(
    () => (ordem ? ordenarPor(itens, valores[ordem.coluna], ordem.sentido) : [...itens]),
    [itens, valores, ordem]
  );
  return { ordenados, ordem, alternar: (coluna: C) => setOrdem((atual) => proximaOrdem(atual, coluna)) };
}

export const ariaOrdem = <C extends string>(ordem: Ordem<C> | null, coluna: C) =>
  ordem?.coluna !== coluna ? 'none' as const : ordem.sentido === 'crescente' ? 'ascending' as const : 'descending' as const;

export function TituloOrdenavel<C extends string>({ coluna, ordem, aoAlternar, className, children }: {
  coluna: C;
  ordem: Ordem<C> | null;
  aoAlternar: (coluna: C) => void;
  className?: string;
  children: ReactNode;
}) {
  const sentido = ordem?.coluna === coluna ? ordem.sentido : null;
  const Icone = sentido === 'crescente' ? ArrowUp : sentido === 'decrescente' ? ArrowDown : ArrowUpDown;
  return (
    <button
      type="button"
      onClick={() => aoAlternar(coluna)}
      className={cn(
        // `relative` prende o texto só de leitor de tela na tabela que rola; solto, ele alargava a página no celular.
        'relative inline-flex min-h-6 items-center gap-1 rounded-sm text-left font-semibold uppercase hover:text-tinta focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria',
        sentido ? 'text-tinta' : '',
        className
      )}
    >
      {children}
      <Icone size={13} aria-hidden="true" className={sentido ? '' : 'opacity-60'} />
      <span className="sr-only">{sentido ? `(em ordem ${sentido})` : '(ordenar)'}</span>
    </button>
  );
}
