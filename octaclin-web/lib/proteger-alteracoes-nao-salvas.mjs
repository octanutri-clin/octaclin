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

/** Quem pergunta hoje (a tela com o aviso montado) e a última posição conhecida no histórico. */
let perguntarSaidaDoHistorico = null;
let anotarPosicao = () => {};

/** A tela que mostra o aviso se apresenta aqui; devolve como se retirar. Sem ninguém, o Voltar segue normalmente. */
export function atenderSaidaDoHistorico(aoPedir) {
  perguntarSaidaDoHistorico = aoPedir;
  return () => {
    if (perguntarSaidaDoHistorico === aoPedir) perguntarSaidaDoHistorico = null;
  };
}

/** Para navegador sem a Navigation API: a tela avisa quando o endereço mudou por um link. */
export function anotarPosicaoDoHistorico() {
  anotarPosicao();
}

/**
 * Botões Voltar e Avançar do navegador dentro do sistema. Quando o `popstate` chega, o endereço já mudou, mas a tela
 * ainda não: o aviso impede o roteador de trocar a tela, devolve o endereço e pergunta. Sem entradas extras no histórico.
 * Voltar para uma página carregada por inteiro continua com o aviso do próprio navegador (`beforeunload`).
 *
 * Precisa ser instalado antes do roteador do Next (`instrumentation-client.ts`): no `window`, os ouvintes rodam na ordem
 * em que foram registrados, mesmo com `capture`, e o roteador troca a tela assim que recebe o evento.
 */
export function instalarGuardaHistorico(janela) {
  const posicaoAtual = () => janela.navigation?.currentEntry?.index;
  let caminho;
  let posicao;
  let devolvendo = false;
  let liberado = false;

  function anotar() {
    caminho = janela.location.pathname;
    posicao = posicaoAtual();
  }

  function aoVoltar(evento) {
    if (devolvendo) {
      devolvendo = false;
      evento.stopImmediatePropagation();
      return;
    }
    if (liberado || !perguntarSaidaDoHistorico || !haAlteracoesNaoSalvas() || janela.location.pathname === caminho) {
      liberado = false;
      anotar();
      return;
    }
    const nova = posicaoAtual();
    // Sem a posição no histórico (navegador antigo), supõe o botão Voltar, que é o caso comum.
    const passos = posicao === undefined || nova === undefined ? -1 : nova - posicao;
    evento.stopImmediatePropagation();
    devolvendo = true;
    janela.history.go(-passos);
    perguntarSaidaDoHistorico(() => {
      liberado = true;
      janela.history.go(passos);
    });
  }

  function aoMudarEntrada(evento) {
    // `traverse` é tratado no popstate; links e mudanças por código só atualizam a posição conhecida.
    if (evento.navigationType !== 'traverse') anotar();
  }

  anotar();
  anotarPosicao = anotar;
  janela.addEventListener('popstate', aoVoltar);
  janela.navigation?.addEventListener?.('currententrychange', aoMudarEntrada);
}
