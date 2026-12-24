import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { dispararParaRegra } from '../../modulos/automacoes/aplicacao/disparar-gatilho-automacao';
import { ProcessadorAutomacoes } from '../../modulos/automacoes/aplicacao/processador-automacoes';
import { ExecucaoRegraOrm } from '../../modulos/automacoes/infraestrutura/execucao-regra.orm';
import { RegraAutomacaoOrm } from '../../modulos/automacoes/infraestrutura/regra-automacao.orm';
import { TenantOrm } from '../../modulos/tenancy/infraestrutura/tenant.orm';
import { ExecutorTenant } from '../banco-dados/executor-tenant';
import { OutboxEventoOrm } from './outbox-evento.orm';
import { ProcessadorPurgaOutbox } from './processador-purga-outbox';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;
suite('CV-03 D9: purga da fila de eventos em PostgreSQL descartável', () => {
  let container: StartedTestContainer, owner: Client, runtime: DataSource, executor: ExecutorTenant;
  const ativo = randomUUID(), suspenso = randomUUID();
  const agora = new Date('2026-12-24T12:00:00.000Z');
  const ha = (dias: number, ms = 0) => new Date(agora.getTime() - dias * 86_400_000 + ms);

  beforeAll(async () => {
    container = await new GenericContainer('postgres:15-alpine')
      .withTmpFs({ '/var/lib/postgresql/data': 'rw,noexec,nosuid,size=128m' })
      .withEnvironment({ POSTGRES_USER: 'owner', POSTGRES_PASSWORD: 'owner-synthetic', POSTGRES_DB: 'purga_outbox_test' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/i, 2)).start();
    const conn = { host: container.getHost(), port: container.getMappedPort(5432), database: 'purga_outbox_test' };
    owner = new Client({ ...conn, user: 'owner', password: 'owner-synthetic' }); await owner.connect();
    await owner.query(`
      create table tenants(id uuid primary key, nome text, status text);
      create table outbox_eventos(id uuid primary key default gen_random_uuid(), tenant_id uuid not null, tipo varchar(120) not null,
        payload jsonb not null, status varchar(40) not null default 'pendente', tentativas integer not null default 0, erro text,
        processado_em timestamptz, reivindicado_em timestamptz, criado_em timestamptz not null default now());
      create index on outbox_eventos (tenant_id, status, criado_em);
      create table execucoes_regra(id uuid primary key, tenant_id uuid not null, regra_id uuid not null, paciente_id uuid,
        status varchar(40) not null, resultado jsonb, erro text, criado_em timestamptz not null default now());
      do $$ declare t text; begin foreach t in array array['outbox_eventos','execucoes_regra'] loop
        execute format('alter table %I enable row level security; alter table %I force row level security;', t, t);
        execute format('create policy p on %I using (tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid)
          with check (tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid)', t);
      end loop; end $$;
      create role purga_runtime login password 'runtime-synthetic';
      grant select on tenants to purga_runtime;
      grant select, insert, update, delete on outbox_eventos, execucoes_regra to purga_runtime;`);
    await owner.query(`insert into tenants values($1,'A','ativo'),($2,'B','suspenso')`, [ativo, suspenso]);
    runtime = await new DataSource({ type: 'postgres', ...conn, username: 'purga_runtime', password: 'runtime-synthetic',
      entities: [TenantOrm, OutboxEventoOrm, ExecucaoRegraOrm, RegraAutomacaoOrm], synchronize: false }).initialize();
    // A lista de clínicas só precisa do id; a tabela sintética não tem as demais colunas da entidade.
    executor = new ExecutorTenant(runtime);
  }, 90000);
  afterAll(async () => { await runtime?.destroy(); await owner?.end(); await container?.stop(); }, 30000);
  beforeEach(() => owner.query('delete from outbox_eventos'));

  const evento = async (tenant: string, status: string, processadoEm: Date | null, criadoEm = ha(60), tipo = 'notificacao.enviar') => (await owner.query(
    `insert into outbox_eventos(tenant_id,tipo,payload,status,processado_em,criado_em) values($1,$5,'{"mensagemId":"x"}',$2,$3,$4) returning id`,
    [tenant, status, processadoEm, criadoEm, tipo])).rows[0].id as string;
  const restantes = async () => (await owner.query('select id from outbox_eventos')).rows.map((l) => l.id).sort();

  it('apaga só o processado há 30 dias ou mais, em toda clínica, inclusive suspensa', async () => {
    await evento(ativo, 'processado', ha(30));
    await evento(suspenso, 'processado', ha(45));
    await evento(ativo, 'processado', null, ha(31));
    const ficam = [
      await evento(ativo, 'processado', ha(30, 1)),
      await evento(ativo, 'pendente', null), await evento(ativo, 'processando', null), await evento(ativo, 'falhou', null)
    ];
    await new ProcessadorPurgaOutbox(runtime, executor).purgar(agora);
    expect(await restantes()).toEqual(ficam.sort());
  });

  it('apaga o que falhou há 90 dias ou mais, menos o registro de auditoria', async () => {
    await evento(ativo, 'falhou', null, ha(90));
    await evento(suspenso, 'falhou', null, ha(200));
    const ficam = [
      await evento(ativo, 'falhou', null, ha(90, 1)),
      await evento(ativo, 'falhou', null, ha(400), 'auditoria.pendente'),
      await evento(ativo, 'pendente', null, ha(400)), await evento(ativo, 'processando', null, ha(400))
    ];
    await new ProcessadorPurgaOutbox(runtime, executor).purgar(agora);
    expect(await restantes()).toEqual(ficam.sort());
  });

  it('apaga em lotes até acabar', async () => {
    await owner.query(`insert into outbox_eventos(tenant_id,tipo,payload,status,processado_em,criado_em)
      select $1,'x','{}','processado',$2,$2 from generate_series(1,2500)`, [ativo, ha(40)]);
    const transacoes = jest.spyOn(executor, 'executar');
    await new ProcessadorPurgaOutbox(runtime, executor).purgar(agora);
    expect(await restantes()).toEqual([]);
    expect(transacoes.mock.calls.filter(([t]) => t === ativo)).toHaveLength(3);
    transacoes.mockRestore();
  });

  it('não espera por linha em uso nem a apaga', async () => {
    const emUso = await evento(ativo, 'processado', ha(40));
    await evento(ativo, 'processado', ha(41));
    await owner.query('begin'); await owner.query('select id from outbox_eventos where id=$1 for update', [emUso]);
    await new ProcessadorPurgaOutbox(runtime, executor).purgar(agora);
    await owner.query('commit');
    expect(await restantes()).toEqual([emUso]);
  });

  it('o gatilho repetido depois da purga não executa a automação de novo', async () => {
    const regra = { id: randomUUID() } as RegraAutomacaoOrm;
    const disparar = () => executor.executar(ativo, (m) => dispararParaRegra(m, ativo, regra, { origemTipo: 'checkin', origemId: 'o1' } as never));
    const { execucaoId, jobId } = await disparar();
    await owner.query(`update execucoes_regra set status='sucesso' where id=$1`, [execucaoId]);
    await owner.query(`update outbox_eventos set status='processado', processado_em=$1, criado_em=$1`, [ha(40)]);
    await new ProcessadorPurgaOutbox(runtime, executor).purgar(agora);
    expect(await restantes()).toEqual([]);

    expect(await disparar()).toMatchObject({ execucaoId, jobId });
    expect(await restantes()).toHaveLength(1);
    const despachar = jest.fn();
    await new ProcessadorAutomacoes(executor, { executar: despachar } as never)
      .process({ data: { tenantId: ativo, execucaoId, contexto: {} }, attemptsMade: 0, opts: { attempts: 3 } } as never);
    expect(despachar).not.toHaveBeenCalled();
    expect((await owner.query('select status from execucoes_regra where id=$1', [execucaoId])).rows).toEqual([{ status: 'sucesso' }]);
  });
});
