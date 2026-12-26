import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import { calcularDestinosBackup } from './backup-producao.mjs';
import {
  conferirCopias, conferirJanela, conferirParciais, criarLeitorB2, decidirTipoBackup, localizarCompleto, localizarParcial,
  metadadosBackup, planejarBackup,
} from './backup-catalogo.mjs';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const corpo = (chave) => `conteudo sintetico de ${chave}`;
const sha = (texto) => createHash('sha256').update(texto).digest('hex');
const nome = (dia) => `octaclin-postgres-202701${dia}T031700Z.dump`;
const semanal = (dia) => `weekly/2027/${nome(dia)}`;
const diario = (dia) => `daily/2027/01/${nome(dia)}`;
const capturado = (dia) => `2027-01-${dia}T03:17:00Z`;
const versao = (chave) => `4_z${sha(chave).slice(0, 20)}`;
const SHA = sha(corpo(semanal('03')));
const completo = (dia, extra = {}) => ({
  tipo: 'completo', catalogo: A, sha256: sha(corpo(semanal(dia))), capturadoem: capturado(dia), ...extra });
const parcial = (dia, base, extra = {}) => ({
  tipo: 'parcial', catalogo: A, sha256: sha(corpo(diario(dia))), capturadoem: capturado(dia), completo: semanal(base),
  completosha256: sha(corpo(semanal(base))), completoversao: versao(semanal(base)), manifesto: B, ...extra,
});

// `ocultas`: versoes nao correntes, ainda recuperaveis. `bytes`: conteudo diferente do declarado.
function bucket(objetos, { falhar, bytes = {}, semCifra = [], ocultas = [], gravadas = {}, chamadas = [], locks = {}, porPagina = 1000, mudarPagina = (p) => p } = {}) {
  return async (args) => {
    chamadas.push(args);
    if (falhar?.(args)) throw new Error('Falha sintetica.');
    const valor = (opcao) => args[args.indexOf(opcao) + 1];
    if (args[1] === 'list-object-versions') {
      const Versions = Object.keys(objetos).filter((Key) => Key.startsWith(valor('--prefix')))
        .flatMap((Key) => [Key, `${Key}.sha256`].map((k) => ({
          Key: k, VersionId: versao(k), IsLatest: !ocultas.includes(Key), LastModified: gravadas[Key] ?? objetos[Key].capturadoem })));
      // Como o CLI: sem `--no-paginate`, junta as paginas e nao diz se a lista ficou incompleta.
      if (!args.includes('--no-paginate')) return JSON.stringify(Versions.length ? { Versions } : {});
      const inicio = args.includes('--key-marker')
        ? Versions.findIndex(({ Key, VersionId }) => Key === valor('--key-marker') && VersionId === valor('--version-id-marker')) + 1 : 0;
      const pagina = Versions.slice(inicio, inicio + porPagina);
      const falta = inicio + porPagina < Versions.length;
      return JSON.stringify(mudarPagina({ IsTruncated: falta, ...(pagina.length ? { Versions: pagina } : {}),
        ...(falta ? { NextKeyMarker: pagina.at(-1).Key, NextVersionIdMarker: pagina.at(-1).VersionId } : {}) }, inicio));
    }
    const chave = valor('--key');
    if (!objetos[chave] || (args.includes('--version-id') && valor('--version-id') !== versao(chave))) throw new Error('404');
    if (args[1] === 'head-object') {
      return JSON.stringify({ Metadata: objetos[chave], VersionId: versao(chave),
        LastModified: gravadas[chave] ?? objetos[chave].capturadoem,
        ServerSideEncryption: semCifra.includes(chave) ? undefined : 'AES256', ...locks[chave] });
    }
    assert.equal(args[1], 'get-object');
    writeFileSync(args.at(-1), bytes[chave] ?? corpo(chave));
    return '{}';
  };
}
const env = { B2_BACKUP_BUCKET: 'bucket-sintetico', B2_BACKUP_ENDPOINT: 'https://s3.us-east-005.backblazeb2.com' };
const leitor = (objetos, opcoes) => criarLeitorB2({ env, aws: bucket(objetos, opcoes) });

// 2027-01-06 e quarta-feira; 2027-01-03 e domingo.
const quarta = {
  modo: 'economico', restoreManual: false, impressao: A, snapshotEm: capturado('06'), lockDias: 0,
  referencia: { chave: semanal('03'), sha256: SHA, catalogo: A, desde: capturado('03') },
};

