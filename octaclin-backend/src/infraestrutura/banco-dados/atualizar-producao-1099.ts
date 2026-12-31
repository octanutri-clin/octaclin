import 'reflect-metadata';
import { execFileSync } from 'node:child_process';
import { DataSource, MigrationExecutor, type DataSourceOptions, type Logger, type QueryRunner } from 'typeorm';
import { criarOpcoesTypeOrm } from './opcoes-typeorm';

/**
 * Uso unico: leva o banco de producao da 1092 a 1099 (`RUNBOOK_PRODUCAO.md`, "Producao parada antes da 1093").
 * Confere e altera na mesma conexao, para o alvo conferido ser o alvo alterado. Nunca mostra a URL nem o texto de erro do
 * banco, que pode trazer endereco ou dado. Apagar este arquivo depois que producao estiver na 1099.
 */
export type Modo = 'conferir' | 'aplicar' | 'rotulo' | 'estado';
const MODOS: readonly string[] = ['conferir', 'aplicar', 'rotulo', 'estado'];
const PENDENTES = '1093, 1094, 1096, 1097, 1098, 1099';
/** O que as seis criam com nome proprio. Um homonimo em outro esquema so apareceria depois do COMMIT. */
export const NOVAS = ['registros_financeiros', 'agenda_remocoes_google', 'google_observacoes_seq'];
const ANTIGO = 'cfm_guarda_prontuario';
const NOVO = 'cfn_594_2017_lei_13787_2018';

class Parada extends Error {}

/** O logger do TypeORM escreve o erro da migration mesmo com `logging: false`. */
const nada = (): void => undefined;
const SILENCIOSO: Logger = { logQuery: nada, logQueryError: nada, logQuerySlow: nada, logSchemaBuild: nada, logMigration: nada, log: nada };

const git = (args: string[]): string => execFileSync('git', args, { encoding: 'utf8' }).trim();

/** Anotados do backend em uso; a role da owner vem na URL e e conferida contra a dona das tabelas. */
export interface Alvo { commit: string; endpoint: string; banco: string; roleAplicacao: string }

export function conferirAlvo(alvo: Alvo, url: string | undefined, rodarGit = git): void {
  if (!/^[0-9a-f]{40}$/.test(alvo.commit)) throw new Parada('Informe o commit aprovado completo, com 40 caracteres.');
  if (!alvo.endpoint || !alvo.banco || !alvo.roleAplicacao) throw new Parada('Faltou o endpoint, o banco ou a role anotados do backend.');
  if (rodarGit(['rev-parse', 'HEAD']) !== alvo.commit) throw new Parada('A pasta nao esta no commit aprovado.');
  if (rodarGit(['status', '--porcelain'])) throw new Parada('A pasta tem arquivos alterados. Use uma copia limpa.');
  let host: string, banco: string, role: string;
  try {
    const destino = new URL(url ?? '');
    host = destino.hostname;
    [banco, role] = [destino.pathname.slice(1), destino.username].map(decodeURIComponent);
  } catch { throw new Parada('DATABASE_URL ausente ou invalida.'); }
  const primeiro = host.split('.')[0];
  if (primeiro.endsWith('-pooler')) throw new Parada('Use a URL direta, sem -pooler.');
  if (alvo.endpoint !== primeiro && alvo.endpoint !== host) throw new Parada('A URL aponta para outro endpoint. Nada foi feito.');
  if (alvo.banco !== banco) throw new Parada('A URL aponta para outro banco do mesmo endpoint. Nada foi feito.');
  if (alvo.roleAplicacao === role) throw new Parada('Esta e a URL da aplicacao. Use a da role owner.');
}

const numero = (nome: string): string => nome.slice(-4);
const lerPendentes = async (executor: MigrationExecutor): Promise<string> =>
  (await executor.getPendingMigrations()).map((m) => numero(m.name)).join(', ');

