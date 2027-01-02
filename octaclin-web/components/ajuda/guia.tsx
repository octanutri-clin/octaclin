import Image from 'next/image';
import type { ReactNode } from 'react';
import type { BlocoGuia } from '@/lib/guias.gerado';

const ancora = (texto: string) => `guia-${texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

/** `**negrito**` é a única marcação dentro das frases do guia. */
function comNegrito(texto: string): ReactNode[] {
  return texto.split('**').map((parte, indice) => (indice % 2 ? <strong key={indice}>{parte}</strong> : parte));
}

/** O mesmo guia rápido de `docs/product`, com índice. */
export function Guia({ blocos }: { blocos: BlocoGuia[] }) {
  const secoes = blocos.flatMap((bloco) => (bloco.tipo === 'secao' ? [bloco.texto] : []));
  return (
    <article className="grid min-w-0 gap-3 text-sm leading-relaxed text-tinta">
      {blocos.map((bloco, indice) => {
        switch (bloco.tipo) {
          case 'titulo':
            return (
              <header key={indice} className="grid gap-3">
                <h2 className="text-lg font-semibold">{bloco.texto}</h2>
                <nav aria-label="Assuntos do guia" className="flex flex-wrap gap-2">
                  {secoes.map((secao) => (
                    <a
                      key={secao}
                      href={`#${ancora(secao)}`}
                      className="inline-flex min-h-11 items-center rounded-md border border-linha bg-white px-3 text-sm text-primaria hover:bg-superficie-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria"
                    >
                      {secao}
                    </a>
                  ))}
                </nav>
              </header>
            );
          case 'secao':
            return <h3 key={indice} id={ancora(bloco.texto)} className="mt-4 scroll-mt-4 border-t border-linha pt-4 text-base font-semibold">{bloco.texto}</h3>;
          case 'imagem':
            return (
              <Image
                key={indice}
                src={`/guia/${bloco.arquivo}`}
                alt={bloco.texto}
                width={bloco.largura}
                height={bloco.altura}
                unoptimized
                className="h-auto w-auto max-w-full justify-self-start rounded-md border border-linha"
              />
            );
          case 'lista':
            return <ul key={indice} className="grid list-disc gap-1 pl-5">{bloco.itens.map((item) => <li key={item}>{comNegrito(item)}</li>)}</ul>;
          case 'passos':
            return <ol key={indice} className="grid list-decimal gap-1 pl-5">{bloco.itens.map((item) => <li key={item}>{comNegrito(item)}</li>)}</ol>;
          default:
            return <p key={indice}>{comNegrito(bloco.texto)}</p>;
        }
      })}
    </article>
  );
}