test('a lista de versoes vai ate a ultima pagina (R4-749-14)', async () => {
  const chamadas = [];
  const objetos = { [semanal('03')]: completo('03'), [diario('04')]: parcial('04', '03'), [diario('05')]: parcial('05', '03') };
  const lista = await leitor(objetos, { porPagina: 1, chamadas }).versoes('daily/', /\.dump$/);
  assert.deepEqual(lista.map(({ chave }) => chave), [diario('05'), diario('04')]);
  assert.equal(chamadas.length, 4);
  assert.deepEqual(await leitor(objetos).versoes('monthly/', /\.dump$/), []);
});

test('lista cortada sem dizer como continuar nao passa por inteira (R4-749-14)', async () => {
  const objetos = { [semanal('03')]: completo('03'), [diario('04')]: parcial('04', '03') };
  const sem = (...campos) => (p) => Object.fromEntries(Object.entries(p).filter(([c]) => !campos.includes(c)));
  const casos = {
    'sem os dois marcadores': sem('NextKeyMarker', 'NextVersionIdMarker'),
    'sem a chave': sem('NextKeyMarker'),
    'sem a versao': sem('NextVersionIdMarker'),
    'sem dizer se terminou': sem('IsTruncated'),
    'marcador que nao anda': (p) => ({ ...p, IsTruncated: true, NextKeyMarker: 'daily/x', NextVersionIdMarker: 'v' }),
    'segunda pagina cortada': (p, inicio) => (inicio ? { ...p, IsTruncated: true } : p),
    // R4-749-15: a segunda pagina manda de volta para a primeira. O teto so impede o teste de girar para sempre sem a trava.
    'dois marcadores em ciclo': (() => {
      let paginas = 0;
      return (p) => {
        if (++paginas > 9) throw new Error('ciclo sem fim');
        return { ...p, IsTruncated: true, NextKeyMarker: `daily/${paginas % 2}`, NextVersionIdMarker: 'v' };
      };
    })(),
  };
  for (const [caso, mudarPagina] of Object.entries(casos)) {
    await assert.rejects(() => leitor(objetos, { porPagina: 1, mudarPagina }).versoes('daily/', /\.dump$/), /incompleta/, caso);
  }
  // Quem depende da lista erra para o lado seguro: rodada completa, janela nao coberta e conferencia que falha.
  const cortado = leitor(objetos, { porPagina: 1, mudarPagina: casos['sem os dois marcadores'] });
  assert.equal((await planejarBackup({ ...quarta, referencia: undefined }, cortado)).tipo, 'completo');
  const base = { chave: semanal('03'), versao: versao(semanal('03')), desde: capturado('03') };
  assert.deepEqual(await conferirJanela(cortado, { chaves: [diario('04')], base, lockDias: 0 }), { coberta: false });
  await assert.rejects(() => conferirParciais(cortado), /incompleta/);
  await assert.rejects(() => localizarParcial(cortado), /incompleta/);
});

test('so faz parcial quando existe completo recente com o mesmo catalogo', () => {
  assert.deepEqual(decidirTipoBackup(quarta), { tipo: 'parcial', motivo: 'catalogo_igual' });
  const casos = [
    [{ modo: 'completo' }, 'modo_completo'],
    [{ modo: undefined }, 'modo_completo'],
    [{ modo: '' }, 'modo_completo'],
    [{ snapshotEm: capturado('10') }, 'domingo'],
    [{ snapshotEm: '2027-02-01T03:17:00Z', referencia: { ...quarta.referencia, desde: '2027-01-31T03:17:00Z' } }, 'primeiro_dia'],
    [{ restoreManual: true }, 'restore_manual'],
    [{ impressao: 'indisponivel' }, 'impressao_indisponivel'],
    [{ referencia: null }, 'sem_completo_valido'],
    [{ referencia: { ...quarta.referencia, desde: '2026-12-30T03:16:59Z' } }, 'completo_antigo'],
    [{ referencia: { ...quarta.referencia, desde: '2027-01-07T03:17:00Z' } }, 'completo_antigo'],
    [{ impressao: B }, 'catalogo_alterado'],
  ];
  for (const [mudanca, motivo] of casos) {
    assert.deepEqual(decidirTipoBackup({ ...quarta, ...mudanca }), { tipo: 'completo', motivo }, motivo);
  }
  assert.throws(() => decidirTipoBackup({ ...quarta, modo: 'Economico' }), /OCTACLIN_BACKUP_MODO/);
});