async function contarAntigos(q: QueryRunner): Promise<number> {
  const [linha] = await q.query('select count(*)::int as total from public.pacientes where legal_basis = $1', [ANTIGO]);
  return linha.total;
}

/** Pergunta ao banco conectado, e nao a URL: e nesta conexao que as migrations rodam. */
async function conferirBanco(q: QueryRunner, alvo: Pick<Alvo, 'banco' | 'roleAplicacao'>): Promise<void> {
  const [sessao] = await q.query(`select current_database() as banco, rolbypassrls or rolsuper as alcanca,
      current_setting('transaction_read_only') = 'on' as leitura, current_schemas(false) = array['public']::name[] as publico,
      to_regclass('public.migrations') is not null and to_regclass('public.pacientes') is not null as octaclin
    from pg_roles where rolname = current_user`);
  if (!sessao.leitura) throw new Parada('A conexao nao comecou em somente leitura.');
  if (sessao.banco !== alvo.banco) throw new Parada('A conexao abriu outro banco. Nada foi feito.');
  if (!sessao.octaclin) throw new Parada('Este banco nao tem as tabelas do OctaClin.');
  if (!sessao.publico) throw new Parada('A conexao nao ficou presa ao esquema public. Nada foi feito.');
  if (!sessao.alcanca) throw new Parada('A role nao tem BYPASSRLS. Use a role owner.');
  await recusarRepetidas(q);
  const [tabelas] = await q.query(`select bool_and(pg_has_role(current_user, relowner, 'USAGE')) as dona
    from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`);
  if (!tabelas.dona) throw new Parada('Esta role nao e a dona das tabelas. Use a role owner.');
  const [aplicacao] = await q.query(`select count(*)::int as ok from pg_roles where rolname = $1 and rolcanlogin
      and not rolsuper and not rolbypassrls and has_table_privilege(oid, 'public.pacientes', 'UPDATE')`, [alvo.roleAplicacao]);
  if (!aplicacao.ok) throw new Parada('A role da aplicacao anotada nao existe neste banco ou nao tem o acesso esperado.');
}

/**
 * Com uma tabela repetida em outro esquema, a aplicacao pode estar usando a outra, e a prova sobre public nao valeria para ela.
 * `novas` entram antes de escrever e antes do COMMIT, e nao em `estado`: na 1092, a versao antiga nao as usa, e a volta para ela segue livre.
 */
async function recusarRepetidas(q: QueryRunner, novas: string[] = []): Promise<void> {
  const [outro] = await q.query(`select count(distinct b.relname)::int as repetidas from pg_class b join pg_namespace n on n.oid = b.relnamespace
    where b.relkind in ('r', 'p', 'v', 'm', 'f', 'S') and n.nspname not in ('public', 'information_schema') and n.nspname !~ '^pg_'
      and (b.relname = any($1) or exists (select 1 from pg_class a
        where a.relname = b.relname and a.relnamespace = 'public'::regnamespace and a.relkind in ('r', 'p')))`, [novas]);
  if (outro.repetidas) throw new Parada(`Ha ${outro.repetidas} tabela do OctaClin repetida em outro esquema deste banco. Nada foi alterado.`);
}

/**
 * O gatilho guarda a funcao pelo id, e nao pelo nome: a 1093 troca as duas de public, e um gatilho preso a outra continuaria com a regra
 * antiga. Confere os tres que as usam (1046 e 1070) e que nenhum outro das tabelas de public chama funcao de fora, salvo a de extensao.
 */
