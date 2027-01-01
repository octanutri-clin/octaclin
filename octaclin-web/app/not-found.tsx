import type { Metadata } from 'next';
import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { classesBotao } from '@/components/ui/botao';

export const metadata: Metadata = { title: 'Página não encontrada | OctaClin' };

export default function PaginaNaoEncontrada() {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <SearchX size={28} className="text-texto-suave" aria-hidden="true" />
      <h1 className="text-lg font-semibold text-tinta">Página não encontrada</h1>
      <p className="text-sm text-texto-suave">
        O endereço pode ter sido digitado errado, ou a página mudou de lugar. Se você veio por um link recebido, confira se ele foi
        copiado inteiro.
      </p>
      {/* O endereço inicial leva cada pessoa à própria tela, ou ao acesso se a sessão acabou. */}
      <Link href="/" prefetch={false} className={classesBotao({ variante: 'primario', className: 'min-h-11' })}>
        Ir para o início
      </Link>
    </main>
  );
}
