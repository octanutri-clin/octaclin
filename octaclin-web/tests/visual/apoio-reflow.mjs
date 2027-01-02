import { expect } from '@playwright/test';

// ---------------------------------------------------------------------------
// Helpers de medicao. Cada um devolve EVIDENCIA (numeros e nomes de elemento),
// nunca apenas um booleano, para que a falha diga o que corrigir.
// ---------------------------------------------------------------------------

export async function medirRolagemHorizontal(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
}

export async function assertSemRolagemHorizontal(page, contexto) {
  const medida = await medirRolagemHorizontal(page);
  expect(
    medida.scrollWidth - medida.clientWidth,
    `${contexto}: documento rola horizontalmente (scrollWidth ${medida.scrollWidth} > clientWidth ${medida.clientWidth})`
  ).toBeLessThanOrEqual(1);
}

// Elementos interativos visiveis cuja caixa sai do viewport no eixo X. So o
// eixo X e avaliado: o 1.4.10 permite rolagem em UMA dimensao, e a vertical e a
// escolhida por este produto.
//
// Elementos dentro de um container com rolagem horizontal propria sao
// ignorados de proposito: ali sair do viewport e o comportamento correto e o
// conteudo continua alcancavel pelo scroll do container.
export async function detectarInterativosForaDoViewport(page) {
  return page.evaluate(() => {
    const seletor = [
      'a[href]',
      'button:not([disabled])',
      'input:not([type="hidden"]):not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[role="tab"]',
      '[role="menuitem"]'
    ].join(', ');
    const largura = document.documentElement.clientWidth;

    return Array.from(document.querySelectorAll(seletor))
      .filter((elemento) => {
        const estilo = getComputedStyle(elemento);
        if (estilo.visibility === 'hidden' || estilo.display === 'none' || estilo.opacity === '0') return false;
        const caixa = elemento.getBoundingClientRect();
        if (caixa.width === 0 || caixa.height === 0) return false;

        for (let pai = elemento.parentElement; pai; pai = pai.parentElement) {
          const estiloPai = getComputedStyle(pai);
          const rolaX = estiloPai.overflowX === 'auto' || estiloPai.overflowX === 'scroll';
          if (rolaX && pai.scrollWidth > pai.clientWidth) return false;
        }

        return caixa.left < -1 || caixa.right > largura + 1;
      })
      .map((elemento, indice) => {
        const caixa = elemento.getBoundingClientRect();
        const nome = (elemento.getAttribute('aria-label') ?? elemento.textContent ?? '').trim().slice(0, 40);
        const cabecalho = `${elemento.tagName}${elemento.id ? `#${elemento.id}` : ''} "${nome}" [${Math.round(caixa.left)}..${Math.round(caixa.right)}] em ${largura}px`;
        // So o primeiro infrator carrega a cadeia de ancestrais: e nela que
        // aparece qual container nao encolhe (tipicamente `min-width: auto`
        // herdado por item de grid/flex), que e a causa real do estouro.
        if (indice > 0) return cabecalho;
        const cadeia = [];
        for (let pai = elemento; pai && pai !== document.documentElement; pai = pai.parentElement) {
          const estilo = getComputedStyle(pai);
          const retangulo = pai.getBoundingClientRect();
          cadeia.push(`      ${pai.tagName}${pai.id ? `#${pai.id}` : ''} w=${Math.round(retangulo.width)} display=${estilo.display} minW=${estilo.minWidth} overflowX=${estilo.overflowX} class="${String(pai.className).slice(0, 80)}"`);
        }
        return `${cabecalho}\n${cadeia.join('\n')}`;
      });
  });
}

// Conteudo cortado por overflow hidden SEM truncagem declarada. Truncar com
// `text-overflow: ellipsis` e decisao de layout legitima e nao e reportado; o
// que se procura e texto simplesmente desaparecendo da caixa.
export async function detectarTextoCortado(page) {
  return page.evaluate(() => {
    const TOLERANCIA = 2;
    return Array.from(document.querySelectorAll('h1, h2, h3, p, label, span, li, td, th, button, a'))
      .filter((elemento) => {
        const estilo = getComputedStyle(elemento);
        if (estilo.visibility === 'hidden' || estilo.display === 'none') return false;
        if (estilo.overflowX !== 'hidden' && estilo.overflowY !== 'hidden') return false;
        if (estilo.textOverflow === 'ellipsis') return false;
        if (!elemento.textContent?.trim()) return false;
        const caixa = elemento.getBoundingClientRect();
        if (caixa.width === 0 || caixa.height === 0) return false;
        // Texto so-para-leitor-de-tela (sr-only) e uma caixa de 1x1 com
        // overflow hidden e clip: por definicao o conteudo "transborda", e isso
        // e o comportamento correto, nao conteudo cortado. Sem esta exclusao o
        // check acusa "Carregando pacientes" em toda tela com estado de
        // carregamento acessivel - falso positivo observado no primeiro run.
        if (caixa.width <= 1 || caixa.height <= 1) return false;
        if (estilo.clipPath !== 'none' || (estilo.clip && estilo.clip !== 'auto')) return false;
        const cortaX = elemento.scrollWidth > elemento.clientWidth + TOLERANCIA;
        const cortaY = elemento.scrollHeight > elemento.clientHeight + TOLERANCIA;
        return cortaX || cortaY;
      })
      .map((elemento) => `${elemento.tagName} "${elemento.textContent.trim().slice(0, 40)}" (conteudo ${elemento.scrollWidth}x${elemento.scrollHeight}, caixa ${elemento.clientWidth}x${elemento.clientHeight})`);
  });
}

// WCAG 2.4.11: o elemento focado nao pode ficar coberto por barra fixa, rodape
// ou overlay. Verificado por hit-test no centro da caixa focada.
export async function detectarFocoObscurecido(locator) {
  await locator.focus();
  return locator.evaluate((alvo) => {
    const caixa = alvo.getBoundingClientRect();
    if (caixa.width === 0 || caixa.height === 0) return 'elemento focado sem caixa visivel';
    const x = Math.min(Math.max(caixa.left + caixa.width / 2, 1), window.innerWidth - 1);
    const y = Math.min(Math.max(caixa.top + caixa.height / 2, 1), window.innerHeight - 1);
    const noPonto = document.elementFromPoint(x, y);
    if (!noPonto) return 'o centro do elemento focado nao atinge nenhum elemento';
    if (noPonto === alvo || alvo.contains(noPonto) || noPonto.contains(alvo)) return null;
    const classe = typeof noPonto.className === 'string' ? noPonto.className.slice(0, 60) : '';
    return `coberto por ${noPonto.tagName}.${classe}`;
  });
}

// WCAG 2.4.7: o indicador de foco tem de existir e ser visivel. O projeto usa
// box-shadow em `:focus-visible` (app/globals.css), entao aceitar outline OU
// box-shadow cobre os dois estilos em uso.
export async function detectarFocoSemIndicador(locator) {
  await locator.focus();
  return locator.evaluate((alvo) => {
    const estilo = getComputedStyle(alvo);
    const temOutline = estilo.outlineStyle !== 'none' && estilo.outlineWidth !== '0px';
    const temSombra = estilo.boxShadow !== 'none';
    return temOutline || temSombra ? null : `${alvo.tagName} sem outline nem box-shadow no foco`;
  });
}

// WCAG 1.4.12: aplica o espacamento de texto exigido pelo criterio. Nao ha
// `!important` no criterio, mas o teste precisa vencer os utilitarios do
// Tailwind para simular a folha de estilo do usuario.
export async function aplicarEspacamentoDeTextoWcag(page) {
  // A CSP endurecida (PR 45) removeu `unsafe-inline` de `style-src` em producao,
  // entao um bloco <style> injetado precisa carregar o nonce da resposta. O
  // navegador oculta o atributo `nonce` do DOM, mas mantem a propriedade IDL
  // `.nonce` nos elementos que o Next ja marcou; lemos dali e reaplicamos. Um
  // `page.addStyleTag` sem nonce seria bloqueado pela politica.
  await page.evaluate(() => {
    const portador = Array.from(document.querySelectorAll('script, style, link')).find(
      (elemento) => elemento.nonce
    );
    if (!portador) {
      throw new Error(
        'Nonce CSP nao encontrado para injetar o espacamento de texto (WCAG 1.4.12).'
      );
    }
    const estilo = document.createElement('style');
    estilo.setAttribute('nonce', portador.nonce);
    estilo.textContent = `
      * {
        line-height: 1.5 !important;
        letter-spacing: 0.12em !important;
        word-spacing: 0.16em !important;
      }
      p, li {
        margin-bottom: 2em !important;
      }
    `;
    document.head.appendChild(estilo);
  });
}

// WCAG 2.3.3 / prefers-reduced-motion: com a media emulada em "reduce",
// nenhuma animacao ou transicao perceptivel pode continuar ativa. O limiar de
// 100ms separa "neutralizada" de "ainda anima".
export async function detectarMovimentoIgnorandoReducedMotion(page) {
  return page.evaluate(() => {
    const LIMITE_MS = 100;
    const emMs = (valor) => Math.max(
      0,
      ...String(valor).split(',').map((parte) => {
        const texto = parte.trim();
        const numero = parseFloat(texto);
        if (Number.isNaN(numero)) return 0;
        return texto.endsWith('ms') ? numero : numero * 1000;
      })
    );

    return Array.from(document.querySelectorAll('*'))
      .filter((elemento) => {
        const estilo = getComputedStyle(elemento);
        if (estilo.visibility === 'hidden' || estilo.display === 'none') return false;
        const animando = estilo.animationName !== 'none' && emMs(estilo.animationDuration) > LIMITE_MS;
        const transicionando = estilo.transitionProperty !== 'none' && emMs(estilo.transitionDuration) > LIMITE_MS;
        return animando || transicionando;
      })
      .slice(0, 10)
      .map((elemento) => {
        const estilo = getComputedStyle(elemento);
        return `${elemento.tagName} animation=${estilo.animationName}/${estilo.animationDuration} transition=${estilo.transitionProperty}/${estilo.transitionDuration}`;
      });
  });
}

// Executa o conjunto de checks confiaveis para um estado de tela. Recebe
// `alvoFoco` opcional: um locator representativo da acao principal, para os
// criterios 2.4.7 e 2.4.11.
// O layout so pode ser medido depois de assentar. Sem isto as medidas variam
// entre corridas: `next dev` compila a rota sob demanda e as fontes carregam
// depois da primeira pintura, entao a mesma tela dava 2 ou 7 infratores
// dependendo de o servidor ja ter compilado a rota. Um gate que muda de
// resposta entre corridas nao e evidencia de nada.
export async function aguardarLayoutEstavel(page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts?.ready);
  await page.evaluate(() => new Promise((resolve) => {
    let anterior = -1;
    let estaveis = 0;
    const medir = () => {
      const atual = document.documentElement.scrollWidth;
      estaveis = atual === anterior ? estaveis + 1 : 0;
      anterior = atual;
      if (estaveis >= 3) return resolve();
      requestAnimationFrame(medir);
    };
    requestAnimationFrame(medir);
  }));
}

export async function auditarReflow(page, contexto, { alvoFoco } = {}) {
  await aguardarLayoutEstavel(page);
  await assertSemRolagemHorizontal(page, contexto);

  const foraDoViewport = await detectarInterativosForaDoViewport(page);
  expect(foraDoViewport, `${contexto}: controles interativos fora do viewport:\n${foraDoViewport.join('\n')}`).toEqual([]);

  const cortado = await detectarTextoCortado(page);
  expect(cortado, `${contexto}: conteudo cortado por overflow sem truncagem declarada:\n${cortado.join('\n')}`).toEqual([]);

  if (alvoFoco) {
    const semIndicador = await detectarFocoSemIndicador(alvoFoco);
    expect(semIndicador, `${contexto}: ${semIndicador}`).toBeNull();

    const obscurecido = await detectarFocoObscurecido(alvoFoco);
    expect(obscurecido, `${contexto}: foco obscurecido - ${obscurecido}`).toBeNull();
  }
}
