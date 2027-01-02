import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aniversariantesDosProximosDias } from '../lib/aniversarios.ts';
import { contemBusca } from '../lib/busca-texto.ts';
import { NOVIDADES, novidadesPara } from '../lib/novidades.ts';
import { ordenarPor, proximaOrdem } from '../lib/ordenar.ts';
import { ultimosMeses } from '../lib/ultimos-meses.ts';
import { lerGuia } from './gerar-guias.mjs';

const pessoa = (nome, dataNascimento) => ({ nome, dataNascimento });
const nomes = (lista) => lista.map((item) => `${item.pessoa.nome} ${item.dia} ${item.idade}`);

test('aniversários: de hoje até seis dias à frente, na ordem dos dias', () => {
  const pessoas = [pessoa('Ontem', '1990-01-01'), pessoa('Sexto', '1980-01-08'), pessoa('Hoje', '2000-01-02'), pessoa('Sétimo', '1980-01-09'), pessoa('Sem data')];
  assert.deepEqual(nomes(aniversariantesDosProximosDias(pessoas, '2027-01-02')), ['Hoje 2027-01-02 27', 'Sexto 2027-01-08 47']);
});

test('aniversários: a semana que vira o ano conta a idade do ano novo', () => {
  assert.deepEqual(nomes(aniversariantesDosProximosDias([pessoa('Ana', '1990-01-03')], '2026-12-30')), ['Ana 2027-01-03 37']);
});

test('aniversários: 29 de fevereiro aparece no dia 28 quando o ano não tem dia 29', () => {
  const ana = [pessoa('Ana', '2000-02-29')];
  assert.deepEqual(nomes(aniversariantesDosProximosDias(ana, '2027-02-28')), ['Ana 2027-02-28 27']);
  assert.deepEqual(nomes(aniversariantesDosProximosDias(ana, '2028-02-28')), ['Ana 2028-02-29 28']);
});

test('aniversários: quem nasceu hoje não faz aniversário, e data ilegível não entra', () => {
  assert.deepEqual(aniversariantesDosProximosDias([pessoa('Bebê', '2027-01-02'), pessoa('X', 'ontem')], '2027-01-02'), []);
});

test('ordenação: crescente, decrescente e de volta, com vazio sempre no fim', () => {
  const itens = [{ n: 'Élida' }, { n: 'bruno' }, { n: undefined }, { n: 'Ana' }, { n: 'Edu' }];
  const ler = (sentido) => ordenarPor(itens, (item) => item.n, sentido).map((item) => item.n);
  assert.deepEqual(ler('crescente'), ['Ana', 'bruno', 'Edu', 'Élida', undefined]);
  assert.deepEqual(ler('decrescente'), ['Élida', 'Edu', 'bruno', 'Ana', undefined]);
  assert.equal(itens[0].n, 'Élida');
  assert.deepEqual(ordenarPor([{ n: 10 }, { n: 0 }, { n: 9 }], (item) => item.n, 'crescente').map((item) => item.n), [0, 9, 10]);
  const primeira = proximaOrdem(null, 'nome');
  const segunda = proximaOrdem(primeira, 'nome');
  assert.deepEqual([primeira.sentido, segunda.sentido, proximaOrdem(segunda, 'nome')], ['crescente', 'decrescente', null]);
  assert.deepEqual(proximaOrdem(segunda, 'data'), { coluna: 'data', sentido: 'crescente' });
});

test('meses: seis meses inteiros que terminam no atual, mesmo na virada do ano e no dia 31', () => {
  const meses = ultimosMeses(new Date(2027, 2, 31, 10));
  assert.deepEqual(meses.map((mes) => mes.rotulo), ['out', 'nov', 'dez', 'jan', 'fev', 'mar']);
  assert.deepEqual([meses[4].inicio.getDate(), meses[4].fim.getDate(), meses[4].fim.getHours()], [1, 28, 23]);
  assert.deepEqual(meses.map((mes) => mes.emAndamento), [false, false, false, false, false, true]);
});

test('busca de regras: ignora acento e maiúscula e aceita as palavras em qualquer ordem', () => {
  assert.ok(contemBusca('Lembrete de avaliação atrasada', 'AVALIACAO lembrete'));
  assert.ok(contemBusca('Qualquer coisa', '  '));
  assert.ok(!contemBusca('Lembrete de avaliação', 'lembrete consulta'));
});

test('guia: marcação fora do previsto faz o gerador falhar em vez de sair errada', () => {
  assert.deepEqual(lerGuia('# T\n\n1. a\n2. b\n\n- c\n\num\ndois'), [
    { tipo: 'titulo', texto: 'T' }, { tipo: 'passos', itens: ['a', 'b'] }, { tipo: 'lista', itens: ['c'] }, { tipo: 'texto', texto: 'um dois' }
  ]);
  assert.throws(() => lerGuia('| a | b |'));
  assert.throws(() => lerGuia('veja [aqui](https://exemplo.invalid)'));
});

test('novidades: da mais recente para a mais antiga, e cada público vê só as suas', () => {
  const datas = NOVIDADES.map((grupo) => grupo.data);
  assert.deepEqual(datas, [...datas].sort().reverse());
  for (const publico of ['clinica', 'paciente']) {
    assert.ok(novidadesPara(publico).every((grupo) => grupo.itens.length && grupo.itens.every((item) => item.publico === publico)));
  }
});
