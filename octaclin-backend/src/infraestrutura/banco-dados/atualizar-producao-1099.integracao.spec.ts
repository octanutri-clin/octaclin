import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import type { DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { atualizar, conferirAlvo, type Modo } from './atualizar-producao-1099';
import { criarOpcoesTypeOrm } from './opcoes-typeorm';

const ANTIGO = 'cfm_guarda_prontuario';
const NOVO = 'cfn_594_2017_lei_13787_2018';
const SEIS = [1093, 1094, 1096, 1097, 1098, 1099].map((n) => `172000000${n}`);
const migrations = (criarOpcoesTypeOrm().migrations as Array<new () => { name: string }>)
  .filter((m) => SEIS.some((n) => m.name.endsWith(n)));

describe('atualização de produção: alvo', () => {
  const sha = 'a'.repeat(40);
  const url = Object.assign(new URL('postgresql://ep-certo-123.us-east-1.aws.neon.tech/banco?sslmode=require'),
    { username: 'dona', password: 'sintetica' }).href;
  const repo = (head = sha, sujo = '') => (args: string[]) => (args[0] === 'rev-parse' ? head : sujo);

  it('aceita o commit aprovado, limpo, e o endpoint esperado', () => {
    expect(() => conferirAlvo(sha, 'ep-certo-123', url, repo())).not.toThrow();
  });

  it.each([
    ['commit diferente', sha, 'ep-certo-123', url, repo('b'.repeat(40))],
    ['commit abreviado', 'aaaaaaaa', 'ep-certo-123', url, repo('aaaaaaaa')],
    ['arquivos alterados', sha, 'ep-certo-123', url, repo(sha, ' M arquivo')],
    ['outro endpoint', sha, 'ep-errado-9', url, repo()],
    ['endpoint vazio', sha, '', url, repo()],
    ['pooler', sha, 'ep-certo-123', url.replace('ep-certo-123', 'ep-certo-123-pooler'), repo()],
    ['pooler nos dois', sha, 'ep-certo-123-pooler', url.replace('ep-certo-123', 'ep-certo-123-pooler'), repo()],
    ['sem URL', sha, 'ep-certo-123', undefined, repo()]
  ])('recusa %s sem mostrar a URL', (_nome, commit, endpoint, banco, git) => {
    let erro: Error | undefined;
    try { conferirAlvo(commit, endpoint, banco, git); } catch (e) { erro = e as Error; }
    expect(erro).toBeInstanceOf(Error);
    expect(erro!.message).not.toMatch(/sintetica|neon\.tech/);
  });
});

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;
suite('atualização de produção em PostgreSQL descartável', () => {
  let container: StartedTestContainer, owner: Client;
  let conn: { host: string; port: number; database: string };
  const saida: string[] = [];
  const tenant = randomUUID();
  const rodar = (modo: Modo, extra: Partial<DataSourceOptions> = {}, espera?: string) => atualizar(modo,
    { type: 'postgres', ...conn, username: 'dona', password: 'sintetica', entities: [], migrations, synchronize: false, logging: false, ...extra } as DataSourceOptions,
    (linha) => saida.push(linha), espera);
  const cliente = async (user: string) => {
    const c = new Client({ ...conn, user, password: 'sintetica' });
    await c.connect(); return c;
  };
  const aplicadas = async () => (await owner.query('select name from migrations order by timestamp')).rows.map((r) => r.name);
  const antigos = async () => Number((await owner.query('select count(*) n from pacientes where legal_basis = $1', [ANTIGO])).rows[0].n);
  const nova = (base = ANTIGO, c = owner) => c.query('insert into pacientes(id, tenant_id, status_ciclo_vida, legal_basis) values ($1, $2, $3, $4)', [randomUUID(), tenant, 'RETENTION_HELD', base]);

  beforeEach(async () => {
    saida.length = 0;
    container = await new GenericContainer('postgres:15-alpine')
      .withTmpFs({ '/var/lib/postgresql/data': 'rw,noexec,nosuid,size=128m' })
      .withEnvironment({ POSTGRES_USER: 'owner', POSTGRES_PASSWORD: 'owner-synthetic', POSTGRES_DB: 'atualizacao_test' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/i, 2)).start();
    conn = { host: container.getHost(), port: container.getMappedPort(5432), database: 'atualizacao_test' };
    owner = new Client({ ...conn, user: 'owner', password: 'owner-synthetic' }); await owner.connect();
    // `dona` como a owner do Neon: dona do schema, com BYPASSRLS e sem ser superusuária.
    await owner.query(`create role dona login bypassrls password 'sintetica'; create role aplicacao login password 'sintetica';
      grant all on schema public to dona; grant usage on schema public to aplicacao; set role dona;
      alter default privileges in schema public grant select, insert, update, delete on tables to aplicacao;
      create table tenants(id uuid primary key);
      create table profissionais(tenant_id uuid, id uuid, unique(tenant_id, id));
      create table agenda_consultas(tenant_id uuid, id uuid, unique(tenant_id, id));
      create table pacientes(id uuid primary key, tenant_id uuid not null, status_ciclo_vida varchar(30) not null, legal_basis varchar(60));
      alter table pacientes enable row level security; alter table pacientes force row level security;
      create policy pacientes_tenant on pacientes using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
      create table migrations(id serial primary key, timestamp bigint not null, name varchar not null);
      insert into migrations(timestamp, name) values (1720000001092, 'DeduplicacaoDescarteWebhook1720000001092'); reset role;`);
    await nova();
  }, 90000);
  afterEach(async () => { await owner?.end(); await container?.stop(); }, 30000);

  it('conferir: aprova e não muda nada', async () => {
    await rodar('conferir');
    expect(await aplicadas()).toHaveLength(1);
    expect(await antigos()).toBe(1);
    expect(saida.join('\n')).toMatch(/Nada foi alterado/);
  });

  it('aplicar: as seis entram e o rótulo antigo some', async () => {
    await rodar('aplicar');
    expect((await aplicadas()).slice(1)).toEqual(migrations.map((m) => m.name));
    expect(await antigos()).toBe(0);
    await expect(rodar('aplicar')).rejects.toThrow('pendentes');
  });

  it('recusa quando a lista de pendentes não é a esperada', async () => {
    await owner.query("insert into migrations(timestamp, name) values (1720000001096, 'RegistrosFinanceiros1720000001096')");
    await expect(rodar('aplicar')).rejects.toThrow('pendentes');
    expect(await aplicadas()).toHaveLength(2);
  });

  it('recusa um banco sem a tabela de migrations, sem criá-la', async () => {
    await owner.query('drop table migrations');
    await expect(rodar('conferir')).rejects.toThrow('OctaClin');
    expect((await owner.query("select to_regclass('public.migrations') t")).rows[0].t).toBeNull();
  });

  it('recusa role sem BYPASSRLS', async () => {
    await owner.query('alter role dona nobypassrls');
    await expect(rodar('aplicar')).rejects.toThrow('BYPASSRLS');
    expect(await aplicadas()).toHaveLength(1);
  });

  it('recusa enquanto a aplicação estiver conectada', async () => {
    const app = await cliente('aplicacao');
    try { await expect(rodar('aplicar')).rejects.toThrow('conectada'); } finally { await app.end(); }
    expect(await aplicadas()).toHaveLength(1);
  });

  it.each(['agenda_consultas', 'pacientes'])('leitura aberta em %s: desiste no limite e nenhuma das seis fica', async (tabela) => {
    // A superusuária não entra na contagem de escritores: é a contenção que sobra depois da conferência.
    await owner.query(`begin; select * from ${tabela}`);
    try { await expect(rodar('aplicar', {}, '300ms')).rejects.toThrow('55P03'); } finally { await owner.query('rollback'); }
    expect(await aplicadas()).toHaveLength(1);
    expect(await antigos()).toBe(1);
    expect(saida.join('\n')).toMatch(/Nenhuma das seis ficou aplicada/);
  });

  it('avisa quando a role da aplicação não alcança as tabelas novas', async () => {
    await owner.query('alter default privileges for role dona in schema public revoke insert on tables from aplicacao');
    await expect(rodar('aplicar')).rejects.toThrow('permissao');
    expect(await aplicadas()).toHaveLength(7);
  });

  it('rotulo: corrige o que a versão antiga gravou depois e pode repetir', async () => {
    await expect(rodar('rotulo')).rejects.toThrow('pendentes');
    await rodar('aplicar');
    await nova(); await nova('lgpd_art_18_v_eliminacao');
    await rodar('rotulo');
    expect(await antigos()).toBe(0);
    expect((await owner.query('select legal_basis b, count(*)::int n from pacientes group by 1 order by 1')).rows)
      .toEqual([{ b: NOVO, n: 2 }, { b: 'lgpd_art_18_v_eliminacao', n: 1 }]);
    await rodar('rotulo');
  });

  it('rotulo: se ainda sobrar rótulo antigo, desfaz e falha', async () => {
    await rodar('aplicar');
    await nova(); await nova();
    // Segura uma das fichas no valor antigo, para a contagem dentro da transação não dar zero.
    await owner.query(`create function segurar() returns trigger language plpgsql as $$ begin
        if new.id = (select max(id::text)::uuid from pacientes where legal_basis = '${ANTIGO}') then return null; end if; return new; end $$;
      create trigger segurar before update on pacientes for each row execute function segurar()`);
    await expect(rodar('rotulo')).rejects.toThrow('rotulo antigo');
    expect(await antigos()).toBe(2);
  });
});