test('o parcial nunca pode durar mais que o completo, contando o Object Lock (R4-749-01)', () => {
  const regras = JSON.parse(readFileSync(new URL('../.github/backblaze-backup-lifecycle.json', import.meta.url), 'utf8')).Rules;
  const regra = (id) => regras.find(({ ID }) => ID === id);
  const vidaCompleto = regra('octaclin-weekly').Expiration.Days;
  const diaria = regra('octaclin-daily');
  let parciais = 0;
  for (let lockDias = 0; lockDias <= 27; lockDias++) {
    for (let idade = 0; idade <= 8; idade++) {
      const desde = new Date(Date.parse(quarta.snapshotEm) - idade * 86_400_000).toISOString();
      const plano = decidirTipoBackup({ ...quarta, lockDias, referencia: { ...quarta.referencia, desde } });
      if (plano.tipo !== 'parcial') continue;
      parciais++;
      // Pior caso do proprio script de retencao: max(expiracao, lock) + nao corrente + 2 dias de cadencia.
      const fim = idade + Math.max(diaria.Expiration.Days, lockDias) + diaria.NoncurrentVersionExpiration.NoncurrentDays + 2;
      assert(fim < vidaCompleto, `lock ${lockDias}, idade ${idade}`);
    }
  }
  assert(parciais > 100);
  const com = (mudanca) => decidirTipoBackup({ ...quarta, ...mudanca });
  assert.deepEqual(com({ lockDias: 27 }), { tipo: 'completo', motivo: 'completo_expira_antes' });
  for (const lockDias of [undefined, NaN, -1, 1.5, '7']) {
    assert.equal(com({ lockDias }).motivo, 'completo_expira_antes', `lock ${lockDias} nao comprovado`);
  }
});

test('a retencao efetiva do parcial publicado precisa caber na vida da base (R4-749-01)', async () => {
  const chave = diario('06');
  const base = { chave: semanal('03'), versao: versao(semanal('03')), desde: capturado('03') };
  const objetos = { [semanal('03')]: completo('03'), [chave]: parcial('06', '03') };
  const lock = (ate, modo = 'COMPLIANCE') => ({ [chave]: { ObjectLockMode: modo, ObjectLockRetainUntilDate: ate } });
  const conferir = (opcoes = {}, pedido = {}) => conferirJanela(leitor(pedido.objetos ?? objetos, opcoes),
    { chaves: [chave], base, lockDias: 0, ...pedido });
  // Base de 03/01 vale ate 30/01; a versao nao corrente e a cadencia somam 3 dias.
  assert.deepEqual(await conferir(), { coberta: true });
  assert.deepEqual(await conferir({ locks: lock('2027-01-27T03:17:00Z') }), { coberta: true });
  assert.deepEqual(await conferir({ locks: lock('2027-01-27T03:17:00+00:00', 'GOVERNANCE') }), { coberta: true });
  // O bloqueio padrao subiu de 0 para 27 dias entre o plano e o envio.
  assert.deepEqual(await conferir({ locks: lock('2027-02-02T03:17:00Z') }), { coberta: false });
  assert.deepEqual(await conferir({ locks: lock('2027-01-27T03:17:01Z', 'GOVERNANCE') }), { coberta: false });
  // Gravacao muito depois do plano tambem conta: sem bloqueio, valem os 8 dias da regra diaria.
  assert.deepEqual(await conferir({ gravadas: { [chave]: '2027-01-19T03:17:01Z' } }), { coberta: false });
  // O que nao pode ser lido nao esta comprovado.
  assert.deepEqual(await conferir({ locks: lock('invalida') }), { coberta: false });
  assert.deepEqual(await conferir({ locks: lock(undefined) }), { coberta: false });
  assert.deepEqual(await conferir({}, { lockDias: 7 }), { coberta: false });
  assert.deepEqual(await conferir({}, { lockDias: undefined }), { coberta: false });
  assert.deepEqual(await conferir({}, { chaves: [] }), { coberta: false });
  assert.deepEqual(await conferir({ falhar: (a) => a[1] === 'head-object' }), { coberta: false });
  assert.deepEqual(await conferir({}, { objetos: { [chave]: parcial('06', '03') } }), { coberta: false });
  assert.deepEqual(await conferir({}, { base: { ...base, versao: 'outra' } }), { coberta: false });
});

