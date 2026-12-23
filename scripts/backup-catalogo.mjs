import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { partesData } from './backup-producao.mjs';

// Backup leve: o catalogo publico de alimentos so vai nos completos. Cada parcial aponta para o completo que tem o
// mesmo catalogo. Os metadados ficam no proprio objeto do B2 e sao lidos pela API S3.
const HASH = /^[0-9a-f]{64}$/;
const DIA_MS = 86_400_000;
// Domingo a sabado cabe em 7 dias. Se o domingo falhar, a segunda-feira ja faz um completo.
export const IDADE_MAXIMA_COMPLETO_DIAS = 7;
const DUMP = String.raw`octaclin-postgres-\d{8}T\d{6}Z\.dump`;
const CHAVE_SEMANAL = new RegExp(String.raw`^weekly/\d{4}/${DUMP}$`);
const CHAVE_DIARIA = new RegExp(String.raw`^daily/\d{4}/\d{2}/${DUMP}$`);

export function decidirTipoBackup({ modo, restoreManual, impressao, snapshotEm, referencia }) {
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
  const idade = snapshot.getTime() - Date.parse(referencia.capturadoem);
  if (!(idade >= 0 && idade <= IDADE_MAXIMA_COMPLETO_DIAS * DIA_MS)) return completo('completo_antigo');
  if (referencia.catalogo !== impressao) return completo('catalogo_alterado');
  return { tipo: 'parcial', motivo: 'catalogo_igual' };
}

export function metadadosBackup({ tipo, sha256, snapshotEm, impressao, completo, completoSha256 }) {
  if (!HASH.test(impressao ?? '') && impressao !== 'indisponivel') throw new Error('Impressao do catalogo invalida.');
  const itens = [`sha256=${sha256}`, `capturadoem=${snapshotEm}`, `tipo=${tipo}`, `catalogo=${impressao}`];
  if (tipo === 'parcial') {
    if (!HASH.test(impressao) || !CHAVE_SEMANAL.test(completo ?? '') || !HASH.test(completoSha256 ?? '')) {
      throw new Error('Backup parcial sem dependencia valida.');
    }
    itens.push(`completo=${completo}`, `completosha256=${completoSha256}`);
  } else if (tipo !== 'completo') {
    throw new Error('Tipo de backup invalido.');
  }
  return itens.join(',');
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

export function criarLeitorB2({ env = process.env, aws = awsCli } = {}) {
  const alvo = ['--bucket', env.B2_BACKUP_BUCKET, '--endpoint-url', env.B2_BACKUP_ENDPOINT, '--output', 'json'];
  return {
    // Mais novo primeiro: o instante no nome ordena.
    async listar(prefixo, formato) {
      const { Contents = [] } = JSON.parse((await aws(['s3api', 'list-objects-v2', '--prefix', prefixo, ...alvo])) || '{}');
      const instante = (chave) => chave.slice(chave.lastIndexOf('/') + 1);
      return Contents.map(({ Key }) => Key).filter((chave) => formato.test(chave))
        .sort((a, b) => instante(b).localeCompare(instante(a)));
    },
    async metadados(chave) {
      const { Metadata = {}, ServerSideEncryption } = JSON.parse(await aws(['s3api', 'head-object', '--key', chave, ...alvo]));
      return ServerSideEncryption === 'AES256' ? Metadata : {};
    },
    async checksum(chave) {
      return (await aws(['s3', 'cp', `s3://${env.B2_BACKUP_BUCKET}/${chave}.sha256`, '-',
        '--endpoint-url', env.B2_BACKUP_ENDPOINT])).trim();
    },
  };
}

function completoValido(meta) {
  return meta.tipo === 'completo' && HASH.test(meta.catalogo ?? '') && HASH.test(meta.sha256 ?? '')
    && !Number.isNaN(Date.parse(meta.capturadoem));
}

export async function localizarCompleto(leitor) {
  for (const chave of await leitor.listar('weekly/', CHAVE_SEMANAL)) {
    const meta = await leitor.metadados(chave);
    if (completoValido(meta) && (await leitor.checksum(chave)) === meta.sha256) {
      return { chave, sha256: meta.sha256, catalogo: meta.catalogo, capturadoem: meta.capturadoem };
    }
  }
  return null;
}

async function listarParciais(leitor) {
  const semanais = new Set(await leitor.listar('weekly/', CHAVE_SEMANAL));
  const parciais = [];
  for (const chave of await leitor.listar('daily/', CHAVE_DIARIA)) {
    const meta = await leitor.metadados(chave);
    if (meta.tipo !== 'parcial') continue;
    const base = semanais.has(meta.completo) ? await leitor.metadados(meta.completo) : {};
    parciais.push({
      chave,
      sha256: meta.sha256,
      catalogo: meta.catalogo,
      completo: meta.completo,
      completoSha256: meta.completosha256,
      integro: completoValido(base) && base.sha256 === meta.completosha256 && base.catalogo === meta.catalogo,
    });
  }
  return parciais;
}

export async function conferirParciais(leitor) {
  const parciais = await listarParciais(leitor);
  return { parciais: parciais.length, semCompleto: parciais.filter(({ integro }) => !integro).length };
}

export async function localizarParcial(leitor) {
  const [recente] = await listarParciais(leitor);
  if (!recente) return null;
  if (!recente.integro) throw new Error('O parcial mais recente esta sem o completo correspondente.');
  return recente;
}

async function executarCli([comando, ...argumentos], env = process.env) {
  if (comando === 'planejar') {
    const [impressao, snapshotEm] = argumentos;
    const pedido = { modo: env.OCTACLIN_BACKUP_MODO, restoreManual: env.RESTORE_MANUAL === 'true', impressao, snapshotEm };
    let referencia = null;
    if (pedido.modo === 'economico') {
      try {
        referencia = await localizarCompleto(criarLeitorB2({ env }));
      } catch {
        console.error('::warning::Nao foi possivel localizar o ultimo completo; esta rodada sera completa.');
      }
    }
    const plano = decidirTipoBackup({ ...pedido, referencia });
    const base = plano.tipo === 'parcial' ? referencia : null;
    return {
      ...plano,
      completo: base?.chave ?? '',
      completo_sha256: base?.sha256 ?? '',
    };
  }
  if (comando === 'metadados') {
    const [tipo, sha256, snapshotEm, impressao, completo, completoSha256] = argumentos;
    return metadadosBackup({ tipo, sha256, snapshotEm, impressao, completo, completoSha256 });
  }
  if (comando === 'localizar-parcial') return localizarParcial(criarLeitorB2({ env }));
  if (comando === 'conferir-parciais') return conferirParciais(criarLeitorB2({ env }));
  throw new Error('Comando esperado: planejar, metadados, localizar-parcial ou conferir-parciais.');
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
