import assert from 'node:assert/strict';
import test from 'node:test';
import { incluirRecente, LIMITE_RECENTES, recentesPrimeiro } from '../lib/alimentos-recentes.ts';
import { desfazerPasso, historicoVazio, LIMITE_PASSOS_EDICAO, refazerPasso, registrarPasso } from '../lib/historico-edicao.ts';
import { minutosValidos, passosDaReceita, relogio } from '../lib/modo-cozinha.ts';

test('digitação seguida vira um passo; mudança de estrutura e pausa abrem outro', () => {
  let h = historicoVazio();
  h = registrarPasso(h, 'a', true, 1_000);
  h = registrarPasso(h, 'ab', true, 1_500);
  h = registrarPasso(h, 'abc', true, 2_400);
  assert.deepEqual(h.passado, ['a']);
  h = registrarPasso(h, 'abcd', false, 2_500);
  h = registrarPasso(h, 'sem item', true, 2_600);
  assert.deepEqual(h.passado, ['a', 'abcd', 'sem item']);
  h = registrarPasso(h, 'depois da pausa', true, 9_000);
  assert.equal(h.passado.length, 4);
});

test('desfazer e refazer andam na ordem e uma edição nova apaga o refazer', () => {
  let h = registrarPasso(registrarPasso(historicoVazio(), 1, false, 0), 2, false, 0);
  const volta = desfazerPasso(h, 3);
  assert.equal(volta.valor, 2);
  const outra = desfazerPasso(volta.passos, volta.valor);
  assert.equal(outra.valor, 1);
  assert.equal(desfazerPasso(outra.passos, 1), null);
  const ida = refazerPasso(outra.passos, 1);
  assert.equal(ida.valor, 2);
  assert.equal(refazerPasso(ida.passos, 2).valor, 3);
  // Logo depois de desfazer, a digitação não pode sumir dentro do passo anterior.
  h = registrarPasso(volta.passos, 2, true, 1);
  assert.deepEqual([h.passado, h.futuro], [[1, 2], []]);
  assert.equal(refazerPasso(h, 9), null);
});

test('o histórico tem limite', () => {
  let h = historicoVazio();
  for (let i = 0; i < LIMITE_PASSOS_EDICAO + 5; i += 1) h = registrarPasso(h, i, false, i);
  assert.equal(h.passado.length, LIMITE_PASSOS_EDICAO);
  assert.equal(h.passado[0], 5);
});

test('recentes: sem repetir, com limite e no topo da busca', () => {
  const item = (id) => ({ id });
  let lista = [];
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'c']) lista = incluirRecente(lista, item(id));
  assert.equal(lista.length, LIMITE_RECENTES);
  assert.deepEqual(lista.map(({ id }) => id), ['c', 'g', 'f', 'e', 'd', 'b']);
  assert.deepEqual(recentesPrimeiro([item('x'), item('g'), item('y'), item('c')], lista).map(({ id }) => id), ['c', 'g', 'x', 'y']);
});

test('passos da receita: uma linha por passo, sem numeração nem quantidade estragada', () => {
  assert.deepEqual(passosDaReceita('1. Lave.\r\n\n2) Corte.\n- Misture\nPasso 4: Asse\n200 g de farinha por cima\n2,5 xícaras de água'), ['Lave.', 'Corte.', 'Misture', 'Asse', '200 g de farinha por cima', '2,5 xícaras de água']);
  assert.deepEqual(passosDaReceita(undefined), []);
});

test('cronômetro: relógio e minutos aceitos', () => {
  assert.deepEqual([0, 1, 61_000, 3_600_000, -5].map(relogio), ['00:00', '00:01', '01:01', '1:00:00', '00:00']);
  assert.deepEqual(['10', ' 300 ', '0', '301', '', '1,5', '-3'].map(minutosValidos), [10, 300, null, null, null, null, null]);
});