test('a sonda exige um dia de folga: o parcial ainda vai ser enviado depois dela (R4-749-01)', async () => {
  const sonda = `${diario('06')}.sha256`;
  const base = { chave: semanal('03'), versao: versao(semanal('03')), desde: capturado('03') };
  const conferir = (ate, folgaDias) => conferirJanela(leitor({ [semanal('03')]: completo('03'), [sonda]: {} },
    { gravadas: { [sonda]: capturado('06') }, locks: { [sonda]: { ObjectLockMode: 'COMPLIANCE', ObjectLockRetainUntilDate: ate } } }), { chaves: [sonda], base, lockDias: 0, folgaDias });
  assert.deepEqual(await conferir('2027-01-26T03:17:00Z', 1), { coberta: true });
  assert.deepEqual(await conferir('2027-01-26T03:17:01Z', 1), { coberta: false });
  assert.deepEqual(await conferir('2027-01-27T03:17:00Z'), { coberta: true });
  assert.deepEqual(await conferir('2027-01-26T03:17:00Z', NaN), { coberta: false });
});

test('parcial encoberto por um completo na mesma chave continua no inventario (R4-749-01)', async () => {
  const base = { chave: semanal('03'), versao: versao(semanal('03')), atual: true, gravadaEm: capturado('03'), meta: completo('03') };
  const velho = { chave: diario('06'), versao: 'velha', atual: false, gravadaEm: capturado('06'), meta: parcial('06', '03') };
  const novo = { chave: diario('06'), versao: 'nova', atual: true, gravadaEm: capturado('06'), meta: completo('06') };
  const falso = (...lista) => ({
    versoes: async (prefixo) => lista.filter(({ chave }) => chave.startsWith(prefixo)),
    cabecalho: async (item) => ({ lock: null, ...item }),
  });
  const contagem = (mudanca) => ({ parciais: 1, semCompleto: 0, semJanela: 0, metadadosInvalidos: 0, ...mudanca });
  const preso = (ate, modo = 'COMPLIANCE') => ({ ...velho, lock: { modo, ate } });
  // Com a base viva e o prazo dentro do dela, nao ha pendencia.
  assert.deepEqual(await conferirParciais(falso(base, novo, velho)), contagem());
  assert.deepEqual(await conferirParciais(falso(base, novo, preso('2027-01-27T03:17:00Z'))), contagem());
  // Bloqueado alem da base: o aviso sai antes de ela expirar, com ou sem o completo do dia por cima.
  assert.deepEqual(await conferirParciais(falso(base, novo, preso('2027-02-02T03:17:00Z'))), contagem({ semJanela: 1 }));
  assert.deepEqual(await conferirParciais(falso(base, { ...preso('2027-02-02T03:17:00Z', 'GOVERNANCE'), atual: true })), contagem({ semJanela: 1 }));
  assert.deepEqual(await conferirParciais(falso(base, novo, preso('invalida'))), contagem({ semJanela: 1 }));
  // Regravar a base com a mesma captura nao estende o prazo: conta o instante mais antigo.
  assert.deepEqual(await conferirParciais(falso({ ...base, gravadaEm: capturado('08') }, novo, preso('2027-01-28T03:17:00Z'))), contagem({ semJanela: 1 }));
  // A base expirou e o parcial encoberto ainda pode ser recuperado.
  assert.deepEqual(await conferirParciais(falso(novo, preso('2027-02-02T03:17:00Z'))), contagem({ semCompleto: 1 }));
  assert.deepEqual(await conferirParciais(falso({ ...base, versao: 'outra' }, novo, velho)), contagem({ semCompleto: 1 }));
  // O completo do dia segue sendo a recuperacao: o ensaio nao escolhe o parcial encoberto.
  assert.equal(await localizarParcial(falso(base, novo, velho)), null);
});

