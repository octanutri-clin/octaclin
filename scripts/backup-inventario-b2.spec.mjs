import assert from 'node:assert/strict';
import test from 'node:test';
import { calcularDestinosBackup } from './backup-producao.mjs';
import { inventariarRetencaoB2 } from './backup-inventario-b2.mjs';

const dia = 86_400_000;
const agora = Date.parse('2026-12-20T09:00:00Z');
const snapshotEm = '2026-12-20T08:00:00Z';
const backupFile = 'octaclin-postgres-20261220T080000Z.dump';
const authUrl = 'https://api.backblazeb2.com/b2api/v4/b2_authorize_account';
const apiUrl = 'https://api001.backblazeb2.com';
const env = {
  B2_BACKUP_BUCKET: 'bucket-sintetico',
  B2_BACKUP_ENDPOINT: 'https://s3.us-east-005.backblazeb2.com',
  AWS_ACCESS_KEY_ID: 'id-sintetico',
  AWS_SECRET_ACCESS_KEY: 'chave-sintetica',
};
const allowed = {
  buckets: [{ id: 'bucket-alvo', name: env.B2_BACKUP_BUCKET }],
  namePrefix: null,
  capabilities: ['listFiles', 'readFileRetentions', 'readFileLegalHolds'],
};
const ler = (value) => ({ isClientAuthorizedToRead: true, value });
const versao = (dados = {}) => ({
  bucketId: 'bucket-alvo',
  fileId: 'versao-sintetica',
  fileName: 'monthly/backup-1.dump',
  action: 'upload',
  uploadTimestamp: String(agora - dia),
  fileRetention: ler({ mode: null, retainUntilTimestamp: null }),
  legalHold: ler(null),
  ...dados,
});
const pagina = (files = [], cursores = {}) => ({ files, nextFileName: null, nextFileId: null, ...cursores });

function simular({
  autorizacao = allowed,
  alvo = [{ bucketId: 'bucket-alvo', bucketName: env.B2_BACKUP_BUCKET }],
  storage = {},
  resposta = () => pagina(),
} = {}) {
  const chamadas = [];
  return {
    chamadas,
    async fetcher(url, options) {
      const destino = new URL(url);
      chamadas.push({ url: destino, options });
      assert.equal(options.redirect, 'error');
      assert(options.signal instanceof AbortSignal);
      if (destino.href === authUrl) {
        assert.equal(options.method, 'GET');
        assert.equal(options.headers.Authorization, `Basic ${Buffer.from('id-sintetico:chave-sintetica').toString('base64')}`);
        return Response.json({
          accountId: 'conta-sintetica',
          authorizationToken: 'sessao-sintetica',
          apiInfo: { storageApi: { apiUrl, s3ApiUrl: env.B2_BACKUP_ENDPOINT, allowed: autorizacao, ...storage } },
        });
      }
      assert.equal(destino.origin, apiUrl);
      assert.equal(options.headers.Authorization, 'sessao-sintetica');
      if (destino.pathname === '/b2api/v4/b2_list_buckets') {
        assert.equal(options.method, 'POST');
        assert.deepEqual(JSON.parse(options.body), { accountId: 'conta-sintetica', bucketName: env.B2_BACKUP_BUCKET });
        return Response.json({ buckets: alvo });
      }
      assert.equal(destino.pathname, '/b2api/v4/b2_list_file_versions');
      assert.equal(options.method, 'GET');
      assert.equal(destino.searchParams.get('bucketId'), 'bucket-alvo');
      return Response.json(resposta(destino));
    },
  };
}

test('segue os dois cursores e separa backlog desbloqueado de versoes validas', async () => {
  const { fetcher, chamadas } = simular({ resposta: (url) => {
    if (!url.searchParams.has('startFileName')) {
      const legada = versao({ uploadTimestamp: agora - 31 * dia, fileRetention: ler({ mode: null }) });
      return pagina([legada, versao({ action: 'hide' })], {
        nextFileName: 'weekly/backup + 2.dump',
        nextFileId: 'versao+2',
      });
    }
    assert.equal(url.searchParams.get('startFileName'), 'weekly/backup + 2.dump');
    assert.equal(url.searchParams.get('startFileId'), 'versao+2');
    return pagina([versao({ fileName: 'weekly/backup + 2.dump', legalHold: ler('off') })]);
  } });
  assert.deepEqual(await inventariarRetencaoB2({ env, agora, fetcher }), { versoes: 2, pendentesExpiracao: 1 });
  assert.equal(chamadas.length, 3);
});

