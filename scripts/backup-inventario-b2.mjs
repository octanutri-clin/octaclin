import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { calcularDestinosBackup, endpointBackupB2Valido, RETENCAO_MAXIMA_BACKUP_DIAS } from './backup-producao.mjs';

const AUTH = 'https://api.backblazeb2.com/b2api/v4/b2_authorize_account';
const DIA_MS = 86_400_000;
const CAPACIDADES = ['listFiles', 'readFileRetentions', 'readFileLegalHolds'];
const POLITICA = new URL('../.github/backblaze-backup-lifecycle.json', import.meta.url);

function exigir(condicao, mensagem) {
  if (!condicao) throw new Error(mensagem);
}

const texto = (valor) => typeof valor === 'string' && valor.trim().length > 0;
const origem = (url) => url.replace(/\/$/, '');

function timestamp(valor) {
  const numero = typeof valor === 'string' && /^\d+$/.test(valor) ? Number(valor) : valor;
  exigir(Number.isSafeInteger(numero) && numero > 0, 'Timestamp do inventario B2 invalido.');
  return numero;
}

function verificarVersao(arquivo, limite, agora) {
  const gravadaEm = timestamp(arquivo.uploadTimestamp);
  exigir(gravadaEm <= agora, 'Timestamp futuro no inventario B2.');
  const lock = arquivo.fileRetention;
  const hold = arquivo.legalHold;
  exigir(lock?.isClientAuthorizedToRead === true && hold?.isClientAuthorizedToRead === true,
    'A chave B2 nao comprovou leitura de retencao e legal hold da versao.');
  exigir(hold.value === null || hold.value === 'off', 'Legal hold ativo ou invalido em uma versao de backup.');
  const { mode, retainUntilTimestamp } = lock.value ?? {};
  if (mode === null && (retainUntilTimestamp === null || retainUntilTimestamp === undefined)) {
    return { gravadaEm, compliance: false };
  }
  exigir(mode === 'compliance' || mode === 'governance', 'Modo de retencao B2 invalido.');
  const ate = timestamp(retainUntilTimestamp);
  exigir(ate >= gravadaEm, 'Retencao B2 invalida para a gravacao.');
  exigir(ate <= agora || ate - gravadaEm <= limite * DIA_MS, 'Object Lock de uma versao ultrapassa o teto da politica.');
  return { gravadaEm, compliance: mode === 'compliance' && ate > agora };
}

