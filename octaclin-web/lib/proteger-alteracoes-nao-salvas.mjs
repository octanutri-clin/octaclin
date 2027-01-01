export function registrarProtecaoAntesUnload(alvo, alteracoesPendentes) {
  if (!alteracoesPendentes) return () => {};

  function impedirSaida(evento) {
    evento.preventDefault();
    evento.returnValue = '';
  }

  alvo.addEventListener('beforeunload', impedirSaida);
  return () => alvo.removeEventListener('beforeunload', impedirSaida);
}

let protecoesAtivas = 0;

export function registrarProtecaoNavegacao(alteracoesPendentes) {
  if (!alteracoesPendentes) return () => {};
  protecoesAtivas += 1;
  let ativa = true;
  return () => {
    if (!ativa) return;
    ativa = false;
    protecoesAtivas -= 1;
  };
}

export function haAlteracoesNaoSalvas() {
  return protecoesAtivas > 0;
}

/**
 * Destino interno que um clique abriria no lugar da tela atual, ou null quando o clique não descarta nada:
 * outra aba, download, outro site (o navegador já avisa) ou a mesma página. `data-aviso-proprio` marca o link
 * cuja tela já pergunta com um texto mais preciso; só vale enquanto ela pergunta.
 */
export function destinoQueDescarta(evento, local) {
  if (evento.defaultPrevented || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return null;
  const link = evento.target?.closest?.('a[href]');
  if (!link || link.closest('[data-aviso-proprio]') || (link.target && link.target !== '_self') || link.hasAttribute('download')) return null;
  const destino = new URL(link.href, local.href);
  if (destino.origin !== local.origin || destino.pathname === local.pathname) return null;
  return `${destino.pathname}${destino.search}${destino.hash}`;
}
