import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { classificarFalhaInterface, mensagemErro, mensagemErroAcao } from '../lib/erros-interface.ts';

/** Texto que cada navegador dá quando a internet cai durante o `fetch`. */
const QUEDAS = {
  Chrome: 'Failed to fetch',
  Firefox: 'NetworkError when attempting to fetch resource.',
  Safari: 'Load failed',
  'Safari, conexão perdida': 'The network connection was lost.',
  'Safari, sem internet': 'The Internet connection appears to be offline.'
};

for (const [navegador, texto] of Object.entries(QUEDAS)) {
  test(`queda de internet no ${navegador} nunca mostra o texto do navegador`, () => {
    const falha = new TypeError(texto);
    assert.equal(mensagemErro(falha, 'Não foi possível carregar a lista.'), 'Não foi possível carregar a lista. Confira sua internet e tente novamente.');
    assert.equal(mensagemErroAcao(falha, 'Não foi possível salvar.'), 'A conexão falhou e não sabemos se a ação foi concluída. Confira antes de repetir.');
    assert.equal(classificarFalhaInterface(falha, 'Não foi possível carregar a lista.').mensagem, 'Não foi possível carregar a lista. Tente novamente.');
    assert.equal(classificarFalhaInterface(falha, 'Não foi possível carregar a lista.').tipo, 'indisponivel');
  });
}

test('a orientação da tela não repete "tente novamente"', () => {
  assert.equal(mensagemErro(new TypeError('Load failed'), 'Não foi possível exportar. Atualize as respostas e tente novamente.'),
    'Não foi possível exportar. Confira sua internet e tente novamente.');
});

test('erro de programação também não aparece na tela', () => {
  const falha = new TypeError("Cannot read properties of undefined (reading 'itens')");
  for (const ler of [mensagemErro, mensagemErroAcao]) assert.equal(ler(falha, 'Não foi possível concluir.'), 'Não foi possível concluir.');
  assert.equal(classificarFalhaInterface(falha, 'Não foi possível concluir.').mensagem, 'Não foi possível concluir. Tente novamente.');
});

test('mensagem do servidor continua igual; técnica ou ausente vira a mensagem da tela', () => {
  for (const ler of [mensagemErro, mensagemErroAcao]) {
    assert.equal(ler(new Error('Horário já ocupado.'), 'Falha.'), 'Horário já ocupado.');
    assert.equal(ler(new Error('Internal Server Error'), 'Falha.'), 'Falha.');
    assert.equal(ler(new Error(''), 'Falha.'), 'Falha.');
    assert.equal(ler('texto solto', 'Falha.'), 'Falha.');
    assert.equal(ler(undefined, 'Falha.'), 'Falha.');
  }
});

/** Acesso e segurança da conta ficam de fora: têm fluxo próprio de mensagens. */
const FORA = ['auth/', 'conta/mfa-conta.tsx', 'conta/sessoes-ativas.tsx',
  // Trata a queda de conexão antes, com texto próprio da troca.
  'portal/trocas-liberadas-item.tsx'];

test('nenhuma tela mostra a mensagem crua do erro', () => {
  const raiz = new URL('../components/', import.meta.url).pathname;
  const achados = readdirSync(raiz, { recursive: true })
    .map((arquivo) => String(arquivo).replaceAll('\\', '/'))
    .filter((arquivo) => /\.tsx?$/.test(arquivo) && !FORA.some((fora) => arquivo.startsWith(fora)))
    .filter((arquivo) => /(\w+)\s+instanceof\s+Error\s*(?:&&\s*\1\.message\s*)?\?\s*\1\.message/.test(readFileSync(join(raiz, arquivo), 'utf8')));
  assert.deepEqual(achados, []);
});
