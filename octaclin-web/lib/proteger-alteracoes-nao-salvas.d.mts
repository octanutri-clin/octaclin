export type AlvoBeforeUnload = Pick<Window, 'addEventListener' | 'removeEventListener'>;

export declare function registrarProtecaoAntesUnload(
  alvo: AlvoBeforeUnload,
  alteracoesPendentes: boolean
): () => void;

export declare function registrarProtecaoNavegacao(alteracoesPendentes: boolean): () => void;
export declare function haAlteracoesNaoSalvas(): boolean;
export declare function destinoQueDescarta(
  evento: MouseEvent,
  local: Pick<Location, 'href' | 'origin' | 'pathname'>
): string | null;
