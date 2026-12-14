import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { AvisoLogicoMensagensNotificacao1720000001089 } from './1720000001089-AvisoLogicoMensagensNotificacao';

// Somente PostgreSQL 15 descartável, credenciais e dados sintéticos; nenhuma URL externa.
const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;
suite('1089 identidade indexada do aviso de consulta em PostgreSQL/RLS descartável', () => {
  let container: StartedTestContainer, owner: Client, runtime: Client;
  let conn: { host: string; port: number; database: string };
  const tenantA = randomUUID(), tenantB = randomUUID(), consulta = randomUUID(), canal = randomUUID();
  const legado = randomUUID();
  const chave = 'chave-cega-sintetica-a';

  async function aplicar(sentido: 'up' | 'down') {
    const ds = new DataSource({ type: 'postgres', ...conn, username: 'owner', password: 'owner-synthetic', entities: [], synchronize: false, logging: false });
    await ds.initialize(); const q = ds.createQueryRunner();
    try {
      await q.startTransaction();
      try { await new AvisoLogicoMensagensNotificacao1720000001089()[sentido](q); await q.commitTransaction(); }
      catch (e) { await q.rollbackTransaction(); throw e; }
    } finally { await q.release(); await ds.destroy(); }
  }
  async function runtimeDoTenant(tenantId: string): Promise<Client> {
    const cliente = new Client({ ...conn, user: 'app_runtime', password: 'runtime-synthetic' }); await cliente.connect();
    await cliente.query("select set_config('app.tenant_id',$1,false)", [tenantId]);
    return cliente;
  }
  // Mesmo formato da busca do ORM (`ultimaSaidaAvisoConsulta` com tentativas): lote limitado das saídas da consulta
  // no canal; a ordem pela data efetiva (tentativa ou envio, R4-691-50) é aplicada pelo código sobre o lote.
  const ULTIMA_SAIDA = `select id, chave_aviso_logico, status from mensagens_notificacao
    where (tenant_id = $1 and aviso_consulta_id = $2 and canal_id = $3 and id <> $4 and status = 'enviado')
       or (tenant_id = $1 and aviso_consulta_id = $2 and canal_id = $3 and id <> $4 and tentativa_externa_em is not null)
    order by criado_em desc, id desc limit 200`;

  beforeAll(async () => {
    container = await new GenericContainer('postgres:15-alpine')
      .withTmpFs({ '/var/lib/postgresql/data': 'rw,noexec,nosuid,size=256m' })
      .withEnvironment({ POSTGRES_USER: 'owner', POSTGRES_PASSWORD: 'owner-synthetic', POSTGRES_DB: 'avisos_test' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/i, 2)).start();
    conn = { host: container.getHost(), port: container.getMappedPort(5432), database: 'avisos_test' };
    owner = new Client({ ...conn, user: 'owner', password: 'owner-synthetic' }); await owner.connect();
    await owner.query(`create role app_runtime login password 'runtime-synthetic' nosuperuser nobypassrls;
      create table mensagens_notificacao(
        id uuid primary key, tenant_id uuid not null, canal_id uuid, status varchar(40) not null default 'pendente',
        payload jsonb not null default '{}', tentativa_externa_em timestamptz, enviado_em timestamptz,
        criado_em timestamptz not null default now());
      alter table mensagens_notificacao enable row level security;
      alter table mensagens_notificacao force row level security;
      create policy mensagens_tenant on mensagens_notificacao
        using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
        with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
      grant select, insert, update, delete on mensagens_notificacao to app_runtime;`);
    await owner.query(`insert into mensagens_notificacao(id,tenant_id,canal_id,status,payload) values($1,$2,$3,'enviado',$4)`,
      [legado, tenantA, canal, { consultaId: consulta }]);
    await aplicar('up');
    runtime = await runtimeDoTenant(tenantA);
  }, 90000);
  afterAll(async () => { await runtime?.end(); await owner?.end(); await container?.stop(); }, 30000);

  it('linha existente fica sem identidade de aviso e sem reenvio explícito (aditiva)', async () => {
    expect((await runtime.query('select aviso_consulta_id, chave_aviso_logico, reenvio_explicito from mensagens_notificacao where id=$1', [legado])).rows)
      .toEqual([{ aviso_consulta_id: null, chave_aviso_logico: null, reenvio_explicito: false }]);
  });

  it('runtime grava e lê a identidade só no próprio tenant (FORCE RLS)', async () => {
    const propria = randomUUID(), alheia = randomUUID();
    await runtime.query(`insert into mensagens_notificacao(id,tenant_id,canal_id,status,aviso_consulta_id,chave_aviso_logico,reenvio_explicito)
      values($1,$2,$3,'enviado',$4,$5,true)`, [propria, tenantA, canal, consulta, chave]);
    await owner.query(`insert into mensagens_notificacao(id,tenant_id,canal_id,status,aviso_consulta_id,chave_aviso_logico)
      values($1,$2,$3,'enviado',$4,$5)`, [alheia, tenantB, canal, consulta, chave]);
    const vistas = (await runtime.query('select id from mensagens_notificacao where aviso_consulta_id=$1', [consulta])).rows.map((linha) => linha.id);
    expect(vistas).toEqual([propria]);
    await expect(runtime.query(`insert into mensagens_notificacao(id,tenant_id,aviso_consulta_id) values($1,$2,$3)`, [randomUUID(), tenantB, consulta]))
      .rejects.toMatchObject({ code: '42501' });
    // Mesmo com tenant forjado no filtro, a busca da última saída não atravessa tenants.
    expect((await runtime.query(ULTIMA_SAIDA, [tenantB, consulta, canal, randomUUID()])).rows).toHaveLength(0);
  });

  it('R4-691-48: a última saída usa o índice parcial, sem seq scan, como runtime e com volume', async () => {
    await owner.query(`insert into mensagens_notificacao(id,tenant_id,canal_id,status,payload,aviso_consulta_id,chave_aviso_logico,criado_em)
      select gen_random_uuid(), case when n % 2 = 0 then $1::uuid else $2::uuid end, $3::uuid,
             case when n % 3 = 0 then 'enviado' else 'falhou' end, jsonb_build_object('consultaId', gen_random_uuid()),
             gen_random_uuid(), 'chave-sintetica-' || n, now() - (n || ' seconds')::interval
      from generate_series(1, 60000) n`, [tenantA, tenantB, randomUUID()]);
    await owner.query('analyze mensagens_notificacao');
    const plano = (await runtime.query(`explain (format json) ${ULTIMA_SAIDA}`, [tenantA, consulta, canal, randomUUID()])).rows[0]['QUERY PLAN'];
    const texto = JSON.stringify(plano);
    expect(texto).toContain('ix_mensagens_notificacao_aviso_consulta');
    expect(texto).not.toContain('Seq Scan');
    // R4-691-54 (rodada 27): a página seguinte de explícitas pendentes, por cursor de id (mesmo formato do ORM),
    // também vai pelo índice parcial.
    const planoExplicitas = (await runtime.query(`explain (format json) select id, payload from mensagens_notificacao
      where tenant_id = $1 and aviso_consulta_id = $2 and canal_id = $3 and id <> $4 and id > $6 and reenvio_explicito = true
        and chave_aviso_logico = $5 and status in ('pendente', 'processando')
      order by id asc limit 20`, [tenantA, consulta, canal, randomUUID(), 'chave-sintetica-1', randomUUID()])).rows[0]['QUERY PLAN'];
    expect(JSON.stringify(planoExplicitas)).toContain('ix_mensagens_notificacao_aviso_consulta');
    expect(JSON.stringify(planoExplicitas)).not.toContain('Seq Scan');
  });

  it('R4-691-39: lock transacional por consulta e canal serializa os envios; quem espera lê a entrega já confirmada', async () => {
    const outroRuntime = await runtimeDoTenant(tenantA);
    const t3 = randomUUID(), t4 = randomUUID();
    const lock = `aviso-consulta:${tenantA}:${consulta}:${canal}`;
    await runtime.query(`insert into mensagens_notificacao(id,tenant_id,canal_id,status,aviso_consulta_id,chave_aviso_logico)
      values($1,$2,$3,'pendente',$4,'chave-corrida'),($5,$2,$3,'pendente',$4,'chave-corrida')`, [t3, tenantA, canal, randomUUID(), t4]);
    const consultaCorrida = (await runtime.query('select aviso_consulta_id from mensagens_notificacao where id=$1', [t3])).rows[0].aviso_consulta_id;
    const lockCorrida = `aviso-consulta:${tenantA}:${consultaCorrida}:${canal}`;
    try {
      await runtime.query('begin');
      await runtime.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [lockCorrida]);
      // T3 (explícito) está "no provedor" com o lock. T4 (automático) tenta tomar o mesmo lock e espera.
      await outroRuntime.query('begin');
      let t4ComLock = false;
      const esperaT4 = outroRuntime.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [lockCorrida]).then(() => { t4ComLock = true; });
      await new Promise((resolver) => setTimeout(resolver, 300));
      expect(t4ComLock).toBe(false);
      await runtime.query(`update mensagens_notificacao set status='enviado', tentativa_externa_em=now(), enviado_em=now() where id=$1`, [t3]);
      await runtime.query('commit');
      await esperaT4;
      // READ COMMITTED: a leitura depois do lock enxerga a entrega confirmada de T3.
      const ultima = (await outroRuntime.query(ULTIMA_SAIDA, [tenantA, consultaCorrida, canal, t4])).rows;
      expect(ultima).toEqual([{ id: t3, chave_aviso_logico: 'chave-corrida', status: 'enviado' }]);
      await outroRuntime.query('commit');
      expect(lock).not.toContain('chave');
    } finally {
      await outroRuntime.query('rollback').catch(() => undefined);
      await outroRuntime.end();
    }
  });

  it('rollback falha fechado depois de uso; antes do uso remove só o aditivo e o up volta', async () => {
    await expect(aplicar('down')).rejects.toThrow('preservar identidade');
    expect((await owner.query('select count(*)::int n from mensagens_notificacao where aviso_consulta_id is not null')).rows[0].n).toBeGreaterThan(0);
    // Restaura somente fixture sintética do teste para exercitar rollback pré-uso.
    await owner.query('update mensagens_notificacao set aviso_consulta_id=null, chave_aviso_logico=null, reenvio_explicito=false');
    await aplicar('down');
    const colunas = (await owner.query(`select column_name from information_schema.columns
      where table_name='mensagens_notificacao' and column_name in ('aviso_consulta_id','chave_aviso_logico','reenvio_explicito')`)).rows;
    expect(colunas).toHaveLength(0);
    expect((await owner.query(`select count(*)::int n from pg_indexes where indexname='ix_mensagens_notificacao_aviso_consulta'`)).rows[0].n).toBe(0);
    await aplicar('up');
    expect((await runtime.query('select reenvio_explicito from mensagens_notificacao where id=$1', [legado])).rows[0].reenvio_explicito).toBe(false);
  });
});