export async function inventariarRetencaoB2({
  env = process.env,
  fetcher = fetch,
  agora = Date.now(),
  backupFile,
  snapshotEm,
  imutabilidade = 'nao_comprovada',
  copia = 'padrao',
} = {}) {
  exigir(endpointBackupB2Valido(env.B2_BACKUP_ENDPOINT) && texto(env.B2_BACKUP_BUCKET),
    'Alvo do inventario B2 invalido.');
  exigir(texto(env.AWS_ACCESS_KEY_ID) && texto(env.AWS_SECRET_ACCESS_KEY), 'Credencial de inventario B2 ausente.');

  async function requisitar(url, method, authorization, dados) {
    try {
      const sinal = AbortSignal.any([prazo, AbortSignal.timeout(10_000)]);
      const resposta = await fetcher(url, {
        method,
        headers: { Authorization: authorization, ...(dados ? { 'Content-Type': 'application/json' } : {}) },
        body: dados ? JSON.stringify(dados) : undefined,
        redirect: 'error',
        signal: sinal,
      });
      if (resposta.ok) return await resposta.json();
    } catch { /* Nenhuma resposta bruta ou diagnostico de rede vai para a saida. */ }
    throw new Error('Falha ao consultar o inventario B2.');
  }

  const prazo = AbortSignal.timeout(120_000);
  const chave = Buffer.from(`${env.AWS_ACCESS_KEY_ID}:${env.AWS_SECRET_ACCESS_KEY}`, 'utf8').toString('base64');
  const auth = await requisitar(AUTH, 'GET', `Basic ${chave}`);
  const storage = auth?.apiInfo?.storageApi;
  exigir(texto(auth?.accountId) && texto(auth.authorizationToken)
    && typeof storage?.apiUrl === 'string' && /^https:\/\/api[0-9]+\.backblazeb2\.com\/?$/.test(storage.apiUrl)
    && endpointBackupB2Valido(storage?.s3ApiUrl) && origem(storage.s3ApiUrl) === origem(env.B2_BACKUP_ENDPOINT),
  'A autorizacao B2 nao confirmou o endpoint regional esperado.');
  const allowed = storage.allowed;
  exigir(Array.isArray(allowed?.capabilities) && CAPACIDADES.every((capacidade) => allowed.capabilities.includes(capacidade))
    && (allowed.namePrefix === null || allowed.namePrefix === '') && (allowed.buckets === null || Array.isArray(allowed.buckets)),
  'A chave B2 nao comprovou as capacidades do inventario completo.');

  const api = `${origem(storage.apiUrl)}/b2api/v4`;
  const { buckets } = allowed;
  let alvos;
  if (buckets === null || buckets.length === 0) {
    exigir(allowed.capabilities.includes('listBuckets'), 'A chave administrativa B2 precisa de listBuckets.');
    const resposta = await requisitar(`${api}/b2_list_buckets`, 'POST', auth.authorizationToken, {
      accountId: auth.accountId, bucketName: env.B2_BACKUP_BUCKET,
    });
    exigir(Array.isArray(resposta?.buckets), 'Resposta de identificacao do bucket B2 invalida.');
    alvos = resposta.buckets.filter((bucket) => bucket?.bucketName === env.B2_BACKUP_BUCKET).map((bucket) => bucket.bucketId);
  } else {
    alvos = buckets.filter((bucket) => bucket?.name === env.B2_BACKUP_BUCKET).map((bucket) => bucket.id);
  }
  const [bucketId] = alvos;
  exigir(alvos.length === 1 && texto(bucketId), 'A autorizacao B2 nao confirmou o bucket de backup.');

  const regras = JSON.parse(readFileSync(POLITICA, 'utf8')).Rules.filter((regra) => regra.Expiration?.Days > 0);
  const novas = new Set();
  let snapshotMs;
  if (backupFile !== undefined || snapshotEm !== undefined) {
    snapshotMs = timestamp(Date.parse(snapshotEm));
    exigir(snapshotMs <= agora && texto(backupFile), 'Rodada de backup invalida.');
    for (const destino of calcularDestinosBackup(backupFile, new Date(snapshotMs), { duravel: copia === 'duravel' }).destinos) {
      novas.add(destino);
      novas.add(`${destino}.sha256`);
    }
  }

  let versoes = 0;
  let pendentesExpiracao = 0;
  let cursorNome = null;
  let cursorId = null;
  const cursores = new Set();
  do {
    const url = new URL(`${api}/b2_list_file_versions`);
    url.searchParams.set('bucketId', bucketId);
    url.searchParams.set('maxFileCount', '1000');
    if (cursorNome !== null) {
      url.searchParams.set('startFileName', cursorNome);
      url.searchParams.set('startFileId', cursorId);
    }
    const pagina = await requisitar(url, 'GET', auth.authorizationToken);
    exigir(Array.isArray(pagina?.files), 'Pagina do inventario B2 invalida.');
    for (const arquivo of pagina.files) {
      exigir(arquivo?.bucketId === bucketId && texto(arquivo.fileName) && texto(arquivo.fileId), 'Versao do inventario B2 invalida.');
      if (arquivo.action === 'start') continue;
      if (arquivo.action === 'hide') {
        exigir(!novas.has(arquivo.fileName), 'Uma versao da rodada esta ocultada no inventario B2.');
        continue;
      }
      exigir(arquivo.action === 'upload', 'Acao desconhecida no inventario B2.');
      const aplicaveis = regras.filter((regra) => arquivo.fileName.startsWith(regra.Filter.Prefix));
      exigir(aplicaveis.length === 1, 'Versao sem regra exclusiva de retencao no bucket de backup.');
      const limite = RETENCAO_MAXIMA_BACKUP_DIAS - aplicaveis[0].NoncurrentVersionExpiration.NoncurrentDays - 2;
      const { gravadaEm, compliance } = verificarVersao(arquivo, limite, agora);
      versoes++;
      if (agora - gravadaEm > RETENCAO_MAXIMA_BACKUP_DIAS * DIA_MS) pendentesExpiracao++;
      if (novas.has(arquivo.fileName) && gravadaEm >= snapshotMs) {
        exigir(imutabilidade !== 'object_lock_compliance' || compliance, 'Object Lock COMPLIANCE ausente em uma versao da rodada.');
        novas.delete(arquivo.fileName);
      }
    }
    cursorNome = pagina.nextFileName;
    cursorId = pagina.nextFileId;
    exigir((cursorNome === null && cursorId === null) || (texto(cursorNome) && texto(cursorId)),
      'Cursor do inventario B2 invalido.');
    if (cursorNome !== null) {
      const cursor = JSON.stringify([cursorNome, cursorId]);
      exigir(!cursores.has(cursor), 'Cursor repetido no inventario B2.');
      cursores.add(cursor);
    }
  } while (cursorNome !== null);
  exigir(novas.size === 0, 'O inventario B2 nao confirmou todas as versoes da rodada.');
  return { versoes, pendentesExpiracao };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , backupFile, snapshotEm, imutabilidade, copia] = process.argv;
  try {
    const resultado = await inventariarRetencaoB2({ backupFile, snapshotEm, imutabilidade, copia });
    console.log(JSON.stringify(resultado));
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : 'Falha no inventario B2.');
    process.exitCode = 1;
  }
}
