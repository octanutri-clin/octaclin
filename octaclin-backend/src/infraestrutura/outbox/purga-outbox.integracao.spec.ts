import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { Client } from 'pg';
import { DataSource, Repository } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { dispararParaRegra } from '../../modulos/automacoes/aplicacao/disparar-gatilho-automacao';
import { ExecucaoRegraOrm } from '../../modulos/automacoes/infraestrutura/execucao-regra.orm';
import { RegraAutomacaoOrm } from '../../modulos/automacoes/infraestrutura/regra-automacao.orm';
import { ServicoOperacoes } from '../../modulos/operacoes/aplicacao/servico-operacoes';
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
    // R4-752-01: relógio do banco adiantado em relação ao do worker; o prazo conta do processamento.
    await evento(ativo, 'processado', ha(30), ha(30, 1));
    const ficam = [
      await evento(ativo, 'processado', ha(30, 1)),
      await evento(ativo, 'pendente', null), await evento(ativo, 'processando', null), await evento(ativo, 'falhou', null)
    ];
    await new ProcessadorPurgaOutbox(runtime, executor).purgar(agora);
    expect(await restantes()).toEqual(ficam.sort());
  });

  it('apaga o que falhou há 90 dias ou mais, menos a auditoria e a conferência de cópia de anexo', async () => {
    await evento(ativo, 'falhou', null, ha(90));
    await evento(suspenso, 'falhou', null, ha(200));
    const ficam = [
      await evento(ativo, 'falhou', null, ha(90, 1)),
      await evento(ativo, 'falhou', null, ha(400), 'auditoria.pendente'),
      // R4-754-01: a chave da cópia que ainda está no armazenamento só existe neste evento.
      await evento(ativo, 'falhou', null, ha(400), 'midia.copia.conferir'),
      await evento(ativo, 'falhou', null, ha(400), 'midia.copia.ficha_eliminada'),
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

  it('a contagem de vencidos do painel é a mesma da purga', async () => {
    await evento(ativo, 'processado', ha(30));
    await evento(ativo, 'processado', null, ha(31));
    await evento(ativo, 'processado', ha(30), ha(30, 1));
    await evento(ativo, 'processado', ha(30, 1));
    await evento(ativo, 'processado', null, ha(30, 1));
    await evento(ativo, 'processado', ha(29), ha(90));
    await evento(suspenso, 'processado', ha(45));
    const contar = (ServicoOperacoes.prototype as unknown as {
      contarItensVencidosRetencao: (m: unknown, t: string, p: string, c: Date) => Promise<number>
    }).contarItensVencidosRetencao;
    const vencidos = () => executor.executar(ativo, (m) => contar(m, ativo, 'outbox_processado', ha(30)));
    expect(await vencidos()).toBe(3);
    await new ProcessadorPurgaOutbox(runtime, executor).purgar(agora);
    expect(await vencidos()).toBe(0);
    expect(await restantes()).toHaveLength(3);
  });

  it('a contagem de falhas vencidas do painel é a mesma da purga', async () => {
    await evento(ativo, 'falhou', null, ha(90));
    await evento(ativo, 'falhou', ha(1), ha(91));
    await evento(ativo, 'falhou', null, ha(90, 1));
    await evento(ativo, 'falhou', null, ha(120), 'auditoria.pendente');
    await evento(ativo, 'falhou', null, ha(120), 'midia.copia.conferir');
    const contar = (ServicoOperacoes.prototype as unknown as {
      contarItensVencidosRetencao: (m: unknown, t: string, p: string, c: Date) => Promise<number>
    }).contarItensVencidosRetencao;
    const vencidos = () => executor.executar(ativo, (m) => contar(m, ativo, 'outbox_falho', ha(90)));
    expect(await vencidos()).toBe(2);
    await expect(new ProcessadorPurgaOutbox(runtime, executor).purgar(agora)).resolves.toMatchObject({ eventosApagados: 2, completa: true });
    expect(await vencidos()).toBe(0);
    expect(await restantes()).toHaveLength(3);
  });

  describe('R4-754-02: reprocessar em Operações e purgar ao mesmo tempo', () => {
    const operacoes = () => new ServicoOperacoes(executor, {} as never, {} as never, {} as never, {} as never);

    it('a purga chegou antes: o reprocesso espera, responde 404 e o evento não volta', async () => {
      const id = await evento(ativo, 'falhou', null, ha(90));
      await owner.query('begin');
      await owner.query('delete from outbox_eventos where id=$1', [id]);
      const pedido = operacoes().reprocessarOutbox(ativo, id).then(() => 'retomado', (erro: { status?: number }) => erro.status);
      for (let bloqueados = 0; !bloqueados;) {
        await new Promise((resolver) => setTimeout(resolver, 20));
        bloqueados = Number((await owner.query('select count(*) from pg_stat_activity where pg_backend_pid() = any(pg_blocking_pids(pid))')).rows[0].count);
      }
      await owner.query('commit');
      expect(await pedido).toBe(404);
      expect(await restantes()).toEqual([]);
    }, 15000);

    it('o reprocesso chegou antes: a purga pula o evento, e ele fica retomado', async () => {
      const id = await evento(ativo, 'falhou', null, ha(90));
      const salvar = Repository.prototype.save;
      const pausa = jest.spyOn(Repository.prototype, 'save').mockImplementationOnce(async function (this: Repository<never>, ...args: never[]) {
        await expect(new ProcessadorPurgaOutbox(runtime, executor).purgar(agora)).resolves.toMatchObject({ eventosApagados: 0 });
        return (salvar as (...a: never[]) => Promise<never>).apply(this, args);
      } as never);
      await expect(operacoes().reprocessarOutbox(ativo, id)).resolves.toMatchObject({ id, status: 'pendente' });
      pausa.mockRestore();
      expect((await owner.query('select id, status from outbox_eventos')).rows).toEqual([{ id, status: 'pendente' }]);
    });
  });

  it('informa clínicas, falhas e linhas apagadas, e sobe o aviso quando a rodada fica incompleta', async () => {
    await evento(ativo, 'processado', ha(40));
    await evento(suspenso, 'processado', ha(40));
    const purga = new ProcessadorPurgaOutbox(runtime, executor);
    const erro = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const real = executor.executar.bind(executor);
    const executar = jest.spyOn(executor, 'executar').mockImplementation(((t: string, f: never) =>
      t === suspenso ? Promise.reject(new Error(`falha sintetica ${suspenso}`)) : real(t, f)) as never);
    await expect(purga.purgar(agora)).resolves.toEqual({ clinicas: 2, clinicasComErro: 1, eventosApagados: 1, completa: false });
    await purga.purgar(agora);
    expect(erro.mock.calls.map(([m]) => m)).toEqual([expect.stringContaining('rodadas incompletas seguidas: 1'), expect.stringContaining('rodadas incompletas seguidas: 2')]);
    expect(erro.mock.calls.flat().join(' ')).not.toContain(suspenso);
    executar.mockRestore();
    await expect(purga.purgar(agora)).resolves.toEqual({ clinicas: 2, clinicasComErro: 0, eventosApagados: 1, completa: true });
    expect(erro).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenLastCalledWith(expect.stringContaining('clinicas: 2'));
    const semBanco = new ProcessadorPurgaOutbox({ getRepository: () => { throw new Error('sem banco'); } } as never, executor);
    await expect(semBanco.purgar(agora)).resolves.toEqual({ clinicas: 0, clinicasComErro: 0, eventosApagados: 0, completa: false });
    expect(erro).toHaveBeenCalledTimes(3);
    erro.mockRestore(); log.mockRestore();
  });

  it.each(['pendente', 'processando', 'executado', 'ignorado', 'falhou'])('o gatilho repetido depois da purga não reabre a execução %s', async (status) => {
    const regra = { id: randomUUID() } as RegraAutomacaoOrm;
    const disparar = () => executor.executar(ativo, (m) => dispararParaRegra(m, ativo, regra, { origemTipo: 'checkin', origemId: status } as never));
    const { execucaoId, jobId } = await disparar();
    await owner.query(`update execucoes_regra set status=$2 where id=$1`, [execucaoId, status]);
    await owner.query(`update outbox_eventos set status='processado', processado_em=$1, criado_em=$1`, [ha(40)]);
    await new ProcessadorPurgaOutbox(runtime, executor).purgar(agora);
    expect(await restantes()).toEqual([]);

    expect(await disparar()).toMatchObject({ execucaoId, jobId });
    // Sem linha nova na fila, nada é publicado e a execução antiga não é reivindicada.
    expect(await restantes()).toEqual([]);
    expect((await owner.query('select status from execucoes_regra where id=$1', [execucaoId])).rows).toEqual([{ status }]);
  });
});
