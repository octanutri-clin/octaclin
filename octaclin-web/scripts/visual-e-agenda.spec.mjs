import assert from 'node:assert/strict';
import { test } from 'node:test';
import { interpretarAparencia } from '../lib/aparencia-portal.ts';
import { calcularAguaMl, calcularImc, kcalEmKj, lerNumero, medidaEmMl } from '../lib/calculadoras-rapidas.ts';
import { feriadoNacional } from '../lib/feriados.ts';
import { guardarFilaDeFichas, posicaoNaFila } from '../lib/fila-de-fichas.ts';
import { calculadorasRapidasHabilitadasNaWeb } from '../lib/server/funcionalidades-web-bff.ts';

const feriado = (ano, mes, dia) => feriadoNacional(new Date(ano, mes - 1, dia));

test('feriados: datas fixas, Sexta-feira Santa móvel e dia comum', () => {
  assert.equal(feriado(2027, 1, 1), 'Confraternização Universal');
  assert.equal(feriado(2027, 12, 25), 'Natal');
  // Páscoa em 05/04/2026, 28/03/2027, 16/04/2028 e 20/04/2025.
  assert.deepEqual([feriado(2026, 4, 3), feriado(2027, 3, 26), feriado(2028, 4, 14), feriado(2025, 4, 18)], Array(4).fill('Sexta-feira Santa'));
  assert.equal(feriado(2027, 3, 28), undefined);
  assert.equal(feriado(2027, 1, 4), undefined);
});

test('feriados: 20 de novembro é nacional só desde 2024', () => {
  assert.equal(feriado(2023, 11, 20), undefined);
  assert.equal(feriado(2024, 11, 20), 'Consciência Negra');
});

test('fila de fichas: vizinhas na ordem da lista, só para quem a montou', () => {
  const fichas = ['a', 'b', 'c'].map((id) => ({ id, nome: `Paciente ${id}`, contato: 'não entra' }));
  guardarFilaDeFichas('ana', fichas);
  assert.deepEqual(posicaoNaFila('ana', 'b'), { posicao: 2, total: 3, anterior: { id: 'a', nome: 'Paciente a' }, proxima: { id: 'c', nome: 'Paciente c' } });
  assert.equal(posicaoNaFila('ana', 'a').anterior, undefined);
  assert.equal(posicaoNaFila('ana', 'c').proxima, undefined);
  assert.equal(posicaoNaFila('bia', 'b'), null);
  assert.equal(posicaoNaFila(undefined, 'b'), null);
  assert.equal(posicaoNaFila('ana', 'z'), null);
  guardarFilaDeFichas('ana', fichas.slice(0, 1));
  assert.equal(posicaoNaFila('ana', 'a'), null);
  guardarFilaDeFichas(undefined, fichas);
  assert.equal(posicaoNaFila('ana', 'b'), null);
});

test('aparência: valor guardado estranho volta ao padrão, campo por campo', () => {
  const padrao = { letra: 'normal', tema: 'claro' };
  for (const texto of [null, '', '{', 'null', '[]', '{"letra":"toString","tema":"roxo"}']) assert.deepEqual(interpretarAparencia(texto), padrao);
  assert.deepEqual(interpretarAparencia('{"letra":"maior","tema":"escuro"}'), { letra: 'maior', tema: 'escuro' });
  assert.deepEqual(interpretarAparencia('{"letra":"grande"}'), { letra: 'grande', tema: 'claro' });
});

test('calculadoras: contas e limites', () => {
  assert.equal(calcularImc(70, 175).toFixed(2), '22.86');
  // 1,75 digitado em metros não vira resultado absurdo.
  assert.equal(calcularImc(70, 1.75), undefined);
  assert.equal(calcularImc(undefined, 175), undefined);
  assert.equal(calcularAguaMl(70, 35), 2450);
  assert.equal(calcularAguaMl(70, undefined), undefined);
  assert.equal(medidaEmMl(2, 'colher de sopa'), 30);
  assert.equal(kcalEmKj(100).toFixed(1), '418.4');
  assert.deepEqual(['72,5', '72.5', ' 3 ', '', '0', '-2', '1e3', 'abc', '1.234,5'].map(lerNumero), [72.5, 72.5, 3, ...Array(6).fill(undefined)]);
});

test('calculadoras: só o valor literal true liga', () => {
  assert.equal(calculadorasRapidasHabilitadasNaWeb({}), false);
  assert.equal(calculadorasRapidasHabilitadasNaWeb({ OCTACLIN_WEB_CALCULADORAS_RAPIDAS: '1' }), false);
  assert.equal(calculadorasRapidasHabilitadasNaWeb({ OCTACLIN_WEB_CALCULADORAS_RAPIDAS: 'true' }), true);
});