async function exigirGatilhos(q: QueryRunner): Promise<void> {
  const [linha] = await q.query(`select
      (select count(*)::int from (values
          ('prioridades_acompanhamento_historico', 'trg_prioridades_acompanhamento_historico_append_only', 'rejeitar_mutacao_prioridades_acompanhamento_historico', 27),
          ('prioridades_acompanhamento_historico', 'trg_prioridades_acompanhamento_historico_sem_truncate', 'rejeitar_mutacao_prioridades_acompanhamento_historico', 34),
          ('paciente_badges', 'trg_conquista317_snapshot', 'proteger_snapshot_conquista317', 27)) e(tabela, gatilho, funcao, tipo)
        join pg_trigger t on t.tgname = e.gatilho and t.tgtype = e.tipo and t.tgenabled in ('O', 'A') and t.tgqual is null
        join pg_class c on c.oid = t.tgrelid and c.relname = e.tabela and c.relnamespace = 'public'::regnamespace
        join pg_proc p on p.oid = t.tgfoid and p.proname = e.funcao and p.pronamespace = 'public'::regnamespace) as certos,
      (select count(*)::int from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_proc p on p.oid = t.tgfoid
        where c.relnamespace = 'public'::regnamespace and not t.tgisinternal
          and p.pronamespace not in ('public'::regnamespace, 'pg_catalog'::regnamespace)
          and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')) as de_fora`);
  if (linha.certos !== 3 || linha.de_fora) {
    throw new Parada('Os gatilhos do historico nao usam as funcoes esperadas de public. Nada foi alterado.');
  }
}

/**
 * Com tudo suspenso, ninguem mais deveria estar neste banco: qualquer outro login para, sem perguntar o que ele pode fazer.
 * `noAr` e a role da aplicacao, que pode estar conectada na 1099. Ficam de fora as sessoes de superusuario, que no Neon sao do
 * proprio provedor. A trava que impede gravar em uma tabela para em qualquer caso, seja de quem for.
 */
async function exigirSozinho(q: QueryRunner, noAr?: string): Promise<void> {
  const [linha] = await q.query(`select
      (select count(*)::int from pg_stat_activity a join pg_roles r on r.oid = a.usesysid
        where a.datname = current_database() and a.pid <> pg_backend_pid() and not r.rolsuper and r.rolname is distinct from $1) as sessoes,
      (select count(*)::int from pg_locks l join pg_class c on c.oid = l.relation
        where l.locktype = 'relation' and l.database = (select oid from pg_database where datname = current_database())
          and c.relnamespace = 'public'::regnamespace and l.pid is distinct from pg_backend_pid()
          and l.mode in ('ShareLock', 'ShareRowExclusiveLock', 'ExclusiveLock', 'AccessExclusiveLock')) as travas`, [noAr ?? null]);
  const repetir = 'Feche o SQL Editor e tudo o que foi aberto a mao neste banco, espere 10 minutos e repita.';
  if (linha.sessoes) {
    throw new Parada(noAr
      ? `Ainda ha ${linha.sessoes} sessao conectada que nao e a da aplicacao. Pode ser um bloco anterior. ${repetir}`
      : `Ainda ha ${linha.sessoes} sessao conectada. Confira se o backend esta suspenso. ${repetir}`);
  }
  if (linha.travas) throw new Parada(`Ha tabela com trava que impede gravar. ${repetir}`);
}

/** O executor so ve o que falta. Migration de outra versao tambem mudou o esquema, e nao aparece nas pendentes. */
async function recusarDesconhecidas(fonte: DataSource, executor: MigrationExecutor): Promise<void> {
  const conhecidas = new Set(fonte.migrations.map((m) => m.name ?? m.constructor.name));
  const outras = (await executor.getExecutedMigrations()).filter((m) => !conhecidas.has(m.name));
  if (outras.length) {
    throw new Parada(`O banco tem migration que esta versao nao conhece: ${outras.map((m) => numero(m.name)).join(', ')}. Confira o commit em vigor. Nada foi alterado.`);
  }
}

