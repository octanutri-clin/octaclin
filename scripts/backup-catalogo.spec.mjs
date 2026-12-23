import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calcularDestinosBackup } from './backup-producao.mjs';
import {
  conferirParciais, criarLeitorB2, decidirTipoBackup, localizarCompleto, localizarParcial, metadadosBackup,
} from './backup-catalogo.mjs';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const SHA = 'c'.repeat(64);
const nome = (dia) => `octaclin-postgres-202701${dia}T031700Z.dump`;
const semanal = (dia) => `weekly/2027/${nome(dia)}`;
const diario = (dia) => `daily/2027/01/${nome(dia)}`;
const capturado = (dia) => `2027-01-${dia}T03:17:00Z`;
const completo = (dia, extra = {}) => ({ tipo: 'completo', catalogo: A, sha256: SHA, capturadoem: capturado(dia), ...extra });
const parcial = (dia, base, extra = {}) => ({
  tipo: 'parcial', catalogo: A, sha256: B, capturadoem: capturado(dia), completo: semanal(base), completosha256: SHA, ...extra,
});

function bucket(objetos, { falhar, sidecar = {}, semCifra = [] } = {}) {
  return async (args) => {
    if (falhar?.(args)) throw new Error('Falha sintetica.');
    const valor = (opcao) => args[args.indexOf(opcao) + 1];
    if (args[1] === 'list-objects-v2') {
      const Contents = Object.keys(objetos).filter((Key) => Key.startsWith(valor('--prefix')))
        .flatMap((Key) => [{ Key }, { Key: `${Key}.sha256` }]);
      return JSON.stringify(Contents.length ? { Contents } : {});
    }
    if (args[1] === 'head-object') {
      const Metadata = objetos[valor('--key')];
      if (!Metadata) throw new Error('404');
      return JSON.stringify({ Metadata, ServerSideEncryption: semCifra.includes(valor('--key')) ? undefined : 'AES256' });
    }
    const chave = args[2].replace('s3://bucket-sintetico/', '').replace(/\.sha256$/, '');
    return `${sidecar[chave] ?? objetos[chave].sha256}\n`;
  };
}
const env = { B2_BACKUP_BUCKET: 'bucket-sintetico', B2_BACKUP_ENDPOINT: 'https://s3.us-east-005.backblazeb2.com' };
const leitor = (objetos, opcoes) => criarLeitorB2({ env, aws: bucket(objetos, opcoes) });

// 2027-01-06 e quarta-feira; 2027-01-03 e domingo.
const quarta = {
  modo: 'economico', restoreManual: false, impressao: A, snapshotEm: capturado('06'),
  referencia: { chave: semanal('03'), sha256: SHA, catalogo: A, capturadoem: capturado('03') },
};

test('so faz parcial quando existe completo recente com o mesmo catalogo', () => {
  assert.deepEqual(decidirTipoBackup(quarta), { tipo: 'parcial', motivo: 'catalogo_igual' });
  const casos = [
    [{ modo: 'completo' }, 'modo_completo'],
    [{ modo: undefined }, 'modo_completo'],
    [{ modo: '' }, 'modo_completo'],
    [{ snapshotEm: capturado('10') }, 'domingo'],
    [{ snapshotEm: '2027-02-01T03:17:00Z', referencia: { ...quarta.referencia, capturadoem: '2027-01-31T03:17:00Z' } }, 'primeiro_dia'],
    [{ restoreManual: true }, 'restore_manual'],
    [{ impressao: 'indisponivel' }, 'impressao_indisponivel'],
    [{ referencia: null }, 'sem_completo_valido'],
    [{ referencia: { ...quarta.referencia, capturadoem: '2026-12-30T03:16:59Z' } }, 'completo_antigo'],
    [{ referencia: { ...quarta.referencia, capturadoem: '2027-01-07T03:17:00Z' } }, 'completo_antigo'],
    [{ impressao: B }, 'catalogo_alterado'],
  ];
  for (const [mudanca, motivo] of casos) {
    assert.deepEqual(decidirTipoBackup({ ...quarta, ...mudanca }), { tipo: 'completo', motivo }, motivo);
  }
  assert.throws(() => decidirTipoBackup({ ...quarta, modo: 'Economico' }), /OCTACLIN_BACKUP_MODO/);
});

test('domingo e dia 1 seguem o fuso das pastas de destino', () => {
  // 02:00 UTC de segunda ainda e domingo em Sao Paulo.
  assert.equal(decidirTipoBackup({ ...quarta, snapshotEm: '2027-01-11T02:00:00Z' }).motivo, 'domingo');
});