test('base que deixou de ser corrente so cobre o parcial pelo proprio bloqueio (R4-749-13)', async () => {
  // Regravar a chave semanal deixa a versao antiga recuperavel, mas a regra do bucket a apaga depois de um dia.
  const velha = { chave: semanal('03'), versao: versao(semanal('03')), atual: false, gravadaEm: capturado('03'), meta: completo('03') };
  const nova = { ...velha, versao: 'nova', atual: true };
  const filho = { chave: diario('06'), versao: 'p', atual: true, gravadaEm: capturado('06'), meta: parcial('06', '03') };
  const falso = (...lista) => ({
    versoes: async (prefixo) => lista.filter(({ chave }) => chave.startsWith(prefixo)),
    cabecalho: async ({ chave, versao: v }) => ({ lock: null, ...lista.find((i) => i.chave === chave && (!v || i.versao === v)) }),
  });
  const presa = (ate, modo = 'COMPLIANCE') => ({ ...velha, lock: { modo, ate } });
  // O parcial de 06/01 pode ser recuperado ate 17/01.
  const casos = [
    [[nova, velha], false],
    [[velha], false],
    [[nova, presa('2027-01-17T03:17:00Z')], true],
    [[nova, presa('2027-01-17T03:17:00Z', 'GOVERNANCE')], true],
    [[nova, presa('2027-01-17T03:16:59Z')], false],
    [[nova, presa('2027-01-17T03:17:00Z', 'outro')], false],
    [[nova, presa(undefined)], false],
    [[{ ...velha, atual: true }], true],
  ];
  const base = { chave: velha.chave, versao: velha.versao, desde: capturado('03') };
  for (const [semanais, coberta] of casos) {
    const bucketFalso = falso(...semanais, filho);
    assert.deepEqual(await conferirParciais(bucketFalso),
      { parciais: 1, semCompleto: 0, semJanela: coberta ? 0 : 1, metadadosInvalidos: 0 }, JSON.stringify(semanais));
    assert.deepEqual(await conferirJanela(bucketFalso, { chaves: [filho.chave], base, lockDias: 0 }), { coberta }, JSON.stringify(semanais));
  }
  // Pela listagem do bucket, com a base oculta por outra versao ou por marcador de exclusao.
  const objetos = { [semanal('03')]: completo('03'), [diario('06')]: parcial('06', '03') };
  const pedido = { chaves: [diario('06')], base, lockDias: 0 };
  assert.deepEqual(await conferirJanela(leitor(objetos), pedido), { coberta: true });
  assert.deepEqual(await conferirJanela(leitor(objetos, { ocultas: [semanal('03')] }), pedido), { coberta: false });
  assert.deepEqual(await conferirJanela(leitor(objetos, { falhar: (a) => a[1] === 'list-object-versions' }), pedido), { coberta: false });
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
});

test('localiza o completo mais novo que seja valido e ignora legado, parcial, oculto e sem cifra', async () => {
  const objetos = {
    [semanal('03')]: completo('03'),
    [semanal('04')]: { sha256: SHA, capturadoem: capturado('04') },
    [semanal('05')]: completo('05', { catalogo: 'indisponivel' }),
    [semanal('06')]: completo('06'),
    [semanal('07')]: completo('07', { tipo: 'parcial' }),
  };
  const achado = await localizarCompleto(leitor(objetos));
  assert.deepEqual(achado, { chave: semanal('06'), versao: versao(semanal('06')), sha256: sha(corpo(semanal('06'))),
    catalogo: A, desde: '2027-01-06T03:17:00.000Z' });
  assert.equal((await localizarCompleto(leitor(objetos, { semCifra: [semanal('06')] }))).chave, semanal('03'));
  assert.equal((await localizarCompleto(leitor(objetos, { ocultas: [semanal('06')] }))).chave, semanal('03'));
  assert.equal(await localizarCompleto(leitor({})), null);
  await assert.rejects(() => localizarCompleto(leitor(objetos, { falhar: (a) => a[1] === 'list-object-versions' })));
  // A vida da base conta da gravacao da versao ou da captura, o que vier antes.
  const antiga = await localizarCompleto(leitor(objetos, { gravadas: { [semanal('06')]: '2027-01-02T00:00:00Z' } }));
  assert.equal(antiga.desde, '2027-01-02T00:00:00.000Z');
});

