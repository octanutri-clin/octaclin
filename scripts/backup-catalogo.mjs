import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';
import { partesData } from './backup-producao.mjs';

// Backup leve: o catalogo publico de alimentos so vai nos completos. Cada parcial aponta para a versao exata do
// completo que tem o mesmo catalogo. Os metadados ficam no proprio objeto do B2 e sao lidos pela API S3.
const HASH = /^[0-9a-f]{64}$/;
const VERSAO = /^[\w.-]{1,256}$/;
const DIA_MS = 86_400_000;
// Domingo a sabado cabe em 7 dias. Se o domingo falhar, a segunda-feira ja faz um completo.
export const IDADE_MAXIMA_COMPLETO_DIAS = 7;
const DUMP = String.raw`octaclin-postgres-\d{8}T\d{6}Z\.dump`;
const CHAVE_SEMANAL = new RegExp(String.raw`^weekly/\d{4}/${DUMP}$`);
const CHAVE_DIARIA = new RegExp(String.raw`^daily/\d{4}/\d{2}/${DUMP}$`);

const regras = JSON.parse(readFileSync(new URL('../.github/backblaze-backup-lifecycle.json', import.meta.url), 'utf8')).Rules;
const regra = (prefixo) => regras.find(({ Filter, Expiration }) => Filter.Prefix === prefixo && Expiration?.Days);
// O completo so tem garantia ate a expiracao. O parcial pode durar o pior caso de backup-retencao-b2.sh:
// max(expiracao, Object Lock) + versao nao corrente + 2 dias de cadencia. O plano soma 1 dia pela duracao da rodada.
const CADENCIA_DIAS = 2;
const VIDA_MINIMA_COMPLETO_DIAS = regra('weekly/').Expiration.Days;
function vidaMaximaParcialDias(lockDias) {
  const { Expiration, NoncurrentVersionExpiration } = regra('daily/');
  return Math.max(Expiration.Days, lockDias) + NoncurrentVersionExpiration.NoncurrentDays + CADENCIA_DIAS + 1;
}

export function decidirTipoBackup({ modo, restoreManual, impressao, snapshotEm, referencia, lockDias }) {
  const completo = (motivo) => ({ tipo: 'completo', motivo });
  if (!modo || modo === 'completo') return completo('modo_completo');
  if (modo !== 'economico') throw new Error('OCTACLIN_BACKUP_MODO deve ser completo ou economico.');
  const snapshot = new Date(snapshotEm);
  const { day, weekday } = partesData(snapshot, 'America/Sao_Paulo');
  if (weekday === 'Sun') return completo('domingo');
  if (day === '01') return completo('primeiro_dia');
  if (restoreManual) return completo('restore_manual');
  if (!HASH.test(impressao ?? '')) return completo('impressao_indisponivel');
  if (!referencia) return completo('sem_completo_valido');
  const idadeDias = (snapshot.getTime() - Date.parse(referencia.desde)) / DIA_MS;
  if (!(idadeDias >= 0 && idadeDias <= IDADE_MAXIMA_COMPLETO_DIAS)) return completo('completo_antigo');
  if (referencia.catalogo !== impressao) return completo('catalogo_alterado');
  if (!Number.isInteger(lockDias) || lockDias < 0
    || idadeDias + vidaMaximaParcialDias(lockDias) > VIDA_MINIMA_COMPLETO_DIAS) return completo('completo_expira_antes');
  return { tipo: 'parcial', motivo: 'catalogo_igual' };
}

export function metadadosBackup({ tipo, sha256, snapshotEm, impressao, completo, completoSha256, completoVersao, manifesto }) {
  if (!HASH.test(sha256 ?? '') || Number.isNaN(Date.parse(snapshotEm))) throw new Error('Checksum ou instante invalido.');
  if (!HASH.test(impressao ?? '') && impressao !== 'indisponivel') throw new Error('Impressao do catalogo invalida.');
  const itens = [`sha256=${sha256}`, `capturadoem=${snapshotEm}`, `tipo=${tipo}`, `catalogo=${impressao}`];
  if (tipo === 'parcial') {
    if (!HASH.test(impressao) || !CHAVE_SEMANAL.test(completo ?? '') || !HASH.test(completoSha256 ?? '')
      || !VERSAO.test(completoVersao ?? '') || !HASH.test(manifesto ?? '')) {
      throw new Error('Backup parcial sem dependencia valida.');
    }
    itens.push(`completo=${completo}`, `completosha256=${completoSha256}`, `completoversao=${completoVersao}`, `manifesto=${manifesto}`);
  } else if (tipo !== 'completo') {
    throw new Error('Tipo de backup invalido.');
  }
  return itens.join(',');
}

