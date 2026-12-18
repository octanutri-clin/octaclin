import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource, EntityManager } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { MensagemNotificacaoOrm } from '../infraestrutura/mensagem-notificacao.orm';
import { ControladorComunicacoes } from '../apresentacao/controlador-comunicacoes';
import * as configuracaoRedis from './configuracao-redis';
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
      create table profissionais (
        id uuid primary key, tenant_id uuid not null, usuario_id uuid not null, arquivado_em timestamptz,
        unique(tenant_id, usuario_id)
      );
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
      grant select on profissionais to comunicacoes_runtime;
      grant select, update on pacientes, mensagens_notificacao to comunicacoes_runtime;
    `);
    for (const tabela of ['profissionais', 'pacientes', 'mensagens_notificacao']) {
      await owner.query(`alter table ${tabela} enable row level security;
        alter table ${tabela} force row level security;
        create policy tenant_ficha on ${tabela} using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);`);
    }
    await owner.query(`insert into pacientes(id, tenant_id, profissional_responsavel_id, nome_criptografado)
      values ($1,$3,$4,$5), ($2,$3,$4,$5)`,
      [pacienteA, pacienteB, tenantId, randomUUID(), criptografia.criptografar('Ficha sintética')]);
    fonte = new DataSource({
      type: 'postgres', ...conexao, username: 'comunicacoes_runtime', password: 'runtime-synthetic',
      entities: [PacienteOrm, MensagemNotificacaoOrm, ProfissionalOrm], synchronize: false, logging: false,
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

  async function inserirMensagem(tenant: string, contato: string, pacienteId: string | null = null, chave?: string) {
    const id = randomUUID();
    await owner.query('insert into mensagens_notificacao(id, tenant_id, paciente_id, payload, chave_idempotencia) values ($1,$2,$3,$4,$5)',
      [id, tenant, pacienteId, { origem: 'whatsapp', remetente: contato }, chave]);
    return id;
  }

  async function inserirFicha(profissionalId: string, estado = 'ACTIVE') {
    const id = randomUUID();
    await owner.query(`insert into pacientes(id, tenant_id, profissional_responsavel_id, nome_criptografado, status_ciclo_vida)
      values ($1,$2,$3,$4,$5)`, [id, tenantId, profissionalId, criptografia.criptografar('Ficha sintética'), estado]);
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

  it('só associa mensagens que ainda correspondem ao contato depois de uma atualização de entrega', async () => {
    const contato = '00000000005';
    const soRecipientId = await inserirMensagem(tenantId, contato);
    const comRemetente = await inserirMensagem(tenantId, contato);
    await owner.query('update mensagens_notificacao set payload = $1 where id = $2',
      [{ origem: 'whatsapp', ultimoStatusMeta: { recipientId: contato } }, soRecipientId]);
    const atualizarEntrega = async () => {
      await owner.query(`update mensagens_notificacao
        set payload = jsonb_set(payload, '{ultimoStatusMeta}', '{"status":"delivered"}')
        where id = any($1::uuid[])`, [[soRecipientId, comRemetente]]);
    };

    await expect(servico(atualizarEntrega).associarContatoWhatsapp(tenantId, { pacienteId: pacienteA, contato }, usuario))
      .resolves.toMatchObject({ mensagensAtualizadas: 1 });
    const { rows } = await owner.query('select id, paciente_id, payload from mensagens_notificacao where id = any($1::uuid[])',
      [[soRecipientId, comRemetente]]);
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(expect.arrayContaining([
      { id: soRecipientId, paciente_id: null, payload: { origem: 'whatsapp', ultimoStatusMeta: { status: 'delivered' } } },
      { id: comRemetente, paciente_id: pacienteA, payload: expect.objectContaining({
        remetente: contato, ultimoStatusMeta: { status: 'delivered' }, contatoAssociadoManualmente: true
      }) }
    ]));
  }, 15000);

  it('repetição de disparo em ficha DELETION_PENDING responde e audita mesmo com a fila indisponível', async () => {
    const pacienteId = await inserirFicha(randomUUID(), 'DELETION_PENDING');
    const chaveIdempotencia = randomUUID();
    const id = await inserirMensagem(tenantId, '00000000003', pacienteId, chaveIdempotencia);
    const fila = {
      getJob: jest.fn(async () => { throw new Error('Fila indisponível na fixture'); }),
      add: jest.fn()
    };
    const redis = jest.spyOn(configuracaoRedis, 'redisConfigurado').mockReturnValue(true);
    const auditoria = { registrar: jest.fn(async () => undefined) };
    const controlador = new ControladorComunicacoes(
      new ServicoComunicacoes(executor, fila as never, criptografia), auditoria as never
    );
    try {
      await expect(controlador.dispararMensagem(usuario, { headers: {} } as never, {
        pacienteId, chaveIdempotencia, canalId: randomUUID(), templateId: randomUUID(), payload: {}
      })).resolves.toMatchObject({ id, pacienteId, status: 'pendente' });
    } finally {
      redis.mockRestore();
    }
    expect(fila.getJob).not.toHaveBeenCalled();
    expect(fila.add).not.toHaveBeenCalled();
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ recursoId: id }));
  }, 15000);

  it.each([false, true])('retorna a mensagem com Redis habilitado=%s enquanto outra transação mantém a linha travada', async redisAtivo => {
    const pacienteId = await inserirFicha(randomUUID());
    const mensagemId = await inserirMensagem(tenantId, '00000000006', pacienteId);
    const fila = { getJob: jest.fn(async () => ({ getState: async () => 'active' })), add: jest.fn() };
    const redis = jest.spyOn(configuracaoRedis, 'redisConfigurado').mockReturnValue(redisAtivo);
    const comunicacoes = new ServicoComunicacoes(executor, fila as never, criptografia);
    await owner.query('begin');
    try {
      await owner.query('select id from pacientes where id = $1 for update', [pacienteId]);
      await owner.query('select id from mensagens_notificacao where id = $1 for update', [mensagemId]);
      await expect(comunicacoes.concluirDisparoManual(tenantId, mensagemId, pacienteId, usuario))
        .resolves.toMatchObject({ id: mensagemId, pacienteId, status: 'pendente' });
    } finally {
      await owner.query('rollback');
      redis.mockRestore();
    }
    expect(fila.getJob).toHaveBeenCalledTimes(redisAtivo ? 1 : 0);
    expect(fila.add).not.toHaveBeenCalled();
  }, 15000);

  it('restringe a leitura do disparo e a listagem à carteira atual e às fichas legíveis', async () => {
    const titular: UsuarioAutenticado = { ...usuario, papel: 'Professional', usuarioId: randomUUID() };
    const profissional = randomUUID();
    const outroProfissional = randomUUID();
    await owner.query('insert into profissionais(id, tenant_id, usuario_id) values ($1,$3,$4), ($2,$3,$5)',
      [profissional, outroProfissional, tenantId, titular.usuarioId, randomUUID()]);
    const ativa = await inserirFicha(profissional);
    const pendente = await inserirFicha(profissional, 'DELETION_PENDING');
    const eliminada = await inserirFicha(profissional, 'DELETED');
    const contato = '00000000004';
    const idAtiva = await inserirMensagem(tenantId, contato, ativa);
    const idPendente = await inserirMensagem(tenantId, contato, pendente);
    await inserirMensagem(tenantId, contato, eliminada);
    await inserirMensagem(tenantId, contato);
    await inserirMensagem(outroTenantId, contato);
    const fila = {
      getJob: jest.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined)
        .mockResolvedValue({ getState: async () => 'waiting' }),
      add: jest.fn()
    };
    const comunicacoes = new ServicoComunicacoes(executor, fila as never, criptografia);
    const listarIds = async () => (await comunicacoes.listarMensagens(tenantId, titular)).map(mensagem => mensagem.id);
    expect(await listarIds()).toEqual([idPendente, idAtiva]);
    const redis = jest.spyOn(configuracaoRedis, 'redisConfigurado').mockReturnValue(true);
    try {
      await expect(comunicacoes.concluirDisparoManual(tenantId, idAtiva, ativa, titular))
        .resolves.toMatchObject({ id: idAtiva, pacienteId: ativa });
      expect(fila.add).toHaveBeenCalledTimes(1);
      await expect(comunicacoes.concluirDisparoManual(tenantId, idAtiva, pendente, titular))
        .rejects.toMatchObject({ status: 404, message: 'Paciente nao encontrado.' });
      await owner.query('update pacientes set profissional_responsavel_id = $1 where id = $2', [outroProfissional, ativa]);
      await expect(comunicacoes.concluirDisparoManual(tenantId, idAtiva, ativa, titular))
        .rejects.toMatchObject({ status: 404, message: 'Paciente nao encontrado.' });
      expect(fila.add).toHaveBeenCalledTimes(1);
    } finally {
      redis.mockRestore();
    }
    expect(await listarIds()).toEqual([idPendente]);
    await owner.query('update profissionais set arquivado_em = now() where id = $1', [profissional]);
    expect(await listarIds()).toEqual([]);
  }, 15000);
});
