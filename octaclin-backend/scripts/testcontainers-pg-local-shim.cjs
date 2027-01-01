/**
 * Substituto LOCAL do `testcontainers` para rodar as suítes `*.integracao.spec.ts`
 * sem Docker, contra um PostgreSQL descartável já em execução em 127.0.0.1
 * (superusuário `postgres`, autenticação trust). Não é usado pelo CI, que roda o
 * Testcontainers real.
 *
 * A cada start() ele APAGA todos os bancos e roles não sistêmicos do cluster. Por isso só
 * aceita um cluster marcado como descartável, e só marca um cluster vazio (issue #512).
 * Endereço e porta não provam nada: sem porta explícita ou sem a marca, falha antes de
 * qualquer DDL.
 *
 * Uso, com um cluster criado só para isso:
 *   PG_LOCAL_PORTA=55432 node scripts/testcontainers-pg-local-shim.cjs --marcar   # uma vez, com o cluster vazio
 *   PG_LOCAL_PORTA=55432 RLS_TESTCONTAINERS=true npx jest --runInBand \
 *     --moduleNameMapper='{"^testcontainers$":"<abs>/scripts/testcontainers-pg-local-shim.cjs"}' <spec>
 *
 * Limites diante do Testcontainers oficial: um cluster só, uma suíte por vez, a versão do
 * PostgreSQL é a que estiver instalada, e `withCommand`/`exec` não fazem nada.
 */
const { Client, escapeIdentifier, escapeLiteral } = require('pg');

const MARCA = 'octaclin:cluster-descartavel';
const SQL_BANCOS = "select datname from pg_database where datname not in ('postgres','template0','template1') order by datname";
const SQL_ROLES = "select rolname from pg_roles where rolname !~ '^pg_' and rolname <> 'postgres' order by rolname";
const SQL_MARCA = "select shobj_description(oid, 'pg_database') as marca from pg_database where datname = 'postgres'";
const SQL_RELACOES = "select count(*)::int as total from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname not in ('pg_catalog','information_schema') and n.nspname !~ '^pg_toast'";

function portaLocal(valor = process.env.PG_LOCAL_PORTA) {
  if (!/^[1-9]\d{0,4}$/.test(valor ?? '') || Number(valor) > 65535) {
    throw new Error('Informe em PG_LOCAL_PORTA a porta do PostgreSQL descartável. Não há porta padrão.');
  }
  return Number(valor);
}

async function comCluster(porta, acao) {
  const cliente = new Client({ host: '127.0.0.1', port: porta, user: 'postgres', database: 'postgres' });
  try {
    await cliente.connect();
    return await acao(cliente);
  } finally {
    await cliente.end().catch(() => undefined);
  }
}

/** Marca um cluster vazio. Com banco, role ou tabela de alguém, recusa sem escrever nada. */
function marcarCluster(porta = portaLocal()) {
  return comCluster(porta, async (c) => {
    const bancos = (await c.query(SQL_BANCOS)).rows.length;
    const roles = (await c.query(SQL_ROLES)).rows.length;
    const relacoes = (await c.query(SQL_RELACOES)).rows[0].total;
    if (bancos || roles || relacoes) {
      throw new Error(`O cluster não está vazio (${bancos} bancos, ${roles} roles, ${relacoes} relações). Crie um cluster novo só para os testes.`);
    }
    await c.query(`comment on database postgres is ${escapeLiteral(MARCA)}`);
  });
}

class GenericContainer {
  constructor() { this.env = {}; }
  withTmpFs() { return this; } withEnvironment(e) { this.env = { ...this.env, ...e }; return this; }
  withExposedPorts() { return this; } withWaitStrategy() { return this; } withCommand() { return this; }
  withLogConsumer() { return this; } withStartupTimeout() { return this; } withHealthCheck() { return this; } withReuse() { return this; }
  async start() {
    const porta = portaLocal();
    await comCluster(porta, async (c) => {
      if ((await c.query(SQL_MARCA)).rows[0]?.marca !== MARCA) {
        throw new Error('Este cluster não está marcado como descartável. Nada foi apagado. Veja o uso de --marcar no início deste arquivo.');
      }
      for (const { datname } of (await c.query(SQL_BANCOS)).rows) await c.query(`drop database ${escapeIdentifier(datname)} with (force)`);
      for (const { rolname } of (await c.query(SQL_ROLES)).rows) await c.query(`drop role ${escapeIdentifier(rolname)}`);
      const usuario = this.env.POSTGRES_USER || 'postgres';
      const banco = this.env.POSTGRES_DB || usuario;
      if (usuario !== 'postgres') {
        await c.query(`create role ${escapeIdentifier(usuario)} login superuser password ${escapeLiteral(String(this.env.POSTGRES_PASSWORD || ''))}`);
        await c.query(`create database ${escapeIdentifier(banco)} owner ${escapeIdentifier(usuario)}`);
      }
    });
    return { getHost: () => '127.0.0.1', getMappedPort: () => porta, getFirstMappedPort: () => porta, stop: async () => {}, exec: async () => ({ exitCode: 0, output: '' }) };
  }
}
const Wait = { forLogMessage: () => ({}), forListeningPorts: () => ({}), forHealthCheck: () => ({}) };
module.exports = { GenericContainer, Wait, marcarCluster, MARCA };

if (require.main === module) {
  if (process.argv[2] !== '--marcar') { console.error('Uso: PG_LOCAL_PORTA=<porta> node testcontainers-pg-local-shim.cjs --marcar'); process.exit(2); }
  marcarCluster().then(
    () => console.log('Cluster marcado como descartável.'),
    (erro) => { console.error(erro.message); process.exit(1); }
  );
}
