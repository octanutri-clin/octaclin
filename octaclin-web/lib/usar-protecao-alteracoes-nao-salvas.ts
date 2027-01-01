import { useEffect } from 'react';
import { registrarProtecaoAntesUnload, registrarProtecaoNavegacao } from './proteger-alteracoes-nao-salvas.mjs';

/** Protege o fechamento da página e os links do próprio sistema (menu, atalhos e busca). */
export function useProtecaoAlteracoesNaoSalvas(alteracoesPendentes: boolean): void {
  useEffect(
    () => registrarProtecaoAntesUnload(window, alteracoesPendentes),
    [alteracoesPendentes]
  );
  useEffect(() => registrarProtecaoNavegacao(alteracoesPendentes), [alteracoesPendentes]);
}

/** Conta à tela de fora que há algo digitado aqui; ao desmontar, o aviso sai junto. */
export function useInformarRascunho(pendente: boolean, aoAlterarRascunho?: (pendente: boolean) => void): void {
  useEffect(() => {
    aoAlterarRascunho?.(pendente);
    return () => aoAlterarRascunho?.(false);
  }, [aoAlterarRascunho, pendente]);
}