/** As tabelas novas herdam as permissoes padrao da owner; se elas mudaram, o backend novo so falharia no uso. */
async function exigirEstadoFinal(q: QueryRunner, roleAplicacao: string): Promise<void> {
  await recusarRepetidas(q, NOVAS);
  await exigirGatilhos(q);
  const [linha] = await q.query(`select
      has_table_privilege($1, 'public.agenda_remocoes_google', 'SELECT') and has_table_privilege($1, 'public.agenda_remocoes_google', 'INSERT')
      and has_table_privilege($1, 'public.agenda_remocoes_google', 'UPDATE') and has_table_privilege($1, 'public.agenda_remocoes_google', 'DELETE')
      and has_table_privilege($1, 'public.registros_financeiros', 'SELECT') and has_table_privilege($1, 'public.registros_financeiros', 'INSERT')
      and has_sequence_privilege($1, 'public.google_observacoes_seq', 'USAGE') as pode`, [roleAplicacao]);
  if (!linha.pode) throw new Parada('A role da aplicacao fica sem permissao nas tabelas novas. Corrija a permissao padrao e repita.');
  if (await contarAntigos(q)) throw new Parada('Ha ficha com o rotulo antigo. Encerre a versao antiga e rode o modo rotulo.');
}

async function aplicar(q: QueryRunner, executor: MigrationExecutor, alvo: Pick<Alvo, 'roleAplicacao'>, escrever: (linha: string) => void): Promise<void> {
  executor.transaction = 'all';
  // A transacao e nossa, e nao do executor: as conferencias finais entram nela e desfazem tudo se reprovarem.
  await q.startTransaction();
  try {
    await executor.executePendingMigrations();
    if (await lerPendentes(executor)) throw new Parada('Sobraram migrations pendentes.');
    await exigirEstadoFinal(q, alvo.roleAplicacao);
    await q.commitTransaction();
  } catch (erro) {
    if (q.isTransactionActive) await q.rollbackTransaction().catch(nada);
    const agora = await lerPendentes(executor).catch(() => undefined);
    const codigo = (erro as { code?: string }).code ?? 'sem codigo';
    const motivo = erro instanceof Parada ? erro.message
      : `A atualizacao falhou (${codigo}).${codigo === '55P03' ? ' Outra sessao estava usando as tabelas; feche-a e repita.' : ''}`;
    if (agora === undefined) throw new Parada(`${motivo} Nao se sabe se as seis entraram. Mantenha suspenso e rode o modo conferir.`);
    if (agora === PENDENTES) escrever('Nenhuma das seis ficou aplicada.');
    else escrever(agora ? `Pendentes agora: ${agora}.` : 'As seis ficaram aplicadas.');
    throw new Parada(agora ? motivo : `${motivo} Repita o bloco para conferir.`);
  }
}

async function corrigirRotulo(q: QueryRunner): Promise<void> {
  await q.startTransaction();
  try {
    await q.query('set local row_security = off');
    // Ninguem grava ficha entre a troca e a contagem.
    await q.query('lock table public.pacientes in share row exclusive mode');
    await q.query('update public.pacientes set legal_basis = $2 where legal_basis = $1', [ANTIGO, NOVO]);
    if (await contarAntigos(q)) throw new Parada('Ainda ha rotulo antigo. A correcao foi desfeita.');
    await q.commitTransaction();
  } catch (erro) {
    if (q.isTransactionActive) await q.rollbackTransaction().catch(nada);
    throw erro;
  }
}

/** A configuracao da aplicacao pode migrar, sincronizar ou instalar extensao so por conectar. Aqui, conectar nao escreve. */
function opcoesAdministrativas(opcoes: DataSourceOptions, espera: string): DataSourceOptions {
  return {
    ...opcoes,
    logger: SILENCIOSO,
    migrationsRun: false,
    synchronize: false,
    dropSchema: false,
    installExtensions: false,
    schema: 'public',
    extra: {
      ...(opcoes as { extra?: object }).extra,
      // O esquema preso aqui vale mais que o configurado na role ou no banco: conferir, contar e criar acontecem no mesmo lugar.
      options: `-c search_path=public -c default_transaction_read_only=on -c lock_timeout=${espera} -c statement_timeout=5min `
        // Se o computador cair no meio, o banco encerra a sessao, e a trava dela, sem depender de ninguem.
        + '-c idle_in_transaction_session_timeout=1min -c idle_session_timeout=1min'
    }
  } as DataSourceOptions;
}