test('o completo do modo economico ganha copia semanal, que dura mais que o parcial', () => {
  const quando = new Date(capturado('06'));
  assert.deepEqual(calcularDestinosBackup(nome('06'), quando).destinos, [diario('06')]);
  assert.deepEqual(calcularDestinosBackup(nome('06'), quando, { duravel: true }).destinos, [diario('06'), semanal('06')]);
  assert.deepEqual(calcularDestinosBackup(nome('10'), new Date(capturado('10')), { duravel: true }).destinos,
    [diario('10'), semanal('10')]);
  const regras = JSON.parse(readFileSync(new URL('../.github/backblaze-backup-lifecycle.json', import.meta.url), 'utf8')).Rules;
  const dias = (id) => regras.find((regra) => regra.ID === id);
  const vidaParcial = dias('octaclin-daily').Expiration.Days + dias('octaclin-daily').NoncurrentVersionExpiration.NoncurrentDays + 2;
  assert(7 + vidaParcial < dias('octaclin-weekly').Expiration.Days);
});

test('localiza o completo mais novo que seja valido e ignora legado, parcial e checksum divergente', async () => {
  const objetos = {
    [semanal('03')]: completo('03'),
    [semanal('04')]: { sha256: SHA, capturadoem: capturado('04') },
    [semanal('05')]: completo('05', { catalogo: 'indisponivel' }),
    [semanal('06')]: completo('06'),
    [semanal('07')]: completo('07', { tipo: 'parcial' }),
  };
  assert.equal((await localizarCompleto(leitor(objetos))).chave, semanal('06'));
  assert.equal((await localizarCompleto(leitor(objetos, { sidecar: { [semanal('06')]: B } }))).chave, semanal('03'));
  assert.equal((await localizarCompleto(leitor(objetos, { semCifra: [semanal('06')] }))).chave, semanal('03'));
  assert.equal(await localizarCompleto(leitor({})), null);
  await assert.rejects(() => localizarCompleto(leitor(objetos, { falhar: (a) => a[1] === 'list-objects-v2' })));
});

test('o parcial so serve com o completo de que depende', async () => {
  const objetos = {
    [semanal('03')]: completo('03'), [diario('04')]: parcial('04', '03'), [diario('05')]: parcial('05', '03'),
    [diario('06')]: completo('06'),
  };
  const achado = await localizarParcial(leitor(objetos));
  assert.equal(achado.chave, diario('05'));
  assert.equal(achado.completo, semanal('03'));
  assert.deepEqual(await conferirParciais(leitor(objetos)), { parciais: 2, semCompleto: 0 });

  const { [semanal('03')]: _, ...semBase } = objetos;
  assert.deepEqual(await conferirParciais(leitor(semBase)), { parciais: 2, semCompleto: 2 });
  assert.equal(await localizarParcial(leitor({ [diario('06')]: completo('06') })), null);
  await assert.rejects(() => localizarParcial(leitor(semBase)), /sem o completo/);

  for (const defeito of [{ completosha256: B }, { catalogo: B }, { completo: diario('03') }, { completo: '../fora.dump' }]) {
    const r = await conferirParciais(leitor({ [semanal('03')]: completo('03'), [diario('04')]: parcial('04', '03', defeito) }));
    assert.deepEqual(r, { parciais: 1, semCompleto: 1 }, JSON.stringify(defeito));
  }
});

test('metadados identificam tipo, catalogo e dependencia', () => {
  const comum = { sha256: SHA, snapshotEm: capturado('06'), impressao: A };
  assert.equal(metadadosBackup({ ...comum, tipo: 'completo' }),
    `sha256=${SHA},capturadoem=${capturado('06')},tipo=completo,catalogo=${A}`);
  assert.equal(metadadosBackup({ ...comum, tipo: 'parcial', completo: semanal('03'), completoSha256: B }),
    `sha256=${SHA},capturadoem=${capturado('06')},tipo=parcial,catalogo=${A},completo=${semanal('03')},completosha256=${B}`);
  assert.throws(() => metadadosBackup({ ...comum, tipo: 'parcial' }), /dependencia/);
  assert.throws(() => metadadosBackup({ ...comum, tipo: 'parcial', impressao: 'indisponivel', completo: semanal('03'), completoSha256: B }), /dependencia/);
  assert.throws(() => metadadosBackup({ ...comum, tipo: 'outro' }), /Tipo/);
  assert.throws(() => metadadosBackup({ ...comum, tipo: 'completo', impressao: 'x,tipo=parcial' }), /catalogo/);
});