test('a base so e aceita depois de conferir os bytes da versao exata (R4-749-02)', async () => {
  const objetos = { [semanal('03')]: completo('03'), [semanal('06')]: completo('06') };
  const chamadas = [];
  assert.equal((await localizarCompleto(leitor(objetos, { bytes: { [semanal('06')]: 'corrompido' }, chamadas }))).chave, semanal('03'));
  const leituras = chamadas.filter((a) => a[1] === 'get-object');
  assert.equal(leituras.length, 2);
  for (const a of leituras) assert.equal(a[a.indexOf('--version-id') + 1], versao(a[a.indexOf('--key') + 1]));
  assert.equal(await localizarCompleto(leitor({ [semanal('06')]: completo('06') }, { bytes: { [semanal('06')]: '' } })), null);
});

test('o plano so baixa a base quando ela pode evitar um completo', async () => {
  const objetos = { [semanal('03')]: completo('03') };
  const chamadas = [];
  const { referencia: _, ...pedido } = quarta;
  const planejar = (mudanca = {}) => planejarBackup({ ...pedido, ...mudanca }, leitor(objetos, { chamadas }));
  assert.deepEqual(await planejar(), { tipo: 'parcial', motivo: 'catalogo_igual', completo: semanal('03'),
    completo_sha256: SHA, completo_versao: versao(semanal('03')), completo_desde: '2027-01-03T03:17:00.000Z' });
  chamadas.length = 0;
  for (const mudanca of [{ modo: 'completo' }, { snapshotEm: capturado('10') }, { impressao: 'indisponivel' }]) {
    const plano = await planejar(mudanca);
    assert.equal(plano.tipo, 'completo');
    assert.equal(plano.completo, '');
  }
  assert.equal(chamadas.length, 0);
  const plano = await planejarBackup(pedido, leitor(objetos, { falhar: () => true }));
  assert.equal(plano.motivo, 'sem_completo_valido');
});

test('o parcial so serve com a versao exata do completo de que depende', async () => {
  const objetos = {
    [semanal('03')]: completo('03'), [diario('04')]: parcial('04', '03'), [diario('05')]: parcial('05', '03'),
    [diario('06')]: completo('06'),
  };
  const achado = await localizarParcial(leitor(objetos));
  assert.equal(achado.chave, diario('05'));
  assert.equal(achado.versao, versao(diario('05')));
  assert.equal(achado.completo, semanal('03'));
  assert.equal(achado.completoVersao, versao(semanal('03')));
  assert.equal(achado.manifesto, B);
  const ok = { parciais: 2, semCompleto: 0, semJanela: 0, metadadosInvalidos: 0 };
  assert.deepEqual(await conferirParciais(leitor(objetos)), ok);

  const { [semanal('03')]: _, ...semBase } = objetos;
  assert.deepEqual(await conferirParciais(leitor(semBase)), { ...ok, semCompleto: 2 });
  assert.equal(await localizarParcial(leitor({ [diario('06')]: completo('06') })), null);
  await assert.rejects(() => localizarParcial(leitor(semBase)), /sem o completo/);

  // Oculto ainda e recuperavel: o parcial continua contado. O completo oculto ainda restaura, mas nao cobre o prazo (R4-749-13).
  assert.deepEqual(await conferirParciais(leitor(semBase, { ocultas: [diario('04')] })), { ...ok, semCompleto: 2 });
  assert.deepEqual(await conferirParciais(leitor(objetos, { ocultas: [semanal('03')] })), { ...ok, semJanela: 2 });
  assert.equal((await localizarParcial(leitor(objetos, { ocultas: [diario('05')] }))).chave, diario('04'));

  for (const defeito of [{ completosha256: B }, { catalogo: B }, { completoversao: 'outra' }]) {
    const r = await conferirParciais(leitor({ [semanal('03')]: completo('03'), [diario('04')]: parcial('04', '03', defeito) }));
    assert.deepEqual(r, { parciais: 1, semCompleto: 1, semJanela: 0, metadadosInvalidos: 0 }, JSON.stringify(defeito));
  }
});

