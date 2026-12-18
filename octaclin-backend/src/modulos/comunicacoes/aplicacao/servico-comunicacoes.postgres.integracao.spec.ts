import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource, EntityManager } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { MensagemNotificacaoOrm } from '../infraestrutura/mensagem-notificacao.orm';
import { ServicoComunicacoes } from './servico-comunicacoes';

const executar = process.env.RLS_TESTCONTAINERS === 'true';
(executar ? describe : describe.skip)('Associação de WhatsApp em PostgreSQL descartável', () => {
  let container: StartedTestContainer;
  let owner: Client;
  let fonte: DataSource;
  let executor: ExecutorTenant;
  const tenantId = randomUUID();
  const outroTenantId = randomUUID();
  const pacienteA = randomUUID();
  const pacienteB = randomUUID();
  const usuario: UsuarioAutenticado = {
    tenantId, usuarioId: randomUUID(), papel: 'Collaborator', emailHash: 'sintetico', permissoes: []
  };
  const criptografia = new CriptografiaDadosSensiveis();

  beforeAll(async () => {
    container = await new GenericContainer('postgres:15-alpine')
      .withEnvironment({ POSTGRES_USER: 'owner', POSTGRES_PASSWORD: 'owner-synthetic', POSTGRES_DB: 'comunicacoes_test' })
      .withExposedPorts(5432)
      .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/i, 2))
      .start();
    const conexao = { host: container.getHost(), port: container.getMappedPort(5432), database: 'comunicacoes_test' };
    owner = new Client({ ...conexao, user: 'owner', password: 'owner-synthetic' });
    await owner.connect();
    await owner.query(`
      create table pacientes (
        id uuid primary key, tenant_id uuid not null, usuario_id uuid, profissional_responsavel_id uuid not null,
        nome_criptografado bytea not null, contato_criptografado bytea, busca_hashes text[] not null default '{}',
        perfil_filtros_hashes text[], data_nascimento date, referencia_externa varchar(180), status_adesao varchar(40),
        score_risco numeric(5,2), ultimo_checkin_em timestamptz, arquivado_em timestamptz,
        status_ciclo_vida varchar(30) not null default 'ACTIVE', deletion_requested_at timestamptz,
        retention_reason varchar(60), retention_until timestamptz, legal_basis varchar(60), deleted_at timestamptz,
        criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
        unique(tenant_id, id)
      );
      create table mensagens_notificacao (
        id uuid primary key, tenant_id uuid not null, paciente_id uuid, canal_id uuid, template_id uuid,
        status varchar(40) not null default 'pendente', categoria varchar(20) not null default 'administrativo',
        payload jsonb not null default '{}', conteudo_criptografado bytea, erro text, chave_idempotencia varchar(200),
        aviso_consulta_id uuid, chave_aviso_logico varchar(64), reenvio_explicito boolean not null default false,
        enviado_em timestamptz, tentativa_externa_em timestamptz, status_entrega_whatsapp varchar(20),
        status_entrega_atualizado_em timestamptz, criado_em timestamptz not null default now(),
        foreign key(tenant_id, paciente_id) references pacientes(tenant_id, id)
      );
      create role comunicacoes_runtime login password 'runtime-synthetic' nosuperuser nobypassrls;
      grant select, update on pacientes, mensagens_notificacao to comunicacoes_runtime;
    `);
    for (const tabela of ['pacientes', 'mensagens_notificacao']) {
      await owner.query(`alter table ${tabela} enable row level security;
        alter table ${tabela} force row level security;
        create policy tenant_ficha on ${tabela} using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);`);
    }
    await owner.query(`insert into pacientes(id, tenant_id, profissional_responsavel_id, nome_criptografado)
      values ($1,$3,$4,$5), ($2,$3,$4,$5)`,
      [pacienteA, pacienteB, tenantId, randomUUID(), criptografia.criptografar('Ficha sintética')]);
    fonte = new DataSource({
      type: 'postgres', ...conexao, username: 'comunicacoes_runtime', password: 'runtime-synthetic',
      entities: [PacienteOrm, MensagemNotificacaoOrm], synchronize: false, logging: false,
      extra: { max: 2, statement_timeout: 5000 }
    });
    await fonte.initialize();
    executor = new ExecutorTenant(fonte);
  }, 60000);

  afterAll(async () => {
    if (fonte?.isInitialized) await fonte.destroy();
    await owner?.end();
    await container?.stop();
  }, 30000);

  async function inserirMensagem(tenant: string, contato: string, pacienteId: string | null = null) {
    const id = randomUUID();
    await owner.query('insert into mensagens_notificacao(id, tenant_id, paciente_id, payload) values ($1,$2,$3,$4)',
      [id, tenant, pacienteId, { origem: 'whatsapp', remetente: contato }]);
    return id;
  }

  function servico(aposReleitura?: () => Promise<void>) {
    if (!aposReleitura) return new ServicoComunicacoes(executor, {} as never, criptografia);
    const executorInstrumentado = {
      executar: <T>(tenant: string, operacao: (gerenciador: EntityManager) => Promise<T>) =>
        executor.executar(tenant, async gerenciador => {
          const repo = gerenciador.getRepository(MensagemNotificacaoOrm);
          const find = repo.find.bind(repo);
          let leituras = 0;
          jest.spyOn(repo, 'find').mockImplementation(async opcoes => {
            const valores = await find(opcoes);
            if (++leituras === 2) await aposReleitura();
            return valores;
          });
          return operacao(gerenciador);
        })
    };
    return new ServicoComunicacoes(executorInstrumentado as ExecutorTenant, {} as never, criptografia);
  }

  it('mantém o vínculo confirmado por outra associação e retorna a contagem real', async () => {
    const contato = '00000000001';
    const ids = [await inserirMensagem(tenantId, contato), await inserirMensagem(tenantId, contato)];
    const alheia = await inserirMensagem(outroTenantId, contato);
    const primeira = servico(async () => {
      await expect(servico().associarContatoWhatsapp(tenantId, { pacienteId: pacienteB, contato }, usuario))
        .resolves.toMatchObject({ mensagensAtualizadas: 2 });
    });
    await expect(primeira.associarContatoWhatsapp(tenantId, { pacienteId: pacienteA, contato }, usuario)).resolves.toEqual({
      pacienteId: pacienteA, contato, mensagensAtualizadas: 0, contatoPacienteAtualizado: false
    });
    const { rows } = await owner.query('select id, paciente_id from mensagens_notificacao where id = any($1::uuid[])',
      [[...ids, alheia]]);
    expect(rows).toHaveLength(3);
    expect(rows).toEqual(expect.arrayContaining([
      ...ids.map(id => ({ id, paciente_id: pacienteB })),
      { id: alheia, paciente_id: null }
    ]));
  }, 15000);

  it('mantém o status da fila e os metadados de entrega gravados depois da releitura', async () => {
    const contato = '00000000002';
    const id = await inserirMensagem(tenantId, contato, pacienteA);
    const entrega = { status: 'delivered', recipientId: contato };
    const registro = servico(async () => {
      await executor.executar(tenantId, async gerenciador => {
        await gerenciador.getRepository(MensagemNotificacaoOrm).update({ tenantId, id }, {
          status: 'enviado',
          statusEntregaWhatsapp: 'delivered',
          payload: { origem: 'whatsapp', remetente: contato, ultimoStatusMeta: entrega }
        });
      });
    });
    await expect(registro.associarContatoWhatsapp(tenantId, { pacienteId: pacienteB, contato }, usuario))
      .resolves.toMatchObject({ mensagensAtualizadas: 1 });
    const { rows } = await owner.query('select paciente_id, status, status_entrega_whatsapp, payload from mensagens_notificacao where id = $1', [id]);
    expect(rows).toEqual([{
      paciente_id: pacienteB,
      status: 'enviado',
      status_entrega_whatsapp: 'delivered',
      payload: {
        origem: 'whatsapp', remetente: contato, ultimoStatusMeta: entrega, contatoAssociadoManualmente: true,
        contatoAssociadoEm: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
      }
    }]);
  }, 15000);
});
