import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { DataSource, EntitySchema, type DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { atualizar, conferirAlvo, NOVAS, type Modo } from './atualizar-producao-1099';
import { criarOpcoesTypeOrm } from './opcoes-typeorm';

const ANTIGO = 'cfm_guarda_prontuario';
const NOVO = 'cfn_594_2017_lei_13787_2018';
const SEIS = [1093, 1094, 1096, 1097, 1098, 1099].map((n) => `172000000${n}`);
const todas = criarOpcoesTypeOrm().migrations as Array<new () => { name: string }>;
const migrations = todas.filter((m) => SEIS.some((n) => m.name.endsWith(n)));
/** O banco do teste começa na 1092: é a única anterior que ele registra. */
const conhecidas = todas.filter((m) => [...SEIS, '1720000001092'].some((n) => m.name.endsWith(n)));

describe('atualização de produção: alvo', () => {
  const sha = 'a'.repeat(40);
  const url = Object.assign(new URL('postgresql://ep-certo-123.us-east-1.aws.neon.tech/banco?sslmode=require'),
    { username: 'dona', password: 'sintetica' }).href;
  const repo = (head = sha, sujo = '') => (args: string[]) => (args[0] === 'rev-parse' ? head : sujo);

  const alvo = (extra = {}) => ({ commit: sha, endpoint: 'ep-certo-123', banco: 'banco', roleAplicacao: 'aplicacao', ...extra });

  it('aceita o commit aprovado, limpo, no endpoint e no banco esperados', () => {
    expect(() => conferirAlvo(alvo(), url, repo())).not.toThrow();
  });

  it.each([
    ['commit diferente', alvo(), url, repo('b'.repeat(40))],
    ['commit abreviado', alvo({ commit: 'aaaaaaaa' }), url, repo('aaaaaaaa')],
    ['arquivos alterados', alvo(), url, repo(sha, ' M arquivo')],
    ['outro endpoint', alvo({ endpoint: 'ep-errado-9' }), url, repo()],
    ['endpoint vazio', alvo({ endpoint: '' }), url, repo()],
    ['pooler', alvo(), url.replace('ep-certo-123', 'ep-certo-123-pooler'), repo()],
    ['pooler nos dois', alvo({ endpoint: 'ep-certo-123-pooler' }), url.replace('ep-certo-123', 'ep-certo-123-pooler'), repo()],
    ['outro banco no mesmo endpoint', alvo({ banco: 'outro' }), url, repo()],
    ['banco vazio', alvo({ banco: '' }), url.replace('/banco', '/'), repo()],
    ['a role da aplicação no lugar da owner', alvo({ roleAplicacao: 'dona' }), url, repo()],
    ['role da aplicação vazia', alvo({ roleAplicacao: '' }), url, repo()],
    ['sem URL', alvo(), undefined, repo()]
  ])('recusa %s sem mostrar a URL', (_nome, esperado, banco, git) => {
    let erro: Error | undefined;
    try { conferirAlvo(esperado, banco, git); } catch (e) { erro = e as Error; }
    expect(erro).toBeInstanceOf(Error);
    expect(erro!.message).not.toMatch(/sintetica|neon\.tech|dona|certo/);
  });
});

/** As duas funções como estão na 1092, e os três gatilhos que as chamam. */
const FUNCOES = (esquema: string) => `
  create function ${esquema}.rejeitar_mutacao_prioridades_acompanhamento_historico() returns trigger language plpgsql as $f$
    begin raise exception 'append-only' using errcode = '42501'; end; $f$;
  create function ${esquema}.proteger_snapshot_conquista317() returns trigger language plpgsql as $f$
    begin
      if old.modelo_versao = 317 and tg_op = 'DELETE' then raise exception 'snapshot'; end if;
      if tg_op = 'DELETE' then return old; end if; return new;
    end; $f$;`;
const GATILHOS = (esquema: string) => `
  create trigger trg_prioridades_acompanhamento_historico_append_only before update or delete on public.prioridades_acompanhamento_historico
    for each row execute function ${esquema}.rejeitar_mutacao_prioridades_acompanhamento_historico();
  alter table public.prioridades_acompanhamento_historico enable always trigger trg_prioridades_acompanhamento_historico_append_only;
  create trigger trg_prioridades_acompanhamento_historico_sem_truncate before truncate on public.prioridades_acompanhamento_historico
    for each statement execute function ${esquema}.rejeitar_mutacao_prioridades_acompanhamento_historico();
  alter table public.prioridades_acompanhamento_historico enable always trigger trg_prioridades_acompanhamento_historico_sem_truncate;
  create trigger trg_conquista317_snapshot before update or delete on public.paciente_badges
    for each row execute function ${esquema}.proteger_snapshot_conquista317();`;

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;
suite('atualização de produção em PostgreSQL descartável', () => {
  let container: StartedTestContainer, owner: Client;
  let conn: { host: string; port: number; database: string };
  const saida: string[] = [];
  const tenant = randomUUID();
  const rodar = (modo: Modo, extra: Partial<DataSourceOptions> = {}, espera?: string, alvo = {}) => atualizar(modo,
    { banco: conn.database, roleAplicacao: 'aplicacao', ...alvo }, { type: 'postgres', ...conn, username: 'dona', password: 'sintetica', entities: [], migrations: conhecidas, synchronize: false, logging: false, ...extra } as DataSourceOptions,
    (linha) => saida.push(linha), espera);
  const cliente = async (user: string) => {
    const c = new Client({ ...conn, user, password: 'sintetica' });
    await c.connect(); return c;
  };
  const aplicadas = async () => (await owner.query('select name from migrations order by timestamp')).rows.map((r) => r.name);
  const antigos = async () => Number((await owner.query('select count(*) n from pacientes where legal_basis = $1', [ANTIGO])).rows[0].n);
  const nova = (base = ANTIGO, c = owner) => c.query('insert into pacientes(id, tenant_id, status_ciclo_vida, legal_basis) values ($1, $2, $3, $4)', [randomUUID(), tenant, 'RETENTION_HELD', base]);

  const aoConfirmar = (acao: (confirmar: () => Promise<void>) => Promise<void>) => {
    const criar = DataSource.prototype.createQueryRunner;
    return jest.spyOn(DataSource.prototype, 'createQueryRunner').mockImplementation(function (this: DataSource, ...args) {
      const q = criar.apply(this, args);
      const confirmar = q.commitTransaction.bind(q);
      q.commitTransaction = () => acao(confirmar);
      return q;
    });
  };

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
      -- Como as migrations 1046 e 1070 deixam: colunas usadas pelas funcoes, gatilhos e RLS.
      create table prioridades_acompanhamento_historico(id uuid primary key default gen_random_uuid(), tenant_id uuid not null, paciente_id uuid not null);
      create table paciente_badges(id uuid primary key default gen_random_uuid(), tenant_id uuid not null, paciente_id uuid not null, badge_id uuid,
        conquistado_em timestamptz, modelo_versao integer not null default 317, autor_usuario_id uuid, profissional_id uuid, snapshot_criptografado bytea);
      ${FUNCOES('public')}
      ${GATILHOS('public')}
      alter table prioridades_acompanhamento_historico enable row level security; alter table paciente_badges enable row level security;
      create policy historico_tenant on prioridades_acompanhamento_historico using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
      create policy badges_tenant on paciente_badges using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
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
    expect(saida.join('\n')).toMatch(/As seis migrations foram aplicadas/);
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

  it.each(['conferir', 'aplicar', 'rotulo', 'estado'] as const)('%s: conectar não escreve, mesmo com a configuração mandando (R4-794-06)', async (modo) => {
    await owner.query("create database vazio owner dona");
    const vazio = new Client({ ...conn, database: 'vazio', user: 'owner', password: 'owner-synthetic' });
    await vazio.connect();
    const entities = [new EntitySchema({ name: 'coisa', columns: { id: { type: 'uuid', primary: true, generated: 'uuid' } } })];
    try {
      await expect(rodar(modo, { database: 'vazio', entities, migrationsRun: true, synchronize: true, dropSchema: true, installExtensions: true } as never, undefined, { banco: 'vazio' }))
        .rejects.toThrow('OctaClin');
      const { rows } = await vazio.query(`select (select count(*) from pg_extension where extname <> 'plpgsql')::int extensoes,
        (select count(*) from pg_class where relnamespace = 'public'::regnamespace)::int objetos`);
      expect(rows).toEqual([{ extensoes: 0, objetos: 0 }]);
    } finally { await vazio.end(); }
  });

  it('para se a conexão não vier em somente leitura, e conecta com toda escrita automática desligada', async () => {
    const conectar = DataSource.prototype.initialize;
    let usadas: Record<string, unknown> = {};
    const espia = jest.spyOn(DataSource.prototype, 'initialize').mockImplementation(function (this: DataSource) {
      usadas = { ...this.options };
      delete (this.options as unknown as { extra: { options?: string } }).extra.options;
      return conectar.call(this);
    });
    try {
      await expect(rodar('aplicar', { migrationsRun: true, synchronize: true, dropSchema: true, installExtensions: true } as never)).rejects.toThrow('somente leitura');
    } finally { espia.mockRestore(); }
    expect(usadas).toMatchObject({ migrationsRun: false, synchronize: false, dropSchema: false, installExtensions: false });
    expect(await aplicadas()).toHaveLength(1);
  });

  it('conferir: a flag de boot ligada não aplica nada (R4-794-06)', async () => {
    await rodar('conferir', { migrationsRun: true });
    expect(await aplicadas()).toHaveLength(1);
    expect(await antigos()).toBe(1);
  });

  it('recusa outro banco do mesmo endpoint, mesmo igual em tudo (R4-794-07)', async () => {
    for (const modo of ['conferir', 'aplicar', 'rotulo', 'estado'] as const) {
      await expect(rodar(modo, {}, undefined, { banco: 'o_do_backend' })).rejects.toThrow('outro banco');
    }
    expect(await aplicadas()).toHaveLength(1);
    expect(saida.join('\n')).not.toMatch(/atualizacao_test|o_do_backend/);
  });

  it('recusa role que não é a dona das tabelas (R4-794-07)', async () => {
    await owner.query(`create role intrusa login bypassrls password 'sintetica'; grant select, update on all tables in schema public to intrusa`);
    await expect(rodar('aplicar', { username: 'intrusa' } as never)).rejects.toThrow('dona');
    expect(await aplicadas()).toHaveLength(1);
  });

  it.each([
    ['não existe', ''],
    ['alcança todas as clínicas', 'alter role aplicacao bypassrls'],
    ['não consegue entrar', 'alter role aplicacao nologin'],
    ['não usa a tabela de fichas', 'revoke all on pacientes from aplicacao']
  ])('recusa quando a role da aplicação %s', async (_nome, sql) => {
    if (sql) await owner.query(sql);
    await expect(rodar('conferir', {}, undefined, sql ? {} : { roleAplicacao: 'nao_existe' })).rejects.toThrow('role da aplicacao');
    await expect(rodar('aplicar', {}, undefined, sql ? {} : { roleAplicacao: 'nao_existe' })).rejects.toThrow('role da aplicacao');
    expect(await aplicadas()).toHaveLength(1);
  });

  it.each(['select', 'insert', 'update', 'delete'])('sem %s nas tabelas novas: nada fica aplicado, e depois de corrigir a repetição aplica (R4-794-08)', async (permissao) => {
    await owner.query(`alter default privileges for role dona in schema public revoke ${permissao} on tables from aplicacao`);
    await expect(rodar('aplicar')).rejects.toThrow('permissao');
    expect(await aplicadas()).toHaveLength(1);
    expect(await antigos()).toBe(1);
    expect(saida.join('\n')).toMatch(/Nenhuma das seis ficou aplicada/);
    await owner.query(`alter default privileges for role dona in schema public grant ${permissao} on tables to aplicacao`);
    await rodar('aplicar');
    expect(await aplicadas()).toHaveLength(7);
  });

  it('repetir com as seis aplicadas confere de novo e não repete nada (R4-794-08)', async () => {
    await rodar('aplicar');
    const antes = (await owner.query("select xmin::text x, name from migrations order by id")).rows;
    for (const modo of ['conferir', 'aplicar'] as const) {
      saida.length = 0;
      // A aplicação já pode estar no ar: aqui nada é alterado.
      const app = await cliente('aplicacao');
      try { await rodar(modo); } finally { await app.end(); }
      expect(saida.join('\n')).toMatch(/As seis ja estavam aplicadas/);
      expect(saida.join('\n')).not.toMatch(/foram aplicadas|pode aplicar/);
    }
    expect((await owner.query("select xmin::text x, name from migrations order by id")).rows).toEqual(antes);
    await owner.query('revoke insert on registros_financeiros from aplicacao');
    await expect(rodar('conferir')).rejects.toThrow('permissao');
    await owner.query('grant insert on registros_financeiros to aplicacao');
    await nova();
    await expect(rodar('conferir')).rejects.toThrow('rotulo');
    expect(await antigos()).toBe(1);
  });

  it('resposta perdida depois de confirmar: avisa, e a repetição mostra que entraram (R4-794-08)', async () => {
    const espia = aoConfirmar(async (confirmar) => {
      await confirmar();
      await owner.query("select pg_terminate_backend(pid) from pg_stat_activity where usename = 'dona'");
      throw new Error('conexao perdida');
    });
    try { await expect(rodar('aplicar')).rejects.toThrow('Nao se sabe'); } finally { espia.mockRestore(); }
    expect(saida.join('\n')).not.toMatch(/Nenhuma das seis|foram aplicadas/);
    expect(await aplicadas()).toHaveLength(7);
    await rodar('aplicar');
    expect(saida.join('\n')).toMatch(/As seis ja estavam aplicadas/);
  });

  it('conexão perdida antes de confirmar: avisa, e a repetição mostra que não entraram', async () => {
    const espia = aoConfirmar(async () => {
      await owner.query("select pg_terminate_backend(pid) from pg_stat_activity where usename = 'dona'");
      throw new Error('conexao perdida');
    });
    try { await expect(rodar('aplicar')).rejects.toThrow('Nao se sabe'); } finally { espia.mockRestore(); }
    expect(await aplicadas()).toHaveLength(1);
    await rodar('aplicar');
    expect(await aplicadas()).toHaveLength(7);
  });

  it('aplicar ainda aberto antes de confirmar: conferir não aprova, e depois mostra que as seis entraram (R4-794-32)', async () => {
    const espia = aoConfirmar(async (confirmar) => {
      // Sem nenhum serviço da aplicação no ar: só a sessão administrativa pode gravar.
      saida.length = 0;
      await expect(rodar('conferir')).rejects.toThrow('sessao conectada');
      expect(saida.join('\n')).toMatch(/pendentes: 1093, 1094/);
      await confirmar();
    });
    try { await rodar('aplicar'); } finally { espia.mockRestore(); }
    saida.length = 0;
    await rodar('conferir');
    expect(saida.join('\n')).toMatch(/pendentes: nenhuma/);
    expect(await aplicadas()).toHaveLength(7);
  });

  it('estado: diz 1092 ou 1099 sem mudar nada, e o rótulo antigo não esconde a 1099 (R4-794-35)', async () => {
    await rodar('estado');
    expect(saida.at(-1)).toBe('Estado do banco: 1092. Nenhuma das seis entrou.');
    expect(await aplicadas()).toHaveLength(1);
    expect(await antigos()).toBe(1);

    await rodar('aplicar');
    saida.length = 0;
    await rodar('estado');
    expect(saida.at(-1)).toBe('Estado do banco: 1099. As seis entraram. Fichas com o rotulo antigo: 0.');

    await nova();
    await expect(rodar('conferir')).rejects.toThrow('rotulo');
    saida.length = 0;
    await rodar('estado');
    expect(saida.at(-1)).toBe('Estado do banco: 1099. As seis entraram. Fichas com o rotulo antigo: 1.');
    expect(await antigos()).toBe(1);
  });

  it('estado: não aceita outra lista de pendentes', async () => {
    await owner.query("insert into migrations(timestamp, name) values (1720000001096, 'RegistrosFinanceiros1720000001096')");
    await expect(rodar('estado')).rejects.toThrow('pendentes');
    expect(saida.join('\n')).not.toMatch(/Estado do banco/);
  });

  /** O PostgreSQL procura primeiro no esquema com o nome da role. Ele ganha cópias das tabelas, na versão pedida. */
  const outroEsquema = async (versao: '1092' | '1099', esquema = 'dona') => {
    await owner.query(`create schema ${esquema} authorization dona; set role dona;
      create table ${esquema}.migrations (like public.migrations including all);
      create table ${esquema}.pacientes (like public.pacientes including all); reset role;`);
    await owner.query(`insert into ${esquema}.migrations(id, timestamp, name) select * from public.migrations where timestamp = 1720000001092`);
    if (versao === '1099') {
      for (const [i, { name }] of migrations.entries()) await owner.query(`insert into ${esquema}.migrations(id, timestamp, name) values ($1, $2, $3)`, [90 + i, name.slice(-13), name]);
    }
    await owner.query(`insert into ${esquema}.pacientes(id, tenant_id, status_ciclo_vida, legal_basis) values ($1, $2, 'RETENTION_HELD', $3)`, [randomUUID(), tenant, ANTIGO]);
  };

  it.each([['1092', '1099'], ['1099', '1092']] as const)('public na %s e outro esquema na %s: nenhum modo aprova nem grava (R4-794-42)', async (versao, outra) => {
    if (versao === '1099') { await rodar('aplicar'); await nova(); }
    await outroEsquema(outra);
    const antes = await aplicadas();
    saida.length = 0;
    for (const modo of ['estado', 'conferir', 'aplicar', 'rotulo'] as const) await expect(rodar(modo)).rejects.toThrow('outro esquema');
    expect(saida).toEqual([]);
    expect(await aplicadas()).toEqual(antes);
    expect(await antigos()).toBe(1);
    expect((await owner.query('select legal_basis from dona.pacientes')).rows).toEqual([{ legal_basis: ANTIGO }]);
  });

  it('tabela repetida só para a aplicação, ou como visão: também para (R4-794-42)', async () => {
    await owner.query('create schema aplicacao authorization aplicacao; create table aplicacao.agenda_consultas(id int)');
    await expect(rodar('estado')).rejects.toThrow('outro esquema');
    await owner.query('drop table aplicacao.agenda_consultas; create view aplicacao.agenda_consultas as select 1 as id');
    await expect(rodar('estado')).rejects.toThrow('outro esquema');
    // Esquema de extensão ou do provedor, com nomes próprios, não atrapalha.
    await owner.query('drop view aplicacao.agenda_consultas; create table aplicacao.outra_coisa(id int)');
    await rodar('estado');
  });

  it.each([
    ['pelo nome da role', 'create schema dona authorization dona'],
    ['pela configuração da role', 'create schema outro authorization dona; alter role dona set search_path = outro, public'],
    ['pela configuração do banco', 'create schema outro authorization dona; alter database atualizacao_test set search_path = outro, public']
  ])('outro esquema na frente %s: tudo é criado em public (R4-794-42)', async (_nome, sql) => {
    await owner.query(sql);
    await rodar('aplicar');
    await nova();
    for (const modo of ['rotulo', 'conferir', 'estado'] as const) await rodar(modo);
    expect(saida.at(-1)).toBe('Estado do banco: 1099. As seis entraram. Fichas com o rotulo antigo: 0.');
    expect(await aplicadas()).toHaveLength(7);
    const { rows } = await owner.query(`select count(*)::int n from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname in ('dona', 'outro')`);
    expect(rows).toEqual([{ n: 0 }]);
  });

  it('a lista de nomes novos é a do que as seis criam (R4-794-44)', async () => {
    const nomes = async () => (await owner.query(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm', 'f', 'S')`)).rows.map((r) => r.relname);
    const antes = await nomes();
    await rodar('aplicar');
    expect((await nomes()).filter((nome) => !antes.includes(nome)).sort()).toEqual([...NOVAS].sort());
  });

  it.each([
    ['tabela', 'create table arquivo.registros_financeiros(id int)'],
    ['visão', 'create view arquivo.agenda_remocoes_google as select 1 as id'],
    ['sequência', 'create sequence arquivo.google_observacoes_seq']
  ])('nome que vai nascer já usado em outro esquema, por %s: nada é aplicado, e a 1092 continua provada (R4-794-44)', async (_nome, sql) => {
    await owner.query(`create schema arquivo; ${sql}`);
    for (const modo of ['conferir', 'aplicar'] as const) await expect(rodar(modo)).rejects.toThrow('outro esquema');
    expect(saida.join('\n')).not.toMatch(/aprovada|foram aplicadas/);
    expect(await aplicadas()).toHaveLength(1);
    expect(await antigos()).toBe(1);
    await rodar('estado');
    expect(saida.at(-1)).toMatch(/^Estado do banco: 1092/);
  });

  /** Muda o banco no meio da transação do lote, logo depois da última migration. */
  const duranteOLote = (acao: (q: { query: (sql: string) => Promise<unknown> }) => Promise<unknown>) => {
    const ultima = migrations.at(-1)!;
    const original = ultima.prototype.up;
    return jest.spyOn(ultima.prototype, 'up').mockImplementation(async function (this: unknown, q: unknown) {
      await original.call(this, q);
      await acao(q as never);
    } as never);
  };

  it('homônimo que aparece durante o lote: a conferência de antes do COMMIT desfaz as seis (R4-794-44)', async () => {
    await owner.query('create schema arquivo authorization dona');
    const espia = duranteOLote((q) => q.query('create table arquivo.registros_financeiros(id int)'));
    try { await expect(rodar('aplicar')).rejects.toThrow('outro esquema'); } finally { espia.mockRestore(); }
    expect(saida.join('\n')).toMatch(/Nenhuma das seis ficou aplicada/);
    expect(await aplicadas()).toHaveLength(1);
    await rodar('aplicar');
    expect(await aplicadas()).toHaveLength(7);
  });

  /** Ficha com um registro em cada tabela protegida. */
  const comHistorico = async (situacao: string) => {
    const id = randomUUID();
    await owner.query('insert into pacientes(id, tenant_id, status_ciclo_vida) values ($1, $2, $3)', [id, tenant, situacao]);
    for (const tabela of ['prioridades_acompanhamento_historico', 'paciente_badges']) await owner.query(`insert into ${tabela}(tenant_id, paciente_id) values ($1, $2)`, [tenant, id]);
    return id;
  };

  it('depois do lote, a aplicação apaga o histórico só da ficha eliminada (R4-794-45)', async () => {
    const [eliminada, ativa] = [await comHistorico('DELETED'), await comHistorico('ACTIVE')];
    await rodar('aplicar');
    const app = await cliente('aplicacao');
    try {
      await app.query("select set_config('app.tenant_id', $1, false)", [tenant]);
      for (const tabela of ['prioridades_acompanhamento_historico', 'paciente_badges']) {
        expect((await app.query(`delete from ${tabela} where paciente_id = $1`, [eliminada])).rowCount).toBe(1);
        await expect(app.query(`delete from ${tabela} where paciente_id = $1`, [ativa])).rejects.toThrow();
      }
    } finally { await app.end(); }
  });

  const TIRAR = `drop trigger trg_prioridades_acompanhamento_historico_append_only on prioridades_acompanhamento_historico;
    drop trigger trg_prioridades_acompanhamento_historico_sem_truncate on prioridades_acompanhamento_historico; drop trigger trg_conquista317_snapshot on paciente_badges;`;
  it.each([
    ['presos às funções de outro esquema', `${TIRAR} create schema legado; ${FUNCOES('legado')} ${GATILHOS('legado')}`],
    ['ausentes', TIRAR],
    ['com um desligado', 'alter table paciente_badges disable trigger trg_conquista317_snapshot'],
    ['com um que só vê a alteração', `drop trigger trg_conquista317_snapshot on paciente_badges;
      create trigger trg_conquista317_snapshot before update on paciente_badges for each row execute function proteger_snapshot_conquista317()`],
    ['com um que só vale para parte das linhas', `drop trigger trg_conquista317_snapshot on paciente_badges; create trigger trg_conquista317_snapshot
      before update or delete on paciente_badges for each row when (old.modelo_versao = 1) execute function proteger_snapshot_conquista317()`],
    ['com um a mais, de outro esquema', `create schema legado; ${FUNCOES('legado')}
      create trigger outro before delete on paciente_badges for each row execute function legado.proteger_snapshot_conquista317()`]
  ])('gatilhos do histórico %s: nada é aplicado, e a 1092 continua provada (R4-794-45)', async (_nome, sql) => {
    await owner.query(sql);
    for (const modo of ['conferir', 'aplicar'] as const) await expect(rodar(modo)).rejects.toThrow('gatilhos');
    expect(await aplicadas()).toHaveLength(1);
    await rodar('estado');
    expect(saida.at(-1)).toMatch(/^Estado do banco: 1092/);
  });

  it('gatilho trocado durante o lote, ou já na 1099: não passa (R4-794-45)', async () => {
    await owner.query(`create schema legado authorization dona; set role dona; ${FUNCOES('legado')} reset role`);
    const trocar = `drop trigger trg_conquista317_snapshot on public.paciente_badges;
      create trigger trg_conquista317_snapshot before update or delete on public.paciente_badges for each row execute function legado.proteger_snapshot_conquista317()`;
    const espia = duranteOLote((q) => q.query(trocar));
    try { await expect(rodar('aplicar')).rejects.toThrow('gatilhos'); } finally { espia.mockRestore(); }
    expect(await aplicadas()).toHaveLength(1);
    await rodar('aplicar');
    await owner.query(trocar);
    await expect(rodar('conferir')).rejects.toThrow('gatilhos');
  });

  it('gatilho de extensão em tabela de public não atrapalha (R4-794-45)', async () => {
    await owner.query(`create schema ext; create extension if not exists plpgsql; create function ext.da_extensao() returns trigger language plpgsql as $f$ begin return new; end; $f$;
      alter extension plpgsql add function ext.da_extensao(); create trigger da_extensao before insert on pacientes for each row execute function ext.da_extensao()`);
    await rodar('aplicar');
    expect(await aplicadas()).toHaveLength(7);
  });

  it('para se a conexão não ficar presa ao public (R4-794-42)', async () => {
    await owner.query('create schema dona authorization dona');
    const conectar = DataSource.prototype.initialize;
    const espia = jest.spyOn(DataSource.prototype, 'initialize').mockImplementation(function (this: DataSource) {
      const { extra } = this.options as unknown as { extra: { options: string } };
      extra.options = extra.options.replace('-c search_path=public', '');
      return conectar.call(this);
    });
    try {
      for (const modo of ['estado', 'conferir', 'aplicar', 'rotulo'] as const) await expect(rodar(modo)).rejects.toThrow('esquema public');
    } finally { espia.mockRestore(); }
    expect(await aplicadas()).toHaveLength(1);
  });

  it.each([
    ['1092', 1100], ['1092', 1095], ['1099', 1100], ['1099', 1095]
  ])('na %s, com uma migration que esta versão não conhece (%d): nenhum modo aprova (R4-794-38)', async (versao, numero) => {
    if (versao === '1099') await rodar('aplicar');
    await owner.query('insert into migrations(timestamp, name) values ($1, $2)', [`172000000${numero}`, `Outra172000000${numero}`]);
    const antes = await aplicadas();
    saida.length = 0;
    for (const modo of ['estado', 'conferir', 'aplicar', 'rotulo'] as const) await expect(rodar(modo)).rejects.toThrow(`nao conhece: ${numero}`);
    expect(saida.join('\n')).not.toMatch(/Estado do banco|conferidos|aprovada/);
    expect(await aplicadas()).toEqual(antes);
  });

  it.each([
    ['só apaga', 'grant delete on pacientes to outra'],
    ['só lê', 'grant select on pacientes to outra'],
    ['não tem acesso às fichas', '']
  ])('estado: não responde com outra pessoa conectada, mesmo que ela %s (R4-794-39)', async (_nome, sql) => {
    await rodar('aplicar');
    await owner.query(`create role outra login password 'sintetica'; ${sql}`);
    saida.length = 0;
    const outra = await cliente('outra');
    try {
      for (const modo of ['estado', 'conferir'] as const) await expect(rodar(modo)).rejects.toThrow('sessao conectada');
    } finally { await outra.end(); }
    expect(saida.join('\n')).not.toMatch(/Estado do banco|conferidos/);
    await rodar('estado');
  });

  it('delete com trava nas fichas: o dano existe, e estado não responde (R4-794-39)', async () => {
    await rodar('aplicar');
    await owner.query("create role outra login password 'sintetica'; grant delete on pacientes to outra");
    const [outra, app] = [await cliente('outra'), await cliente('aplicacao')];
    try {
      await outra.query('begin; lock table pacientes in share row exclusive mode');
      await app.query("set lock_timeout = '300ms'");
      await expect(app.query('update pacientes set legal_basis = legal_basis')).rejects.toMatchObject({ code: '55P03' });
      await app.end();
      await expect(rodar('estado')).rejects.toThrow('sessao conectada');
    } finally { await outra.end(); await app.end().catch(() => undefined); }
  });

  it.each([
    ['da aplicação', 'aplicacao', 'pacientes'],
    ['de superusuário', 'owner', 'pacientes'],
    ['de superusuário, em outra tabela', 'owner', 'agenda_consultas']
  ])('na 1099, trava %s aberta à mão: nada é aprovado (R4-794-40)', async (_nome, login, tabela) => {
    await rodar('aplicar');
    const manual = login === 'owner' ? new Client({ ...conn, user: 'owner', password: 'owner-synthetic' }) : await cliente(login);
    if (login === 'owner') await manual.connect();
    saida.length = 0;
    try {
      await manual.query(`begin; lock table ${tabela} in share row exclusive mode`);
      for (const modo of ['conferir', 'rotulo'] as const) await expect(rodar(modo)).rejects.toThrow('trava');
      await expect(rodar('estado')).rejects.toThrow(login === 'owner' ? 'trava' : 'sessao conectada');
      expect(saida.join('\n')).not.toMatch(/Estado do banco|conferidos/);
      await manual.query('rollback');
      // Conectada, mas sem trava: a aplicação no ar é assim.
      await rodar('conferir');
    } finally { await manual.end(); }
  });

  it.each(['1092', '1099'])('estado: não responde na %s enquanto a aplicação está conectada', async (versao) => {
    if (versao === '1099') await rodar('aplicar');
    saida.length = 0;
    const app = await cliente('aplicacao');
    try { await expect(rodar('estado')).rejects.toThrow('sessao conectada'); } finally { await app.end(); }
    expect(saida).toEqual([]);
  });

  it('estado: a lista é lida depois de provar que não há outra sessão (R4-794-32)', async () => {
    const criar = DataSource.prototype.createQueryRunner;
    const espia = jest.spyOn(DataSource.prototype, 'createQueryRunner').mockImplementation(function (this: DataSource, ...args) {
      const q = criar.apply(this, args);
      const consultar = q.query.bind(q) as (...a: unknown[]) => Promise<unknown>;
      // O efeito de um `aplicar` anterior que confirma e sai no instante em que as sessões vão ser contadas.
      q.query = (async (sql: string, ...resto: unknown[]) => {
        if (sql.includes('pg_stat_activity')) {
          for (const { name } of migrations) await owner.query('insert into migrations(timestamp, name) values ($1, $2)', [name.slice(-13), name]);
        }
        return consultar(sql, ...resto);
      }) as never;
      return q;
    });
    try { await rodar('estado'); } finally { espia.mockRestore(); }
    expect(saida.at(-1)).toMatch(/^Estado do banco: 1099/);
  });

  it('rotulo ainda aberto na 1099: nada é aprovado enquanto ele trava as fichas (R4-794-36)', async () => {
    await rodar('aplicar');
    const espia = aoConfirmar(async (confirmar) => {
      // O dano: com a trava aberta, a aplicação não consegue gravar.
      const app = await cliente('aplicacao');
      try {
        await app.query("set lock_timeout = '300ms'");
        await app.query("select set_config('app.tenant_id', $1, false)", [tenant]);
        await expect(app.query('update pacientes set legal_basis = legal_basis')).rejects.toMatchObject({ code: '55P03' });
      } finally { await app.end(); }
      saida.length = 0;
      for (const modo of ['estado', 'conferir', 'aplicar', 'rotulo'] as const) await expect(rodar(modo)).rejects.toThrow('sessao');
      expect(saida.join('\n')).not.toMatch(/Estado do banco|conferidos/);
      await confirmar();
    });
    try { await rodar('rotulo'); } finally { espia.mockRestore(); }
    for (const modo of ['conferir', 'estado'] as const) await rodar(modo);
    expect(saida.at(-1)).toMatch(/^Estado do banco: 1099/);
  });

  it('aplicar ainda aberto: estado não responde (R4-794-32)', async () => {
    const espia = aoConfirmar(async (confirmar) => {
      saida.length = 0;
      await expect(rodar('estado')).rejects.toThrow('sessao conectada');
      expect(saida).toEqual([]);
      await confirmar();
    });
    try { await rodar('aplicar'); } finally { espia.mockRestore(); }
    await rodar('estado');
    expect(saida.at(-1)).toMatch(/^Estado do banco: 1099/);
  });

  it('a sessão administrativa abandonada termina sozinha', async () => {
    const conectar = DataSource.prototype.initialize;
    let opcoes = '';
    const espia = jest.spyOn(DataSource.prototype, 'initialize').mockImplementation(function (this: DataSource) {
      opcoes = (this.options as unknown as { extra: { options: string } }).extra.options;
      return conectar.call(this);
    });
    try { await rodar('conferir'); } finally { espia.mockRestore(); }
    const c = new Client({ ...conn, user: 'dona', password: 'sintetica', options: opcoes });
    await c.connect();
    try {
      const { rows } = await c.query(`select current_setting('idle_in_transaction_session_timeout') as transacao,
        current_setting('idle_session_timeout') as parada, current_setting('statement_timeout') as comando`);
      expect(rows).toEqual([{ transacao: '1min', parada: '1min', comando: '5min' }]);
    } finally { await c.end(); }
  });

  it('falha depois de confirmar com a conexão viva: diz que as seis ficaram', async () => {
    const espia = aoConfirmar(async (confirmar) => {
      await confirmar();
      throw new Error('falha tardia');
    });
    try { await expect(rodar('aplicar')).rejects.toThrow('Repita'); } finally { espia.mockRestore(); }
    expect(saida.join('\n')).toMatch(/As seis ficaram aplicadas/);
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
