'use client';

import type { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ModalConfirmacao } from '@/components/ui/modal';
import { anotarPosicaoDoHistorico, atenderSaidaDoHistorico, destinoQueDescarta, haAlteracoesNaoSalvas } from '@/lib/proteger-alteracoes-nao-salvas.mjs';

const EVENTO_SAIDA = 'octaclin:pedir-saida';

/**
 * Para saídas por código (busca rápida, "Sair" da conta): devolve true quando a saída ficou à espera de confirmação.
 * Recebe o destino ou o que fazer se a pessoa confirmar.
 */
export function pedirSaida(saida: string | (() => void)): boolean {
  if (!haAlteracoesNaoSalvas()) return false;
  window.dispatchEvent(new CustomEvent(EVENTO_SAIDA, { detail: saida }));
  return true;
}

/** Pergunta antes de um link do sistema, do botão Voltar ou do "Sair" descartar o que foi digitado e ainda não foi salvo. */
export function GuardaSaida() {
  const router = useRouter();
  const pathname = usePathname();
  const routerRef = useRef(router);
  const [pedido, setPedido] = useState<{ sair: () => void } | null>(null);

  useEffect(() => { routerRef.current = router; }, [router]);
  useEffect(() => { anotarPosicaoDoHistorico(); }, [pathname]);

  useEffect(() => {
    const abrir = (destino: string) => setPedido({ sair: () => routerRef.current.push(destino as Route) });
    function aoClicar(evento: MouseEvent) {
      if (!haAlteracoesNaoSalvas()) return;
      const destino = destinoQueDescarta(evento, window.location);
      if (!destino) return;
      evento.preventDefault();
      evento.stopPropagation();
      abrir(destino);
    }
    function aoPedir(evento: Event) {
      const saida = (evento as CustomEvent<string | (() => void)>).detail;
      if (typeof saida === 'string') abrir(saida);
      else setPedido({ sair: saida });
    }
    const pararHistorico = atenderSaidaDoHistorico((seguir) => setPedido({ sair: seguir }));
    // Na captura, antes de o link do Next tratar o clique.
    document.addEventListener('click', aoClicar, true);
    window.addEventListener(EVENTO_SAIDA, aoPedir);
    return () => {
      pararHistorico();
      document.removeEventListener('click', aoClicar, true);
      window.removeEventListener(EVENTO_SAIDA, aoPedir);
    };
  }, []);

  return (
    <ModalConfirmacao
      aberto={pedido !== null}
      titulo="Sair sem salvar"
      mensagem="Há dados preenchidos nesta tela que ainda não foram salvos. Se você sair agora, eles serão perdidos."
      rotuloConfirmar="Sair sem salvar"
      rotuloCancelar="Continuar editando"
      aoCancelar={() => setPedido(null)}
      aoConfirmar={() => {
        const escolhido = pedido;
        setPedido(null);
        escolhido?.sair();
      }}
    />
  );
}
