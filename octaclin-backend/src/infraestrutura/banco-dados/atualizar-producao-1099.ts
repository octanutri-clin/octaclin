import 'reflect-metadata';
import { execFileSync } from 'node:child_process';
import { DataSource, MigrationExecutor, type DataSourceOptions, type Logger, type QueryRunner } from 'typeorm';
import { criarOpcoesTypeOrm } from './opcoes-typeorm';

/**
 * Uso unico: leva o banco de producao da 1092 a 1099 (`RUNBOOK_PRODUCAO.md`, "Producao parada antes da 1093").
 * Confere e altera na mesma conexao, para o alvo conferido ser o alvo alterado. Nunca mostra a URL nem o texto de erro do
 * banco, que pode trazer endereco ou dado. Apagar este arquivo depois que producao estiver na 1099.
 */
export type Modo = 'conferir' | 'aplicar' | 'rotulo';
const MODOS: readonly string[] = ['conferir', 'aplicar', 'rotulo'];
const PENDENTES = ['1093', '1094', '1096', '1097', '1098', '1099'];
const ANTIGO = 'cfm_guarda_prontuario';
const NOVO = 'cfn_594_2017_lei_13787_2018';

class Parada extends Error {}

/** O logger do TypeORM escreve o erro da migration mesmo com `logging: false`. */
const nada = (): void => undefined;
const SILENCIOSO: Logger = { logQuery: nada, logQueryError: nada, logQuerySlow: nada, logSchemaBuild: nada, logMigration: nada, log: nada };

const git = (args: string[]): string => execFileSync('git', args, { encoding: 'utf8' }).trim();

export function conferirAlvo(commit: string, endpoint: string, url: string | undefined, rodarGit = git): void {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Parada('Informe o commit aprovado completo, com 40 caracteres.');
  if (rodarGit(['rev-parse', 'HEAD']) !== commit) throw new Parada('A pasta nao esta no commit aprovado.');
  if (rodarGit(['status', '--porcelain'])) throw new Parada('A pasta tem arquivos alterados. Use uma copia limpa.');
  let host: string;
  try { host = new URL(url ?? '').hostname; } catch { throw new Parada('DATABASE_URL ausente ou invalida.'); }
  const primeiro = host.split('.')[0];
  if (primeiro.endsWith('-pooler')) throw new Parada('Use a URL direta, sem -pooler.');
  if (endpoint !== primeiro && endpoint !== host) throw new Parada('A URL aponta para outro endpoint. Nada foi feito.');
}

const numero = (nome: string): string => nome.slice(-4);

async function contarAntigos(q: QueryRunner): Promise<number> {
  const [linha] = await q.query('select count(*)::int as total from pacientes where legal_basis = $1', [ANTIGO]);
  return linha.total;
}

async function conferirBanco(q: QueryRunner, executor: MigrationExecutor): Promise<string[]> {
  const [sessao] = await q.query(`select rolbypassrls or rolsuper as alcanca, to_regclass('public.migrations') is not null as octaclin
    from pg_roles where rolname = current_user`);
  if (!sessao.octaclin) throw new Parada('Este banco nao tem a tabela de migrations do OctaClin.');
  if (!sessao.alcanca) throw new Parada('A role nao tem BYPASSRLS. Use a role owner.');
  return (await executor.getPendingMigrations()).map((m) => numero(m.name));
}

async function exigirSemEscritores(q: QueryRunner): Promise<void> {
  const [linha] = await q.query(`select count(*)::int as total from pg_stat_activity a join pg_roles r on r.rolname = a.usename
    where a.datname = current_database() and a.pid <> pg_backend_pid() and not r.rolsuper
      and has_table_privilege(a.usename, 'public.pacientes', 'UPDATE')`);
  if (linha.total) {
    throw new Parada(`Ainda ha ${linha.total} sessao conectada que pode gravar. Confira se o backend esta suspenso, feche o SQL Editor, espere 10 minutos e repita.`);
  }
}

/** As tabelas novas herdam as permissoes padrao da owner; se elas mudaram, o backend novo so falharia no uso. */
async function exigirPermissoes(q: QueryRunner): Promise<void> {
  const [linha] = await q.query(`select count(*)::int as roles, count(*) filter (where not (
        has_table_privilege(oid, 'public.agenda_remocoes_google', 'SELECT') and has_table_privilege(oid, 'public.agenda_remocoes_google', 'INSERT')
        and has_table_privilege(oid, 'public.agenda_remocoes_google', 'UPDATE') and has_table_privilege(oid, 'public.agenda_remocoes_google', 'DELETE')
        and has_table_privilege(oid, 'public.registros_financeiros', 'SELECT') and has_table_privilege(oid, 'public.registros_financeiros', 'INSERT')
        and has_sequence_privilege(oid, 'public.google_observacoes_seq', 'USAGE')))::int as sem
    from pg_roles where rolcanlogin and not rolsuper and not rolbypassrls and has_table_privilege(oid, 'public.pacientes', 'UPDATE')`);
  if (!linha.roles || linha.sem) throw new Parada('As migrations entraram, mas a role da aplicacao esta sem permissao nas tabelas novas. Nao publique o backend.');
}