export async function atualizar(
  modo: Modo, alvo: Pick<Alvo, 'banco' | 'roleAplicacao'>, opcoes: DataSourceOptions, escrever: (linha: string) => void, espera = '10s'
): Promise<void> {
  const fonte = new DataSource(opcoesAdministrativas(opcoes, espera));
  await fonte.initialize();
  const q = fonte.createQueryRunner();
  try {
    await conferirBanco(q, alvo);
    const executor = new MigrationExecutor(fonte, q);
    // Antes de ler a lista: sem outra sessao, ela nao muda mais.
    if (modo === 'estado') await exigirSozinho(q);
    await recusarDesconhecidas(fonte, executor);
    const pendentes = await lerPendentes(executor);
    escrever(`Migrations registradas nesta versao: ${fonte.migrations.length}.`);
    escrever(`Migrations pendentes: ${pendentes || 'nenhuma'}.`);
    const liberarEscrita = () => q.query("select set_config('default_transaction_read_only', 'off', false)");

    if (modo === 'estado') {
      if (pendentes === PENDENTES) return escrever('Estado do banco: 1092. Nenhuma das seis entrou.');
      if (pendentes) throw new Parada(`As pendentes deviam ser: ${PENDENTES}, ou nenhuma. Nao retome nada.`);
      return escrever(`Estado do banco: 1099. As seis entraram. Fichas com o rotulo antigo: ${await contarAntigos(q)}.`);
    }
    if (!pendentes) await exigirSozinho(q, alvo.roleAplicacao);
    if (modo === 'rotulo') {
      if (pendentes) throw new Parada('Ainda ha migrations pendentes. Nada foi alterado.');
      await liberarEscrita();
      await corrigirRotulo(q);
      return escrever('Fichas com o rotulo antigo: 0. Rotulo conferido.');
    }
    if (!pendentes) {
      await exigirEstadoFinal(q, alvo.roleAplicacao);
      return escrever('As seis ja estavam aplicadas. Permissoes e rotulo conferidos. Nada foi alterado.');
    }
    if (pendentes !== PENDENTES) throw new Parada(`As pendentes deviam ser: ${PENDENTES}. Nada foi alterado.`);
    await exigirSozinho(q);
    await recusarRepetidas(q, NOVAS);
    await exigirGatilhos(q);
    if (modo === 'conferir') return escrever('Conferencia aprovada: pode aplicar. Nada foi alterado.');
    await liberarEscrita();
    await aplicar(q, executor, alvo, escrever);
    escrever('As seis migrations foram aplicadas. Permissoes e rotulo conferidos.');
  } finally {
    // Fechar uma conexao que ja caiu nao pode esconder o motivo.
    await q.release().catch(nada);
    await fonte.destroy().catch(nada);
  }
}

async function principal(): Promise<void> {
  const [modo = '', commit = '', endpoint = '', banco = '', roleAplicacao = ''] = process.argv.slice(2);
  if (!MODOS.includes(modo)) throw new Parada('Uso: conferir|aplicar|rotulo|estado <commit> <endpoint> <banco> <role da aplicacao>');
  const alvo = { commit, endpoint, banco, roleAplicacao };
  conferirAlvo(alvo, process.env.DATABASE_URL);
  await atualizar(modo as Modo, alvo, criarOpcoesTypeOrm() as DataSourceOptions, (linha) => console.log(linha));
}

if (require.main === module) {
  principal().catch((erro: unknown) => {
    const texto = erro instanceof Parada ? erro.message : `Falha inesperada (${(erro as { code?: string }).code ?? 'sem codigo'}).`;
    console.error(`PAROU: ${texto}`);
    process.exitCode = 1;
  });
}