test('validacao administrativa resolve um unico bucket e exige listBuckets', async () => {
  const autorizacao = { ...allowed, buckets: null, capabilities: [...allowed.capabilities, 'listBuckets'] };
  const { fetcher, chamadas } = simular({ autorizacao });
  assert.deepEqual(await inventariarRetencaoB2({ env, agora, fetcher }), { versoes: 0, pendentesExpiracao: 0 });
  assert.equal(chamadas.length, 3);
  const semListagem = simular({ autorizacao: { ...autorizacao, capabilities: allowed.capabilities } });
  await assert.rejects(inventariarRetencaoB2({ env, agora, fetcher: semListagem.fetcher }), /listBuckets/);
  assert.equal(semListagem.chamadas.length, 1);
});

test('falha fechada em origem, escopo, autorizacao, cursor e retencao incorretos', async () => {
  for (const fixture of [
    { storage: { apiUrl: 'https://api.exemplo.invalid' } },
    { storage: { s3ApiUrl: 'https://s3.us-west-001.backblazeb2.com' } },
    { autorizacao: { ...allowed, namePrefix: 'daily/' } },
    { autorizacao: { ...allowed, buckets: [{ id: 'outro', name: 'outro' }] } },
    { autorizacao: { ...allowed, capabilities: ['listFiles'] } },
    { resposta: () => pagina([], { nextFileName: 'nome', nextFileId: null }) },
    { resposta: () => pagina([], { nextFileName: 'mesmo', nextFileId: 'mesmo' }) },
    { resposta: () => pagina([versao({ fileRetention: { isClientAuthorizedToRead: false } })]) },
    { resposta: () => pagina([versao({ fileRetention: ler({}) })]) },
    { resposta: () => pagina([versao({ fileRetention: ler({ mode: null, retainUntilTimestamp: agora }) })]) },
    { resposta: () => pagina([versao({ fileRetention: ler({ mode: 'compliance' }) })]) },
    { resposta: () => pagina([versao({ legalHold: { isClientAuthorizedToRead: true } })]) },
    { resposta: () => pagina([versao({ legalHold: ler('on') })]) },
    { resposta: () => pagina([versao({ fileRetention: ler({ mode: 'compliance', retainUntilTimestamp: agora + 27 * dia }) })]) },
    { resposta: () => pagina([versao({ uploadTimestamp: '1e6' })]) },
    { resposta: () => pagina([versao({ fileName: 'fora/backup.dump' })]) },
  ]) {
    await assert.rejects(inventariarRetencaoB2({ env, agora, fetcher: simular(fixture).fetcher }));
  }
});

test('pos-upload exige todas as novas copias e seus checksums com compliance se comprovado no bucket', async () => {
  const inicio = Date.parse(snapshotEm);
  const arquivos = calcularDestinosBackup(backupFile, new Date(snapshotEm)).destinos.flatMap((nome) =>
    [nome, `${nome}.sha256`].map((fileName) => versao({
      fileName, uploadTimestamp: inicio + 5000,
      fileRetention: ler({ mode: 'compliance', retainUntilTimestamp: inicio + 25 * dia }),
    })));
  assert.equal(arquivos.length, 4);
  const entrada = { env, agora, backupFile, snapshotEm, imutabilidade: 'object_lock_compliance' };
  assert.deepEqual(await inventariarRetencaoB2({ ...entrada,
    fetcher: simular({ resposta: () => pagina(arquivos) }).fetcher,
  }), { versoes: 4, pendentesExpiracao: 0 });
  for (const lista of [
    arquivos.slice(1),
    [{ ...arquivos[0], uploadTimestamp: inicio - 1 }, ...arquivos.slice(1)],
    [{ ...arquivos[0], action: 'hide' }, ...arquivos],
    [{ ...arquivos[0], fileRetention: ler({ mode: null, retainUntilTimestamp: null }) }, ...arquivos.slice(1)],
  ]) {
    await assert.rejects(inventariarRetencaoB2({ ...entrada, fetcher: simular({ resposta: () => pagina(lista) }).fetcher }));
  }
});
