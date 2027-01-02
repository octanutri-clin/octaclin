import { useLayoutEffect } from 'react';
import { registrarProtecaoAntesUnload, registrarProtecaoNavegacao } from './proteger-alteracoes-nao-salvas.mjs';

// `useLayoutEffect`: a proteção vale assim que a tela mostra o que foi digitado, sem um instante descoberto entre os dois.

/** Protege o fechamento da página e os links do próprio sistema (menu, atalhos e busca). */
export function useProtecaoAlteracoesNaoSalvas(alteracoesPendentes: boolean): void {
  useLayoutEffect(
    () => registrarProtecaoAntesUnload(window, alteracoesPendentes),
    [alteracoesPendentes]
  );
  useLayoutEffect(() => registrarProtecaoNavegacao(alteracoesPendentes), [alteracoesPendentes]);
}

/** Conta à tela de fora que há algo digitado aqui; ao desmontar, o aviso sai junto. */
export function useInformarRascunho(pendente: boolean, aoAlterarRascunho?: (pendente: boolean) => void): void {
  useLayoutEffect(() => {
    aoAlterarRascunho?.(pendente);
    return () => aoAlterarRascunho?.(false);
  }, [aoAlterarRascunho, pendente]);
}