test('copia com metadado perdido vira pendencia; completo legado continua reconhecido (R4-749-04)', async () => {
  const legado = (dia) => ({ sha256: SHA, capturadoem: capturado(dia) });
  const base = { [diario('01')]: legado('01'), [semanal('03')]: completo('03'), [diario('04')]: parcial('04', '03') };
  assert.deepEqual(await conferirParciais(leitor(base)), { parciais: 1, semCompleto: 0, semJanela: 0, metadadosInvalidos: 0 });
  assert.deepEqual(await conferirParciais(leitor({ [diario('01')]: legado('01') })), { parciais: 0, semCompleto: 0, semJanela: 0, metadadosInvalidos: 0 });
  const sem = (campo) => { const { [campo]: _, ...resto } = parcial('05', '03'); return resto; };
  const casos = [legado('05'), {}, parcial('05', '03', { completo: diario('03') }), parcial('05', '03', { completo: '../fora.dump' }),
    ...['tipo', 'catalogo', 'completo', 'completosha256', 'completoversao', 'manifesto', 'sha256', 'capturadoem'].map(sem)];
  for (const meta of casos) {
    const r = await conferirParciais(leitor({ ...base, [diario('05')]: meta }));
    assert.equal(r.metadadosInvalidos, 1, JSON.stringify(meta));
    // O ensaio nao pode cair em silencio para um parcial mais velho.
    await assert.rejects(() => localizarParcial(leitor({ ...base, [diario('05')]: meta })), /metadados/, JSON.stringify(meta));
  }
  assert.equal((await conferirParciais(leitor(base, { semCifra: [diario('04')] }))).metadadosInvalidos, 1);
});

test('cada copia enviada e conferida por metadados completos e, no modo economico, pelos bytes', async () => {
  const chaves = [diario('06'), semanal('06')];
  const meta = { tipo: 'completo', catalogo: A, sha256: SHA, capturadoem: capturado('06') };
  const texto = metadadosBackup({ tipo: 'completo', sha256: SHA, snapshotEm: capturado('06'), impressao: A });
  const objetos = Object.fromEntries(chaves.map((chave) => [chave, meta]));
  const bytes = Object.fromEntries(chaves.map((chave) => [chave, corpo(semanal('03'))]));
  const conferir = (o = objetos, opcoes = { bytes }, economico = true) => conferirCopias(leitor(o, opcoes), { chaves, metadados: texto, economico });
  assert.deepEqual(await conferir(), { copias: 2, bytes: true });
  assert.deepEqual(await conferir(objetos, {}, false), { copias: 2, bytes: false });
  await assert.rejects(() => conferir(objetos, { bytes: { ...bytes, [chaves[1]]: 'outro' } }), /conteudo/);
  for (const campo of Object.keys(meta)) {
    const { [campo]: _, ...resto } = meta;
    await assert.rejects(() => conferir({ ...objetos, [chaves[1]]: resto }, { bytes }, false), /metadados/, campo);
  }
  await assert.rejects(() => conferir({ ...objetos, [chaves[0]]: { ...meta, extra: '1' } }), /metadados/);
  await assert.rejects(() => conferirCopias(leitor(objetos), { chaves: [], metadados: texto, economico: true }), /copia/);
});

test('metadados identificam tipo, catalogo e dependencia', () => {
  const comum = { sha256: SHA, snapshotEm: capturado('06'), impressao: A };
  const dependencia = { completo: semanal('03'), completoSha256: B, completoVersao: '4_zabc', manifesto: A };
  assert.equal(metadadosBackup({ ...comum, tipo: 'completo' }),
    `sha256=${SHA},capturadoem=${capturado('06')},tipo=completo,catalogo=${A}`);
  assert.equal(metadadosBackup({ ...comum, tipo: 'parcial', ...dependencia }),
    `sha256=${SHA},capturadoem=${capturado('06')},tipo=parcial,catalogo=${A},completo=${semanal('03')},completosha256=${B},completoversao=4_zabc,manifesto=${A}`);
  assert.throws(() => metadadosBackup({ ...comum, tipo: 'parcial' }), /dependencia/);
  for (const falta of Object.keys(dependencia)) {
    assert.throws(() => metadadosBackup({ ...comum, tipo: 'parcial', ...dependencia, [falta]: undefined }), /dependencia/, falta);
  }
  assert.throws(() => metadadosBackup({ ...comum, tipo: 'parcial', ...dependencia, completoVersao: 'x,tipo=completo' }), /dependencia/);
  assert.throws(() => metadadosBackup({ ...comum, tipo: 'parcial', impressao: 'indisponivel', ...dependencia }), /dependencia/);
  assert.throws(() => metadadosBackup({ ...comum, tipo: 'outro' }), /Tipo/);
  assert.throws(() => metadadosBackup({ ...comum, tipo: 'completo', impressao: 'x,tipo=parcial' }), /catalogo/);
  assert.throws(() => metadadosBackup({ ...comum, tipo: 'completo', sha256: 'x' }), /Checksum/);
});
