'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import { Palette } from 'lucide-react';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { aplicarAparencia, lerAparencia, mudarAparencia, retirarAparencia, type Aparencia, type Letra, type Tema } from '@/lib/aparencia-portal';

const OPCOES_LETRA: { valor: Letra; rotulo: string }[] = [
  { valor: 'normal', rotulo: 'Normal' },
  { valor: 'grande', rotulo: 'Grande' },
  { valor: 'maior', rotulo: 'Maior' }
];
const OPCOES_TEMA: { valor: Tema; rotulo: string }[] = [
  { valor: 'claro', rotulo: 'Claro' },
  { valor: 'escuro', rotulo: 'Escuro' },
  { valor: 'aparelho', rotulo: 'Igual ao aparelho' }
];

// No servidor não há layout para medir; o aviso do React só valeria lá.
const useAntesDePintar = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Mantém a aparência escolhida enquanto a pessoa está no portal. */
export function AplicarAparenciaPortal() {
  useAntesDePintar(() => {
    const aplicar = () => aplicarAparencia(lerAparencia());
    const aparelhoEscuro = window.matchMedia('(prefers-color-scheme: dark)');
    aplicar();
    aparelhoEscuro.addEventListener('change', aplicar);
    return () => {
      aparelhoEscuro.removeEventListener('change', aplicar);
      retirarAparencia();
    };
  }, []);
  return null;
}

function Escolha<T extends string>({ legenda, nome, opcoes, atual, aoEscolher }: { legenda: string; nome: string; opcoes: { valor: T; rotulo: string }[]; atual?: T; aoEscolher: (valor: T) => void }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium text-tinta">{legenda}</legend>
      <div className="flex flex-wrap gap-2">
        {opcoes.map(({ valor, rotulo }) => (
          <label key={valor} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-linha bg-superficie px-3 py-2 text-sm font-medium">
            <input type="radio" name={nome} value={valor} checked={atual === valor} onChange={() => aoEscolher(valor)} className="h-4 w-4 accent-primaria" />
            {rotulo}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Tamanho da letra e cores da tela, guardados só neste aparelho. */
export function AparenciaPortal() {
  const [aparencia, setAparencia] = useState<Aparencia | null>(null);
  const [guardada, setGuardada] = useState(true);

  useEffect(() => { setAparencia(lerAparencia()); }, []);

  function escolher(mudanca: Partial<Aparencia>) {
    const proxima = { ...lerAparencia(), ...aparencia, ...mudanca };
    setAparencia(proxima);
    setGuardada(mudarAparencia(proxima));
  }

  return (
    <Cartao>
      <CartaoCabecalho>
        <CartaoTitulo icone={<Palette className="h-4 w-4" />}>Aparência</CartaoTitulo>
      </CartaoCabecalho>
      <CartaoConteudo className="grid gap-4">
        <Escolha legenda="Tamanho da letra" nome="aparencia-letra" opcoes={OPCOES_LETRA} atual={aparencia?.letra} aoEscolher={(letra) => escolher({ letra })} />
        <Escolha legenda="Cores da tela" nome="aparencia-tema" opcoes={OPCOES_TEMA} atual={aparencia?.tema} aoEscolher={(tema) => escolher({ tema })} />
        <p role="status" className="text-sm text-texto-suave">
          {guardada ? 'A escolha vale só neste aparelho. O papel impresso continua com fundo branco.' : 'Não foi possível guardar a escolha neste navegador. Ela vale até você fechar o portal.'}
        </p>
      </CartaoConteudo>
    </Cartao>
  );
}
