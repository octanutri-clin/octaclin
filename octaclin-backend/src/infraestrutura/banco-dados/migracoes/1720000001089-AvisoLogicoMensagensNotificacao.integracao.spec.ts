import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { AvisoLogicoMensagensNotificacao1720000001089 } from './1720000001089-AvisoLogicoMensagensNotificacao';
import { SQL_ULTIMA_SAIDA_DE_OUTRO_AVISO } from '../../../modulos/comunicacoes/aplicacao/saida-aviso-consulta';
import { SEM_EVIDENCIA_DE_PROVEDOR } from '../../../modulos/comunicacoes/aplicacao/evidencia-provedor';
import { MensagemNotificacaoOrm } from '../../../modulos/comunicacoes/infraestrutura/mensagem-notificacao.orm';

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

  describe('R4-703-04/06/09: âncora da ocorrência (SQL real do helper)', () => {
    const ancora = async (tenantId: string, consultaId: string, canalId: string, chaveAtual: string, cliente = runtime) =>
      (await cliente.query(SQL_ULTIMA_SAIDA_DE_OUTRO_AVISO, [tenantId, consultaId, canalId, chaveAtual])).rows[0]?.id as string | undefined;
    const inserir = (linhas: Array<{ id: string; status: string; chave: string | null; tentativa?: string | null; enviado?: string | null; criado: string; consulta?: string; canal?: string }>, consultaId: string) =>
      Promise.all(linhas.map((l) => runtime.query(`insert into mensagens_notificacao(id,tenant_id,canal_id,status,aviso_consulta_id,chave_aviso_logico,tentativa_externa_em,enviado_em,criado_em)
        values($1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9::timestamptz)`,
        [l.id, tenantA, l.canal ?? canal, l.status, l.consulta ?? consultaId, l.chave, l.tentativa ?? null, l.enviado ?? null, l.criado])));

    it('B continua âncora atrás de 450 saídas mais recentemente criadas do aviso atual', async () => {
      const consultaLonga = randomUUID(), b1 = randomUUID();
      await inserir([{ id: b1, status: 'enviado', chave: 'chave-b', enviado: '2026-07-20T23:00:00Z', criado: '2026-07-20T00:00:00Z' }], consultaLonga);
      await runtime.query(`insert into mensagens_notificacao(id,tenant_id,canal_id,status,aviso_consulta_id,chave_aviso_logico,enviado_em,criado_em)
        select gen_random_uuid(), $1, $2, 'enviado', $3, 'chave-a', timestamptz '2026-07-20 12:00:00+00' + (n || ' seconds')::interval,
               timestamptz '2026-07-20 01:00:00+00' + (n || ' seconds')::interval
        from generate_series(1, 450) n`, [tenantA, canal, consultaLonga]);
      await expect(ancora(tenantA, consultaLonga, canal, 'chave-a')).resolves.toBe(b1);
    });

    it('compara tentativa e entrega com precisão de microssegundos no mesmo milissegundo', async () => {
      const consultaMicro = randomUUID(), tentativa = randomUUID(), entrega = randomUUID();
      // A entrega foi criada depois, mas a tentativa saiu 998 µs mais tarde dentro do mesmo milissegundo.
      await inserir([
        { id: tentativa, status: 'falhou', chave: 'chave-b', tentativa: '2026-07-20T12:00:00.000999Z', criado: '2026-07-20T10:00:00Z' },
        { id: entrega, status: 'enviado', chave: 'chave-c', enviado: '2026-07-20T12:00:00.000001Z', criado: '2026-07-20T11:00:00Z' }
      ], consultaMicro);
      await expect(ancora(tenantA, consultaMicro, canal, 'chave-a')).resolves.toBe(tentativa);
    });

    it('empate exato na data efetiva: vence a criação mais recente e, depois, o maior id', async () => {
      const consultaEmpate = randomUUID();
      const [menor, maior] = [randomUUID(), randomUUID()].sort();
      const recente = randomUUID();
      await inserir([
        { id: menor, status: 'enviado', chave: 'chave-b', enviado: '2026-07-20T12:00:00.000500Z', criado: '2026-07-20T10:00:00Z' },
        { id: maior, status: 'enviado', chave: 'chave-c', enviado: '2026-07-20T12:00:00.000500Z', criado: '2026-07-20T10:00:00Z' }
      ], consultaEmpate);
      await expect(ancora(tenantA, consultaEmpate, canal, 'chave-a')).resolves.toBe(maior);
      await inserir([{ id: recente, status: 'falhou', chave: 'chave-d', tentativa: '2026-07-20T12:00:00.000500Z', criado: '2026-07-20T10:30:00Z' }], consultaEmpate);
      await expect(ancora(tenantA, consultaEmpate, canal, 'chave-a')).resolves.toBe(recente);
    });

    it('a tentativa vale pela tentativa, mesmo com entrega registrada depois', async () => {
      const consultaT = randomUUID(), b1 = randomUUID(), c1 = randomUUID();
      await inserir([
        { id: b1, status: 'enviado', chave: 'chave-b', tentativa: '2026-07-20T12:05:00Z', enviado: '2026-07-20T12:50:00Z', criado: '2026-07-20T10:00:00Z' },
        { id: c1, status: 'enviado', chave: 'chave-c', enviado: '2026-07-20T12:06:00Z', criado: '2026-07-20T09:00:00Z' }
      ], consultaT);
      await expect(ancora(tenantA, consultaT, canal, 'chave-a')).resolves.toBe(c1);
    });

    it('legado sem chave conta como outro aviso; pendente sem tentativa, outro canal e o próprio aviso não contam', async () => {
      const consultaL = randomUUID(), legadoSemChave = randomUUID();
      await inserir([
        { id: legadoSemChave, status: 'enviado', chave: null, enviado: '2026-07-20T12:00:00Z', criado: '2026-07-20T10:00:00Z' },
        { id: randomUUID(), status: 'pendente', chave: 'chave-b', criado: '2026-07-20T13:00:00Z' },
        { id: randomUUID(), status: 'enviado', chave: 'chave-b', enviado: '2026-07-20T14:00:00Z', criado: '2026-07-20T13:00:00Z', canal: randomUUID() },
        { id: randomUUID(), status: 'enviado', chave: 'chave-a', enviado: '2026-07-20T15:00:00Z', criado: '2026-07-20T13:00:00Z' }
      ], consultaL);
      await expect(ancora(tenantA, consultaL, canal, 'chave-a')).resolves.toBe(legadoSemChave);
    });

    it('RLS: o runtime de outro tenant não vê a âncora, nem forjando o tenant no filtro', async () => {
      const consultaR = randomUUID(), b1 = randomUUID();
      await inserir([{ id: b1, status: 'enviado', chave: 'chave-b', enviado: '2026-07-20T12:00:00Z', criado: '2026-07-20T10:00:00Z' }], consultaR);
      const runtimeB = await runtimeDoTenant(tenantB);
      try {
        await expect(ancora(tenantA, consultaR, canal, 'chave-a', runtimeB)).resolves.toBeUndefined();
      } finally {
        await runtimeB.end();
      }
    });

    it('usa o índice parcial do aviso, sem seq scan', async () => {
      const plano = (await runtime.query(`explain (format json) ${SQL_ULTIMA_SAIDA_DE_OUTRO_AVISO}`, [tenantA, consulta, canal, 'chave-a'])).rows[0]['QUERY PLAN'];
      expect(JSON.stringify(plano)).toContain('ix_mensagens_notificacao_aviso_consulta');
      expect(JSON.stringify(plano)).not.toContain('Seq Scan');
    });
  });

  describe('R4-703-12/13/14: reivindicação de falha sem evidência de provedor (UPDATE real do worker, ORM e RLS)', () => {
    let ds: DataSource;
    beforeAll(async () => {
      // Coluna do webhook (existe no schema real; o schema mínimo desta suíte não a tinha).
      await owner.query('alter table mensagens_notificacao add column if not exists status_entrega_whatsapp varchar(20)');
      ds = new DataSource({ type: 'postgres', ...conn, username: 'app_runtime', password: 'runtime-synthetic', entities: [MensagemNotificacaoOrm], synchronize: false, logging: false });
      await ds.initialize();
    });
    afterAll(async () => { await ds?.destroy(); });

    async function reivindicar(tenantDaSessao: string, tenantFiltro: string, id: string): Promise<number> {
      const q = ds.createQueryRunner();
      try {
        await q.startTransaction();
        await q.query("select set_config('app.tenant_id',$1,true)", [tenantDaSessao]);
        const resultado = await q.manager.getRepository(MensagemNotificacaoOrm).update(
          { id, tenantId: tenantFiltro, status: 'falhou', ...SEM_EVIDENCIA_DE_PROVEDOR }, { status: 'processando' }
        );
        await q.rollbackTransaction();
        return resultado.affected ?? 0;
      } finally { await q.release(); }
    }

    it('só a falha sem marca e sem rastro do provedor é reivindicada; outro tenant não', async () => {
      const casos: Array<[string, string, boolean]> = [
        ['sem rastro', `null, null, null, '{}'`, true],
        ['marca de tentativa', `now(), null, null, '{}'`, false],
        ['enviado_em', `null, now(), null, '{}'`, false],
        ['status de entrega', `null, null, 'failed', '{}'`, false],
        ['resultadoEnvio', `null, null, null, '{"resultadoEnvio":{"idExterno":"wamid.sintetico"}}'`, false],
        ['idExterno', `null, null, null, '{"idExterno":"wamid.sintetico"}'`, false],
        // R4-703-14: linha já gravada com a chave em JSON null fica conservadora (a entrada nova não grava essas chaves).
        ['resultadoEnvio JSON null', `null, null, null, '{"resultadoEnvio":null}'`, false],
        ['idExterno JSON null', `null, null, null, '{"idExterno":null}'`, false],
        ['outra chave em JSON null', `null, null, null, '{"destino":null}'`, true]
      ];
      for (const [descricao, valores, esperado] of casos) {
        const id = randomUUID();
        await owner.query(`insert into mensagens_notificacao(id,tenant_id,canal_id,status,tentativa_externa_em,enviado_em,status_entrega_whatsapp,payload)
          values($1,$2,$3,'falhou',${valores})`, [id, tenantA, canal]);
        expect([descricao, await reivindicar(tenantA, tenantA, id)]).toEqual([descricao, esperado ? 1 : 0]);
      }
      const alheia = randomUUID();
      await owner.query(`insert into mensagens_notificacao(id,tenant_id,canal_id,status) values($1,$2,$3,'falhou')`, [alheia, tenantB, canal]);
      expect(await reivindicar(tenantA, tenantB, alheia)).toBe(0);
    });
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
