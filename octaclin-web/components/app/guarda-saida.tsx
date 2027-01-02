'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ModalConfirmacao } from '@/components/ui/modal';
import { destinoQueDescarta, haAlteracoesNaoSalvas } from '@/lib/proteger-alteracoes-nao-salvas.mjs';

const EVENTO_SAIDA = 'octaclin:pedir-saida';

/** Para navegação por código (busca rápida): devolve true quando a saída ficou à espera de confirmação. */
export function pedirSaida(destino: string): boolean {
  if (!haAlteracoesNaoSalvas()) return false;
  window.dispatchEvent(new CustomEvent(EVENTO_SAIDA, { detail: destino }));
  return true;
}

/** Pergunta antes de um link do sistema descartar o que foi digitado e ainda não foi salvo. */
export function GuardaSaida() {
  const router = useRouter();
  const [destino, setDestino] = useState<string | null>(null);

  useEffect(() => {
    function aoClicar(evento: MouseEvent) {
      if (!haAlteracoesNaoSalvas()) return;
      const pedido = destinoQueDescarta(evento, window.location);
      if (!pedido) return;
      evento.preventDefault();
      evento.stopPropagation();
      setDestino(pedido);
    }
    function aoPedir(evento: Event) {
      setDestino((evento as CustomEvent<string>).detail);
    }
    // Na captura, antes de o link do Next tratar o clique.
    document.addEventListener('click', aoClicar, true);
    window.addEventListener(EVENTO_SAIDA, aoPedir);
    return () => {
      document.removeEventListener('click', aoClicar, true);
      window.removeEventListener(EVENTO_SAIDA, aoPedir);
    };
  }, []);

  return (
    <ModalConfirmacao
      aberto={destino !== null}
      titulo="Sair sem salvar"
      mensagem="Há dados preenchidos nesta tela que ainda não foram salvos. Se você sair agora, eles serão perdidos."
      rotuloConfirmar="Sair sem salvar"
      rotuloCancelar="Continuar editando"
      aoCancelar={() => setDestino(null)}
      aoConfirmar={() => {
        const escolhido = destino;
        setDestino(null);
        if (escolhido) router.push(escolhido as Route);
      }}
    />
  );
}
