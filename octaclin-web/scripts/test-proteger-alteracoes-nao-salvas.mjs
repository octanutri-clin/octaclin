import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { atenderSaidaDoHistorico, destinoQueDescarta, haAlteracoesNaoSalvas, instalarGuardaHistorico, registrarProtecaoAntesUnload, registrarProtecaoNavegacao } from '../lib/proteger-alteracoes-nao-salvas.mjs';

function criarAlvo() {
  const listeners = new Set();

  return {
    listeners,
    addEventListener(tipo, listener) {
      assert.equal(tipo, 'beforeunload');
      listeners.add(listener);
    },
    removeEventListener(tipo, listener) {
      assert.equal(tipo, 'beforeunload');
      listeners.delete(listener);
    },
    disparar(evento) {
      for (const listener of [...listeners]) listener(evento);
    }
  };
}

test('não registra proteção quando não há alterações pendentes', () => {
  const alvo = criarAlvo();
  const remover = registrarProtecaoAntesUnload(alvo, false);

  assert.equal(alvo.listeners.size, 0);
  remover();
  assert.equal(alvo.listeners.size, 0);
});

test('bloqueia a saída do navegador enquanto há alterações pendentes', () => {
  const alvo = criarAlvo();
  const remover = registrarProtecaoAntesUnload(alvo, true);
  let cancelado = false;
  const evento = {
    returnValue: 'valor inicial',
    preventDefault() {
      cancelado = true;
    }
  };

  assert.equal(alvo.listeners.size, 1);
  [...alvo.listeners][0](evento);
  assert.equal(cancelado, true);
  assert.equal(evento.returnValue, '');
  remover();
  assert.equal(alvo.listeners.size, 0);
});

test('cleanup remove o listener para não reter proteção após salvar ou desmontar', () => {
  const alvo = criarAlvo();
  const remover = registrarProtecaoAntesUnload(alvo, true);
  remover();
  assert.equal(alvo.listeners.size, 0);

  const evento = {
    returnValue: 'valor inicial',
    preventDefault() {
      assert.fail('listener removido não deve bloquear a saída');
    }
  };
  alvo.disparar(evento);
  assert.equal(evento.returnValue, 'valor inicial');
});

