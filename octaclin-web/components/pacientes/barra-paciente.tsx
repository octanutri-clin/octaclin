'use client';

import { type RefObject, useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { Botao } from '@/components/ui/botao';

/** Nome do paciente sempre à vista: faixa fina que aparece quando o cabeçalho da ficha sai da tela. */
export function BarraPaciente({ cabecalhoRef, nome, idade }: { cabecalhoRef: RefObject<HTMLElement | null>; nome: string; idade?: string }) {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const cabecalho = cabecalhoRef.current;
    if (!cabecalho) return;
    const observador = new IntersectionObserver(([entrada]) => setVisivel(!entrada.isIntersecting && entrada.boundingClientRect.top < 0));
    observador.observe(cabecalho);
    return () => observador.disconnect();
  }, [cabecalhoRef]);

  useEffect(() => {
    if (!visivel) return;
    // O campo focado pelo teclado não pode parar atrás da faixa (WCAG 2.4.11).
    document.documentElement.style.scrollPaddingTop = '4rem';
    return () => { document.documentElement.style.scrollPaddingTop = ''; };
  }, [visivel]);

  return (
    <div className="sticky top-0 z-20 -mb-4 h-0">
      {visivel ? (
        <div data-testid="barra-paciente" className="absolute inset-x-0 top-0 flex items-center gap-3 rounded-b-md border border-t-0 border-linha bg-white py-1 pl-4 pr-1 shadow-sm">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-tinta">
            {nome}{idade ? <span className="font-normal text-texto-suave"> · {idade}</span> : null}
          </p>
          <Botao type="button" variante="fantasma" className="w-11 shrink-0 px-0" aria-label="Ir ao início da ficha" title="Ir ao início da ficha" onClick={() => {
            cabecalhoRef.current?.scrollIntoView({ block: 'start' });
            cabecalhoRef.current?.focus({ preventScroll: true });
          }}>
            <ArrowUp size={16} />
          </Botao>
        </div>
      ) : null}
    </div>
  );
}