const lerMetadados = (texto) => Object.fromEntries(texto.split(',').map((item) => {
  const corte = item.indexOf('=');
  return [item.slice(0, corte), item.slice(corte + 1)];
}));

// 'completo' ou 'parcial' somente com o contrato inteiro; 'legado' e o completo gravado antes do modo economico.
function classificar(meta) {
  try {
    const { tipo, sha256, capturadoem, catalogo, completo, completosha256, completoversao, manifesto } = meta;
    const texto = metadadosBackup({ tipo, sha256, snapshotEm: capturadoem, impressao: catalogo, completo,
      completoSha256: completosha256, completoVersao: completoversao, manifesto });
    return isDeepStrictEqual(lerMetadados(texto), { ...meta }) ? tipo : 'invalido';
  } catch {
    const legado = Object.keys(meta).sort().join() === 'capturadoem,sha256' && HASH.test(meta.sha256);
    return legado ? 'legado' : 'invalido';
  }
}

const executar = promisify(execFile);
async function awsCli(args) {
  try {
    const { stdout } = await executar('aws', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    return stdout;
  } catch {
    // A resposta bruta do provedor nao vai para o log.
    throw new Error('Falha ao consultar o bucket de backup.');
  }
}

const instante = (chave) => chave.slice(chave.lastIndexOf('/') + 1);

export function criarLeitorB2({ env = process.env, aws = awsCli } = {}) {
  const alvo = ['--bucket', env.B2_BACKUP_BUCKET, '--endpoint-url', env.B2_BACKUP_ENDPOINT, '--output', 'json'];
  const objeto = ({ chave, versao }) => ['--key', chave, ...(versao ? ['--version-id', versao] : []), ...alvo];
  return {
    // Todas as versoes recuperaveis, inclusive as ocultas. Mais nova primeiro: o instante no nome ordena.
    async versoes(prefixo, formato) {
      // Pagina a pagina: a juncao automatica do CLI descarta o aviso de lista cortada (R4-749-14).
      const versoes = [];
      const vistos = new Set();
      for (let marcador = []; marcador;) {
        const pagina = JSON.parse((await aws(['s3api', 'list-object-versions', '--no-paginate', '--prefix', prefixo, ...marcador, ...alvo])) || '{}');
        versoes.push(...(pagina.Versions ?? []));
        const proximo = pagina.IsTruncated === false ? null : ['--key-marker', pagina.NextKeyMarker, '--version-id-marker', pagina.NextVersionIdMarker];
        if (proximo && (pagina.IsTruncated !== true || !proximo[1] || !proximo[3] || vistos.has(JSON.stringify(proximo)))) {
          throw new Error('Lista de versoes do bucket incompleta.');
        }
        // Marcador repetido, mesmo intercalado com outros, nunca chegaria ao fim (R4-749-15).
        vistos.add(JSON.stringify(proximo));
        marcador = proximo;
      }
      return versoes.filter(({ Key }) => formato.test(Key))
        .map(({ Key, VersionId, IsLatest, LastModified }) => ({ chave: Key, versao: VersionId, atual: IsLatest === true, gravadaEm: LastModified }))
        .sort((a, b) => instante(b.chave).localeCompare(instante(a.chave)));
    },
    async cabecalho(item) {
      const { Metadata, ServerSideEncryption, VersionId, LastModified, ObjectLockMode, ObjectLockRetainUntilDate } =
        JSON.parse(await aws(['s3api', 'head-object', ...objeto(item)]));
      return { meta: ServerSideEncryption === 'AES256' ? Metadata ?? {} : {}, versao: VersionId, gravadaEm: LastModified,
        lock: ObjectLockMode || ObjectLockRetainUntilDate ? { modo: ObjectLockMode, ate: ObjectLockRetainUntilDate } : null };
    },
    // Hash dos bytes baixados: o valor declarado em metadado ou sidecar nao prova o conteudo.
    async conteudoSha256(item) {
      const pasta = await mkdtemp(join(env.BACKUP_DIR || tmpdir(), 'conferencia-'));
      try {
        const arquivo = join(pasta, 'objeto');
        await aws(['s3api', 'get-object', ...objeto(item), arquivo]);
        const hash = createHash('sha256');
        for await (const parte of createReadStream(arquivo)) hash.update(parte);
        return hash.digest('hex');
      } finally {
        await rm(pasta, { recursive: true, force: true });
      }
    },
  };
}

export async function localizarCompleto(leitor) {
  for (const item of await leitor.versoes('weekly/', CHAVE_SEMANAL)) {
    if (!item.atual || !VERSAO.test(item.versao ?? '')) continue;
    const { meta } = await leitor.cabecalho(item);
    if (classificar(meta) !== 'completo' || !HASH.test(meta.catalogo)) continue;
    const desde = Math.min(Date.parse(meta.capturadoem), Date.parse(item.gravadaEm));
    if (Number.isNaN(desde) || (await leitor.conteudoSha256(item)) !== meta.sha256) continue;
    return { chave: item.chave, versao: item.versao, sha256: meta.sha256, catalogo: meta.catalogo, desde: new Date(desde).toISOString() };
  }
  return null;
}

export async function planejarBackup(pedido, leitor) {
  let referencia = null;
  let plano = decidirTipoBackup({ ...pedido, referencia });
  // So consulta e baixa a base quando ela e o que falta para evitar um completo.
  if (plano.motivo === 'sem_completo_valido') {
    try {
      referencia = await localizarCompleto(leitor);
    } catch {
      console.error('::warning::Nao foi possivel localizar o ultimo completo; esta rodada sera completa.');
    }
    plano = decidirTipoBackup({ ...pedido, referencia });
  }
  const base = plano.tipo === 'parcial' ? referencia : null;
  return { ...plano, completo: base?.chave ?? '', completo_sha256: base?.sha256 ?? '', completo_versao: base?.versao ?? '',
    completo_desde: base?.desde ?? '' };
}

const MODOS_LOCK = ['COMPLIANCE', 'GOVERNANCE'];
// A regra de 27 dias so vale para a versao corrente. Regravada a chave, a antiga sai em um dia: so o bloqueio dela
// garante alguma coisa, e o que nao for legivel vira NaN, que nunca cobre (R4-749-13).
function fimDaBase({ atual, lock }, desdeMs) {
  if (atual) return desdeMs + VIDA_MINIMA_COMPLETO_DIAS * DIA_MS;
  return MODOS_LOCK.includes(lock?.modo) ? Date.parse(lock.ate) : NaN;
}
// Ultimo instante em que a versao gravada ainda pode ser recuperada, pelo prazo efetivo dela.
function fimDoParcial(gravadaEm, lock) {
  const { Expiration, NoncurrentVersionExpiration } = regra('daily/');
  return Math.max(Date.parse(gravadaEm) + Expiration.Days * DIA_MS, lock ? Date.parse(lock.ate) : 0)
    + (NoncurrentVersionExpiration.NoncurrentDays + CADENCIA_DIAS) * DIA_MS;
}

// Refaz a conta do plano com o prazo efetivo de cada versao publicada (R4-749-01). O que nao for lido nao esta coberto.
// `folgaDias`: a sonda e gravada antes do parcial, que pode terminar de subir bem depois dela.
export async function conferirJanela(leitor, { chaves, base, lockDias, folgaDias = 0 }) {
  try {
    const { lock: lockBase } = await leitor.cabecalho(base);
    const versoes = await leitor.versoes('weekly/', CHAVE_SEMANAL);
    const atual = versoes.some((item) => item.chave === base.chave && item.versao === base.versao && item.atual);
    const limite = fimDaBase({ atual, lock: lockBase }, Date.parse(base.desde)) - folgaDias * DIA_MS;
    for (const chave of chaves) {
      const { gravadaEm, lock } = await leitor.cabecalho({ chave });
      if (lock ? !MODOS_LOCK.includes(lock.modo) : lockDias !== 0) return { coberta: false };
      if (!(fimDoParcial(gravadaEm, lock) <= limite)) return { coberta: false };
    }
    return { coberta: chaves.length > 0 };
  } catch {
    return { coberta: false };
  }
}

async function inventariar(leitor) {
  const ler = async (prefixo, formato) => {
    const itens = [];
    for (const item of await leitor.versoes(prefixo, formato)) {
      const { meta, lock } = await leitor.cabecalho(item);
      itens.push({ ...item, meta, lock, classe: classificar(meta) });
    }
    return itens;
  };
  const semanais = await ler('weekly/', CHAVE_SEMANAL);
  const diarios = await ler('daily/', CHAVE_DIARIA);
  // O codigo que grava `tipo` grava em toda copia: sem ele, so e legado o que veio antes da primeira copia tipada.
  const tipados = [...semanais, ...diarios].filter(({ meta }) => meta.tipo).map(({ chave }) => instante(chave)).sort();
  const invalido = ({ classe, chave }) => classe === 'invalido' || (classe === 'legado' && instante(chave) > (tipados[0] ?? '~'));
  // Toda versao conta, inclusive a que um completo encobriu na mesma chave: ela continua recuperavel (R4-749-01).
  const parciais = diarios.filter(({ classe }) => classe === 'parcial').map(({ chave, versao, atual, gravadaEm, lock, meta }) => {
    const base = semanais.find((item) => item.classe === 'completo' && item.chave === meta.completo
      && item.versao === meta.completoversao && item.meta.sha256 === meta.completosha256 && item.meta.catalogo === meta.catalogo);
    const desde = base ? Math.min(Date.parse(base.meta.capturadoem), Date.parse(base.gravadaEm)) : NaN;
    return {
      chave, versao, atual, sha256: meta.sha256, catalogo: meta.catalogo, manifesto: meta.manifesto,
      completo: meta.completo, completoVersao: meta.completoversao, completoSha256: meta.completosha256,
      integro: Boolean(base), coberto: fimDoParcial(gravadaEm, lock) <= (base ? fimDaBase(base, desde) : NaN),
    };
  });
  return { parciais, invalidos: [...semanais, ...diarios].filter(invalido) };
}

export async function conferirParciais(leitor) {
  const { parciais, invalidos } = await inventariar(leitor);
  return { parciais: parciais.length, semCompleto: parciais.filter(({ integro }) => !integro).length,
    // Base ainda existe, mas pode expirar antes do parcial: o aviso sai antes da perda.
    semJanela: parciais.filter(({ integro, coberto }) => integro && !coberto).length, metadadosInvalidos: invalidos.length };
}

export async function localizarParcial(leitor) {
  const { parciais, invalidos } = await inventariar(leitor);
  if (invalidos.length) throw new Error('Ha copia com metadados incompletos; o parcial mais recente nao esta comprovado.');
  const recente = parciais.find(({ atual }) => atual);
  if (!recente) return null;
  if (!recente.integro) throw new Error('O parcial mais recente esta sem o completo correspondente.');
  return recente;
}

// Os parciais dependem dos metadados: uma copia so vale se devolver exatamente o que foi enviado.
export async function conferirCopias(leitor, { chaves, metadados, economico }) {
  if (!Array.isArray(chaves) || chaves.length === 0) throw new Error('Nenhuma copia para conferir.');
  const esperado = lerMetadados(metadados);
  for (const chave of chaves) {
    const { meta, versao } = await leitor.cabecalho({ chave });
    if (!isDeepStrictEqual({ ...meta }, esperado)) throw new Error('Copia remota com metadados diferentes dos enviados.');
    if (economico && (await leitor.conteudoSha256({ chave, versao })) !== esperado.sha256) {
      throw new Error('Copia remota com conteudo diferente do enviado.');
    }
  }
  return { copias: chaves.length, bytes: economico };
}

async function executarCli([comando, ...argumentos], env = process.env) {
  const leitor = criarLeitorB2({ env });
  const lockDias = /^\d+$/.test(env.LOCK_DIAS ?? '') ? Number(env.LOCK_DIAS) : undefined;
  if (comando === 'planejar') {
    const [impressao, snapshotEm] = argumentos;
    return planejarBackup({ modo: env.OCTACLIN_BACKUP_MODO, restoreManual: env.RESTORE_MANUAL === 'true', impressao, snapshotEm, lockDias }, leitor);
  }
  if (comando === 'metadados') {
    const [tipo, sha256, snapshotEm, impressao, completo, completoSha256, completoVersao, manifesto] = argumentos;
    return metadadosBackup({ tipo, sha256, snapshotEm, impressao, completo, completoSha256, completoVersao, manifesto });
  }
  if (comando === 'conferir-copias') {
    const [chaves, metadados] = argumentos;
    return conferirCopias(leitor, { chaves: JSON.parse(chaves), metadados, economico: env.OCTACLIN_BACKUP_MODO === 'economico' });
  }
  if (comando === 'conferir-janela') {
    const [chaves, chave, versao, desde, folga = '0'] = argumentos;
    return conferirJanela(leitor, { chaves: JSON.parse(chaves), base: { chave, versao, desde }, lockDias, folgaDias: Number(folga) });
  }
  if (comando === 'localizar-parcial') return localizarParcial(leitor);
  if (comando === 'conferir-parciais') return conferirParciais(leitor);
  throw new Error('Comando esperado: planejar, metadados, conferir-janela, conferir-copias, localizar-parcial ou conferir-parciais.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const resultado = await executarCli(process.argv.slice(2));
    console.log(typeof resultado === 'string' ? resultado : JSON.stringify(resultado));
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : 'Falha no plano de backup.');
    process.exitCode = 1;
  }
}
