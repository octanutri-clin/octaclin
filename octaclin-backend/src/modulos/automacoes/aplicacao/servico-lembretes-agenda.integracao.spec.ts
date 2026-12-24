import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { ServicoLembretesAgenda } from './servico-lembretes-agenda';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;

/** A consulta pode mudar enquanto o lembrete sai. Schema real, role de runtime sob RLS e só dados sintéticos. */
suite('Lembrete de consulta que muda durante o envio (PostgreSQL descartável)', () => {
  const envAntes = { ...process.env };
  const agora = new Date('2026-07-22T12:00:00.000Z');
  let container: StartedTestContainer, owner: DataSource, runtime: DataSource;
  let tenantId: string, pacienteId: string;
  const um = async (sql: string, parametros: unknown[] = []) => (await owner.query(sql, parametros))[0];

  beforeAll(async () => {
    for (const nome of ['DATABASE_URL', 'BANCO_HOST', 'BANCO_PORTA', 'BANCO_USUARIO', 'BANCO_SENHA', 'BANCO_NOME', 'BANCO_SSL', 'BANCO_EXECUTAR_MIGRACOES']) delete process.env[nome];
    container = await new GenericContainer('timescale/timescaledb-ha:pg15')
      .withEnvironment({ POSTGRES_USER: 'octaclin', POSTGRES_PASSWORD: 'octaclin_testcontainers', POSTGRES_DB: 'lembretes_sintetica' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections', 2)).start();
    const opcoes = {
      ...criarOpcoesTypeOrm(), type: 'postgres', host: container.getHost(), port: container.getMappedPort(5432),
      username: 'octaclin', password: 'octaclin_testcontainers', database: 'lembretes_sintetica', ssl: false,
      synchronize: false, logging: false, migrationsRun: false
    } as DataSourceOptions;
    owner = await new DataSource(opcoes).initialize();
    await owner.runMigrations();
    await owner.query(`create role lembretes_runtime with login password 'lembretes_sintetica' nosuperuser nocreatedb nocreaterole nobypassrls;
      grant usage on schema public to lembretes_runtime; grant select,insert,update,delete on all tables in schema public to lembretes_runtime;`);
    runtime = await new DataSource({ ...opcoes, username: 'lembretes_runtime', password: 'lembretes_sintetica' } as DataSourceOptions).initialize();
    tenantId = (await um(`insert into tenants(nome,slug) values('Clinica sintetica',$1) returning id`, [randomUUID()])).id;
    const usuarioId = (await um(`insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,$3,'sintetica','Professional') returning id`,
      [tenantId, randomUUID(), Buffer.from('email-sintetico')])).id;
    const profissionalId = (await um('insert into profissionais(tenant_id,usuario_id,nome_criptografado) values($1,$2,$3) returning id',
      [tenantId, usuarioId, Buffer.from('profissional-sintetico')])).id;
    pacienteId = (await um('insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado) values($1,$2,$3) returning id',
      [tenantId, profissionalId, Buffer.from('paciente-sintetico')])).id;
  }, 180_000);

  afterAll(async () => {
    try { await runtime?.destroy(); } finally {
      try { await owner?.destroy(); } finally { await container?.stop(); process.env = envAntes; }
    }
  });

  /** `durante` roda no meio do envio: depois da leitura da consulta e antes do registro do lembrete. */
  async function lembrar(durante: (consultaId: string) => Promise<unknown>): Promise<string> {
    await owner.query('delete from agenda_consultas');
    const consultaId = (await um(`insert into agenda_consultas(tenant_id,paciente_id,titulo,inicio_em,fim_em,status,payload)
      values($1,$2,'Consulta sintetica','2026-07-23T12:00:00Z','2026-07-23T13:00:00Z','agendada','{"emailContato":"paciente@exemplo.test"}') returning id`,
    [tenantId, pacienteId])).id as string;
    const comunicacoes = {
      listarCanais: async () => [{ id: 'canal-email', tipo: 'email', ativo: true }],
      listarTemplates: async () => [{ id: 'template', canal: 'email', aprovado: true, conteudo: { evento: 'agenda.consulta.lembrete' } }],
      dispararMensagemSistema: async () => { await durante(consultaId); return { id: 'mensagem-sintetica' }; },
      publicarEventoNotificacao: async () => undefined
    };
    const resultado = await new ServicoLembretesAgenda(new ExecutorTenant(runtime), comunicacoes as never, new CriptografiaDadosSensiveis())
      .processarLembretesConsulta(tenantId, agora);
    expect(resultado).toMatchObject({ consultasAvaliadas: 1, lembretesProcessados: 1 });
    return consultaId;
  }

  it('cancelamento, remarcação e histórico gravados durante o envio continuam valendo', async () => {
    const id = await lembrar((consultaId) => owner.query(`update agenda_consultas set status='cancelada', inicio_em='2026-08-01T12:00:00Z', fim_em='2026-08-01T13:00:00Z',
      payload = payload || '{"historico":[{"acao":"cancelada"}]}', notificacoes = '{"cancelamento":{"status":"pendente"}}' where id=$1`, [consultaId]));
    expect(await um('select status, inicio_em, payload, notificacoes from agenda_consultas where id=$1', [id])).toEqual({
      status: 'cancelada',
      inicio_em: new Date('2026-08-01T12:00:00.000Z'),
      payload: {
        emailContato: 'paciente@exemplo.test',
        historico: [{ acao: 'cancelada' }],
        automacoes: [{ tipo: 'agenda.consulta.lembrete', status: 'processado', processadoEm: agora.toISOString() }]
      },
      notificacoes: { cancelamento: { status: 'pendente' }, lembrete24h: expect.objectContaining({ status: 'processado' }) }
    });
  });

  it('consulta apagada durante o envio não volta', async () => {
    await lembrar((consultaId) => owner.query('delete from agenda_consultas where id=$1', [consultaId]));
    expect(await owner.query('select id from agenda_consultas')).toEqual([]);
  });
});
