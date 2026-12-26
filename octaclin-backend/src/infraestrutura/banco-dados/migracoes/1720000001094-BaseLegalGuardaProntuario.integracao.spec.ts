import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { criarOpcoesTypeOrm } from '../opcoes-typeorm';
import { BaseLegalGuardaProntuario1720000001094 } from './1720000001094-BaseLegalGuardaProntuario';
import { LimparDadosFichaEliminada1720000001093 } from './1720000001093-LimparDadosFichaEliminada';

const ANTIGO = 'cfm_guarda_prontuario';
const NOVO = 'cfn_594_2017_lei_13787_2018';

it('1094: registra uma única vez, depois da 1093', () => {
  const migracoes = criarOpcoesTypeOrm().migrations as unknown[];
  expect(migracoes.filter((m) => m === BaseLegalGuardaProntuario1720000001094)).toHaveLength(1);
  expect(migracoes.indexOf(BaseLegalGuardaProntuario1720000001094))
    .toBeGreaterThan(migracoes.indexOf(LimparDadosFichaEliminada1720000001093));
});

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;
suite('CV-03 P1 1094: base legal da guarda em PostgreSQL descartável', () => {
  let container: StartedTestContainer, owner: Client;
  let conn: { host: string; port: number; database: string };
  const criadas: Record<string, string> = {};
  const atualizadoEm = '2026-01-02T03:04:05.000Z';

  async function aplicar(sentido: 'up' | 'down', username = 'owner', emTransacao = true) {
    const m = new DataSource({ type: 'postgres', ...conn, username, password: 'owner-synthetic', entities: [], synchronize: false, logging: false });
    await m.initialize(); const q = m.createQueryRunner();
    try {
      if (emTransacao) await q.startTransaction();
      try { await new BaseLegalGuardaProntuario1720000001094()[sentido](q); if (emTransacao) await q.commitTransaction(); }
      catch (e) { if (q.isTransactionActive) await q.rollbackTransaction(); throw e; }
    } finally { await q.release(); await m.destroy(); }
  }
  const retrato = async () => (await owner.query('select id, tenant_id, status_ciclo_vida, legal_basis, retention_until, atualizado_em from pacientes order by id')).rows;
  const rotulo = async (nome: string) => (await owner.query('select legal_basis from pacientes where id=$1', [criadas[nome]])).rows[0].legal_basis;

  beforeAll(async () => {
    container = await new GenericContainer('postgres:15-alpine')
      .withTmpFs({ '/var/lib/postgresql/data': 'rw,noexec,nosuid,size=128m' })
      .withEnvironment({ POSTGRES_USER: 'owner', POSTGRES_PASSWORD: 'owner-synthetic', POSTGRES_DB: 'base_legal_test' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/i, 2)).start();
    conn = { host: container.getHost(), port: container.getMappedPort(5432), database: 'base_legal_test' };
    owner = new Client({ ...conn, user: 'owner', password: 'owner-synthetic' }); await owner.connect();
    await owner.query(`create table pacientes(id uuid primary key, tenant_id uuid not null, status_ciclo_vida varchar(30) not null,
        legal_basis varchar(60), retention_until timestamptz, atualizado_em timestamptz not null);
      alter table pacientes enable row level security; alter table pacientes force row level security;
      create policy pacientes_tenant on pacientes using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
        with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
      create role sem_bypass login password 'owner-synthetic';`);
    const linhas: Array<[string, string, string | null]> = [
      ['guardaA', 'RETENTION_HELD', ANTIGO], ['guardaB', 'RETENTION_HELD', ANTIGO],
      ['eliminada', 'DELETED', 'lgpd_art_18_v_eliminacao'], ['ativa', 'ACTIVE', null], ['nova', 'RETENTION_HELD', NOVO]
    ];
    for (const [nome, status, base] of linhas) {
      criadas[nome] = randomUUID();
      await owner.query('insert into pacientes values($1,$2,$3,$4,$5,$6)', [criadas[nome], randomUUID(), status, base, '2046-01-01T00:00:00Z', atualizadoEm]);
    }
  }, 90000);
  afterAll(async () => { await owner?.end(); await container?.stop(); }, 30000);

  it('role que não vê todas as clínicas falha em vez de corrigir só uma parte', async () => {
    await owner.query('grant select, update on pacientes to sem_bypass');
    await expect(aplicar('up', 'sem_bypass')).rejects.toMatchObject({ code: '42501' });
    expect(await rotulo('guardaA')).toBe(ANTIGO);
  });

  it('recusa rodar fora de transação', async () => {
    await expect(aplicar('up', 'owner', false)).rejects.toThrow('execute em transacao');
    expect(await rotulo('guardaA')).toBe(ANTIGO);
  });

  it('troca só o rótulo antigo, em todas as clínicas, e pode rodar de novo', async () => {
    const antes = await retrato();
    await aplicar('up');
    const esperado = antes.map((l) => ({ ...l, legal_basis: l.legal_basis === ANTIGO ? NOVO : l.legal_basis }));
    expect(await retrato()).toEqual(esperado);
    await aplicar('up');
    expect(await retrato()).toEqual(esperado);
    expect((await owner.query(`select col_description('pacientes'::regclass, attnum) c from pg_attribute
      where attrelid='pacientes'::regclass and attname='legal_basis'`)).rows[0].c).toContain(NOVO);
  });

  it('aplicada cedo: a correção do runbook alcança o rótulo que uma instância antiga gravou depois', async () => {
    const runbook = readFileSync(join(__dirname, '../../../../../RUNBOOK_PRODUCAO.md'), 'utf8');
    const correcao = /begin; set local row_security = off;\r?\nupdate pacientes[\s\S]+?\r?\ncommit;/.exec(runbook)?.[0];
    expect(correcao).toBeDefined();
    await owner.query('update pacientes set legal_basis=$2 where id=$1', [criadas.guardaB, ANTIGO]);
    const antes = await retrato();
    await owner.query(correcao!);
    expect(await retrato()).toEqual(antes.map((l) => ({ ...l, legal_basis: l.legal_basis === ANTIGO ? NOVO : l.legal_basis })));
    expect(await rotulo('guardaB')).toBe(NOVO);
  });

  it('o rollback devolve o rótulo antigo sem tocar nas outras bases', async () => {
    await aplicar('down');
    expect([await rotulo('guardaA'), await rotulo('guardaB'), await rotulo('nova'), await rotulo('eliminada'), await rotulo('ativa')])
      .toEqual([ANTIGO, ANTIGO, ANTIGO, 'lgpd_art_18_v_eliminacao', null]);
  });
});
