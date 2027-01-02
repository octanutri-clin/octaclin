import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { destinoQueDescarta, haAlteracoesNaoSalvas, registrarProtecaoAntesUnload, registrarProtecaoNavegacao } from '../lib/proteger-alteracoes-nao-salvas.mjs';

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