async function aplicar(q: QueryRunner, executor: MigrationExecutor, escrever: (linha: string) => void): Promise<void> {
  executor.transaction = 'all';
  try {
    await executor.executePendingMigrations();
  } catch (erro) {
    const codigo = (erro as { code?: string }).code ?? 'sem codigo';
    const pendentes = (await executor.getPendingMigrations()).map((m) => numero(m.name));
    escrever(pendentes.join() === PENDENTES.join() ? 'Nenhuma das seis ficou aplicada.' : `Pendentes agora: ${pendentes.join(', ')}.`);
    throw new Parada(`A atualizacao falhou (${codigo}).${codigo === '55P03' ? ' Outra sessao estava usando as tabelas; feche-a e repita.' : ''}`);
  }
  if ((await executor.getPendingMigrations()).length) throw new Parada('Sobraram migrations pendentes. Nao publique o backend.');
  await exigirPermissoes(q);
}

async function corrigirRotulo(q: QueryRunner): Promise<void> {
  await q.startTransaction();
  try {
    await q.query('set local row_security = off');
    // Ninguem grava ficha entre a troca e a contagem.
    await q.query('lock table pacientes in share row exclusive mode');
    await q.query('update pacientes set legal_basis = $2 where legal_basis = $1', [ANTIGO, NOVO]);
    if (await contarAntigos(q)) throw new Parada('Ainda ha rotulo antigo. A correcao foi desfeita.');
    await q.commitTransaction();
  } catch (erro) {
    await q.rollbackTransaction();
    throw erro;
  }
}

export async function atualizar(modo: Modo, opcoes: DataSourceOptions, escrever: (linha: string) => void, espera = '10s'): Promise<void> {
  const fonte = new DataSource({ ...opcoes, logger: SILENCIOSO });
  await fonte.initialize();
  const q = fonte.createQueryRunner();
  try {
    await q.query(`select set_config('lock_timeout', $1, false), set_config('statement_timeout', '5min', false),
      set_config('default_transaction_read_only', 'on', false)`, [espera]);
    const executor = new MigrationExecutor(fonte, q);
    const pendentes = await conferirBanco(q, executor);
    escrever(`Migrations registradas nesta versao: ${fonte.migrations.length}.`);
    escrever(`Migrations pendentes: ${pendentes.join(', ') || 'nenhuma'}.`);
    const esperadas = modo === 'rotulo' ? [] : PENDENTES;
    if (pendentes.join() !== esperadas.join()) {
      throw new Parada(`As pendentes deviam ser: ${esperadas.join(', ') || 'nenhuma'}. Nada foi alterado.`);
    }
    if (modo !== 'rotulo') await exigirSemEscritores(q);
    if (modo === 'conferir') return escrever('Conferencia aprovada. Nada foi alterado.');

    await q.query("select set_config('default_transaction_read_only', 'off', false)");
    if (modo === 'aplicar') await aplicar(q, executor, escrever);
    else await corrigirRotulo(q);
    const antigos = await contarAntigos(q);
    escrever(`Fichas com o rotulo antigo: ${antigos}.`);
    if (antigos) throw new Parada('Uma versao antiga ainda esta gravando. Encerre-a e rode o modo rotulo de novo.');
    escrever(modo === 'aplicar' ? 'As seis migrations foram aplicadas.' : 'Rotulo conferido.');
  } finally {
    await q.release();
    await fonte.destroy();
  }
}

async function principal(): Promise<void> {
  const [modo = '', commit = '', endpoint = ''] = process.argv.slice(2);
  if (!MODOS.includes(modo)) throw new Parada('Uso: conferir|aplicar|rotulo <commit> <endpoint>');
  conferirAlvo(commit, endpoint, process.env.DATABASE_URL);
  await atualizar(modo as Modo, criarOpcoesTypeOrm() as DataSourceOptions, (linha) => console.log(linha));
}

if (require.main === module) {
  principal().catch((erro: unknown) => {
    const texto = erro instanceof Parada ? erro.message : `Falha inesperada (${(erro as { code?: string }).code ?? 'sem codigo'}).`;
    console.error(`PAROU: ${texto}`);
    process.exitCode = 1;
  });
}
