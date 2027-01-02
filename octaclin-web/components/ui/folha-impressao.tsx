'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Imprime só este conteúdo, mesmo quando a página tem outra folha. Basta montar: abre a impressão do navegador e avisa ao terminar.
 * Usa o mesmo isolamento do relatório factual (globals.css).
 */
export function FolhaImpressao({ rotulo, aoTerminar, children }: { rotulo: string; aoTerminar: () => void; children: ReactNode }) {
  const aoTerminarRef = useRef(aoTerminar);
  useEffect(() => { aoTerminarRef.current = aoTerminar; });

  useEffect(() => {
    const terminar = () => aoTerminarRef.current();
    document.body.setAttribute('data-food06-imprimindo', 'folha');
    window.addEventListener('afterprint', terminar, { once: true });
    const espera = window.setTimeout(() => window.print());
    return () => {
      window.clearTimeout(espera);
      window.removeEventListener('afterprint', terminar);
      document.body.removeAttribute('data-food06-imprimindo');
    };
  }, []);

  return createPortal(
    <section data-food06-exportacao="true" className="folha-documento hidden print:block" aria-label={rotulo}>{children}</section>,
    document.body
  );
}