test('editores protegidos reutilizam a primitive em vez de listeners divergentes', async () => {
  const arquivos = [
    '../components/pacientes/prontuario-paciente.tsx',
    '../components/pacientes/plano-alimentar-profissional.tsx',
    '../components/questionarios/usar-workspace-questionarios.ts'
  ];

  for (const arquivo of arquivos) {
    const conteudo = await readFile(new URL(arquivo, import.meta.url), 'utf8');
    assert.match(conteudo, /useProtecaoAlteracoesNaoSalvas\(/, arquivo);
    assert.doesNotMatch(conteudo, /addEventListener\(['"]beforeunload['"]/, arquivo);
  }
});

test('a proteção de navegação conta cada formulário e cada um só se retira uma vez', () => {
  assert.equal(haAlteracoesNaoSalvas(), false);
  registrarProtecaoNavegacao(false)();
  const a = registrarProtecaoNavegacao(true);
  const b = registrarProtecaoNavegacao(true);
  a();
  a();
  assert.equal(haAlteracoesNaoSalvas(), true);
  b();
  assert.equal(haAlteracoesNaoSalvas(), false);
});

test('só o clique comum num link interno para outra página pede confirmação', () => {
  const local = new URL('https://clinica.test/pacientes/1?aba=exames');
  const clique = (href, { link = {}, ...evento } = {}) => destinoQueDescarta({
    defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false,
    target: { closest: () => ({ href, target: '', hasAttribute: () => false, closest: () => null, ...link }) },
    ...evento
  }, local);

  assert.equal(clique('https://clinica.test/agenda?dia=1#novo'), '/agenda?dia=1#novo');
  assert.equal(clique('https://clinica.test/agenda', { link: { target: '_self' } }), '/agenda');
  for (const sem of [
    clique('https://clinica.test/pacientes/1?aba=resumo'),
    clique('https://outro.test/agenda'),
    clique('https://clinica.test/agenda', { ctrlKey: true }),
    clique('https://clinica.test/agenda', { metaKey: true }),
    clique('https://clinica.test/agenda', { shiftKey: true }),
    clique('https://clinica.test/agenda', { altKey: true }),
    clique('https://clinica.test/agenda', { button: 1 }),
    clique('https://clinica.test/agenda', { defaultPrevented: true }),
    clique('https://clinica.test/agenda', { link: { target: '_blank' } }),
    clique('https://clinica.test/agenda', { link: { hasAttribute: () => true } }),
    clique('https://clinica.test/agenda', { target: { closest: () => null } }),
    clique('https://clinica.test/agenda', { link: { closest: (seletor) => (seletor === '[data-aviso-proprio]' ? {} : null) } })
  ]) assert.equal(sem, null);
});

/** Histórico mínimo: `go` muda o endereço e dispara o popstate na ordem de registro, como o navegador faz no `window`. */
function criarJanela(caminhos, { comNavigation = true } = {}) {
  const ouvintes = [];
  const mudancas = [];
  let atual = caminhos.length - 1;
  const janela = {
    get location() { return { pathname: caminhos[atual] }; },
    history: {
      go(passos) {
        atual += passos;
        for (const ouvinte of mudancas) ouvinte({ navigationType: 'traverse' });
        let parado = false;
        const evento = { stopImmediatePropagation() { parado = true; } };
        for (const ouvinte of ouvintes) { if (!parado) ouvinte(evento); }
      }
    },
    addEventListener(tipo, ouvinte) { assert.equal(tipo, 'popstate'); ouvintes.push(ouvinte); }
  };
  if (comNavigation) janela.navigation = {
    get currentEntry() { return { index: atual }; },
    addEventListener(tipo, ouvinte) { assert.equal(tipo, 'currententrychange'); mudancas.push(ouvinte); }
  };
  const telas = [];
  instalarGuardaHistorico(janela);
  janela.addEventListener('popstate', () => telas.push(janela.location.pathname));
  return { janela, telas };
}

for (const comNavigation of [true, false]) {
  test(`o Voltar com alterações devolve o endereço, não troca a tela e só segue se confirmado (Navigation API: ${comNavigation})`, () => {
    const { janela, telas } = criarJanela(['/agenda', '/pacientes', '/pacientes/1'], { comNavigation });
    const pedidos = [];
    const retirar = atenderSaidaDoHistorico((seguir) => pedidos.push(seguir));
    const limpar = registrarProtecaoNavegacao(true);
    try {
      janela.history.go(-1);
      assert.equal(janela.location.pathname, '/pacientes/1');
      assert.deepEqual(telas, []);
      assert.equal(pedidos.length, 1);

      janela.history.go(-1);
      assert.equal(pedidos.length, 2, 'cancelar e voltar de novo pergunta outra vez');
      pedidos[1]();
      assert.equal(janela.location.pathname, '/pacientes');
      assert.deepEqual(telas, ['/pacientes']);

      // A liberação vale para uma saída só.
      janela.history.go(-1);
      assert.equal(pedidos.length, 3);
      assert.equal(janela.location.pathname, '/pacientes');
    } finally { limpar(); retirar(); }
  });
}

test('pular duas páginas no histórico volta ao ponto certo', () => {
  const { janela, telas } = criarJanela(['/agenda', '/pacientes', '/pacientes/1']);
  const pedidos = [];
  const retirar = atenderSaidaDoHistorico((seguir) => pedidos.push(seguir));
  const limpar = registrarProtecaoNavegacao(true);
  try {
    janela.history.go(-2);
    assert.equal(janela.location.pathname, '/pacientes/1');
    pedidos[0]();
    assert.deepEqual(telas, ['/agenda']);
  } finally { limpar(); retirar(); }
});

test('sem alterações, na mesma página ou sem tela para perguntar, o Voltar segue direto', () => {
  const pedidos = [];
  let cenario = criarJanela(['/agenda', '/pacientes']);
  let retirar = atenderSaidaDoHistorico(() => pedidos.push(1));
  cenario.janela.history.go(-1);
  assert.deepEqual(cenario.telas, ['/agenda']);

  const limpar = registrarProtecaoNavegacao(true);
  try {
    cenario = criarJanela(['/pacientes/1', '/pacientes/1']);
    cenario.janela.history.go(-1);
    assert.deepEqual(cenario.telas, ['/pacientes/1']);
    retirar();
    cenario = criarJanela(['/agenda', '/pacientes']);
    cenario.janela.history.go(-1);
    assert.deepEqual(cenario.telas, ['/agenda']);
    assert.deepEqual(pedidos, []);
  } finally { limpar(); retirar(); }
});
