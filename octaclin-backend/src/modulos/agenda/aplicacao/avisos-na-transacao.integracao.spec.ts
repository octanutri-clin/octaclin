import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource, DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ProcessadorNotificacoes } from '../../comunicacoes/aplicacao/processador-notificacoes';
import { ServicoComunicacoes } from '../../comunicacoes/aplicacao/servico-comunicacoes';
import { ServicoOperacoes } from '../../operacoes/aplicacao/servico-operacoes';
import { ServicoAgenda } from './servico-agenda';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;

interface Clinica { tenantId: string; profissionalId: string; admin: UsuarioAutenticado }
interface Aviso { id: string; canal: string; status: string; outbox: string[] }
type Resumo = Record<string, { status: string; mensagemId?: string; motivo?: string; erro?: string } | undefined>;

/** Situação sintética: o processo parou depois do commit da consulta, antes de qualquer trabalho seguinte. */
class ServidorCaiu extends Error {}

suite('CV-04 fatia 4a: avisos gravados na transação da consulta (PostgreSQL descartável)', () => {
  const envAntes = { ...process.env };
  const cripto = new CriptografiaDadosSensiveis();
  let container: StartedTestContainer, owner: DataSource, runtime: DataSource, executor: ExecutorTenant, a: Clinica, b: Clinica;
  let comunicacoes: ServicoComunicacoes, agenda: ServicoAgenda, operacoes: ServicoOperacoes, worker: ProcessadorNotificacoes;
  /** Roda no lugar da busca da conexão do Google, o primeiro passo depois do commit e da publicação. */
  let depoisDoCommit: () => Promise<void>;
  /** Roda dentro da chamada ao Google. */
  let duranteGoogle: () => Promise<void>;
  let enviados: string[];
  const um = async (sql: string, parametros: unknown[] = []) => (await owner.query(sql, parametros))[0];
  const cair = async () => { throw new ServidorCaiu('processo encerrado'); };

  beforeAll(async () => {
    for (const nome of ['DATABASE_URL', 'BANCO_HOST', 'BANCO_PORTA', 'BANCO_USUARIO', 'BANCO_SENHA', 'BANCO_NOME', 'BANCO_SSL', 'BANCO_EXECUTAR_MIGRACOES',
      'REDIS_URL', 'REDIS_HOST', 'REDIS_PORTA']) delete process.env[nome];
    container = await new GenericContainer('timescale/timescaledb-ha:pg15')
      .withEnvironment({ POSTGRES_USER: 'octaclin', POSTGRES_PASSWORD: 'octaclin_testcontainers', POSTGRES_DB: 'avisos_transacao_sintetica' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections', 2)).start();
    const opcoes = {
      ...criarOpcoesTypeOrm(), type: 'postgres', host: container.getHost(), port: container.getMappedPort(5432),
      username: 'octaclin', password: 'octaclin_testcontainers', database: 'avisos_transacao_sintetica', ssl: false,
      synchronize: false, logging: false, migrationsRun: false
    } as DataSourceOptions;
    owner = await new DataSource(opcoes).initialize();
    await owner.runMigrations();
    await owner.query(`create role avisos_transacao_runtime with login password 'avisos_transacao_sintetica' nosuperuser nocreatedb nocreaterole nobypassrls;
      grant usage on schema public to avisos_transacao_runtime; grant select,insert,update,delete on all tables in schema public to avisos_transacao_runtime;`);
    // Uma conexão só: qualquer leitura que saia da transação da consulta por outra conexão trava e o teste falha.
    runtime = await new DataSource({
      ...opcoes, username: 'avisos_transacao_runtime', password: 'avisos_transacao_sintetica',
      extra: { max: 1, connectionTimeoutMillis: 3_000, statement_timeout: 8_000 }
    } as DataSourceOptions).initialize();
    executor = new ExecutorTenant(runtime);
    comunicacoes = new ServicoComunicacoes(executor, {} as never, cripto);
    const google = { criarEvento: async () => { await duranteGoogle(); return { sincronizado: false, motivo: 'configuracao_ausente' }; } };
    const conexao = { obterConexaoAtiva: async () => { await depoisDoCommit(); return undefined; } };
    agenda = new ServicoAgenda(executor, cripto, google as never, comunicacoes, conexao as never, { reconciliarConsultaNaTransacao: async () => undefined } as never);
    operacoes = new ServicoOperacoes(executor, comunicacoes, google as never, conexao as never, {} as never, cripto);
    const provedor = { enviar: async ({ canal, payload }: { canal: { tipo: string }; payload: Record<string, unknown> }) => {
      enviados.push(`${canal.tipo}:${payload.avisoConsulta}`);
      return { id: 'provedor-sintetico' };
    } };
    worker = new ProcessadorNotificacoes(executor, provedor as never, provedor as never, provedor as never, cripto);
    a = await criarClinica();
    b = await criarClinica();
  }, 180_000);

  afterAll(async () => {
    try { await runtime?.destroy(); } finally {
      try { await owner?.destroy(); } finally { await container?.stop(); process.env = envAntes; }
    }
  });

  beforeEach(async () => {
    depoisDoCommit = async () => undefined;
    duranteGoogle = async () => undefined;
    enviados = [];
    await owner.query('truncate outbox_eventos, mensagens_notificacao, agenda_consultas cascade');
    await owner.query('update canais_notificacao set ativo = true');
  });

  async function criarClinica(): Promise<Clinica> {
    const tenantId = (await um(`insert into tenants(nome,slug) values('Clinica sintetica',$1) returning id`, [randomUUID()])).id;
    const usuarioId = (await um(`insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,$3,'sintetica','SuperAdmin') returning id`,
      [tenantId, randomUUID(), cripto.criptografar('admin@exemplo.test')])).id;
    const profissionalId = (await um('insert into profissionais(tenant_id,usuario_id,nome_criptografado) values($1,$2,$3) returning id',
      [tenantId, usuarioId, cripto.criptografar('Profissional sintetico')])).id;
    for (const tipo of ['email', 'whatsapp']) {
      await owner.query(`insert into canais_notificacao(tenant_id,tipo,nome,configuracao,ativo) values($1,$2,$2,'{}',true)`, [tenantId, tipo]);
      await owner.query(`insert into templates_mensagem(tenant_id,canal,codigo_externo,nome,conteudo,aprovado) values($1,$2,'modelo',$2,'{}',true)`, [tenantId, tipo]);
    }
    return { tenantId, profissionalId, admin: { tenantId, usuarioId, papel: 'SuperAdmin', emailHash: 'sintetico', permissoes: [] } };
  }

  const ficha = async (c: Clinica, estado = 'ACTIVE') => (await um(
    `insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado,status_ciclo_vida) values($1,$2,$3,$4) returning id`,
    [c.tenantId, c.profissionalId, cripto.criptografar('Paciente sintetico'), estado])).id as string;

  let dia = 0;
  const pedido = (pacienteId: string, extra: Record<string, unknown> = {}) => {
    const inicio = new Date(Date.UTC(2031, 0, 1, 13) + (dia += 1) * 86_400_000);
    return {
      pacienteId, inicioEm: inicio.toISOString(), fimEm: new Date(inicio.getTime() + 3_600_000).toISOString(),
      emailContato: 'paciente@exemplo.test', whatsappContato: '+5500000000000', ...extra
    } as never;
  };
  const criar = (c: Clinica, pacienteId: string, extra?: Record<string, unknown>) => agenda.criarConsulta(c.tenantId, pedido(pacienteId, extra), c.admin);
  const consultas = (c: Clinica) => owner.query('select id, status, notificacoes from agenda_consultas where tenant_id=$1 order by criado_em', [c.tenantId]) as Promise<Array<{ id: string; status: string; notificacoes: Resumo }>>;
  const resumo = async (id: string) => (await um('select notificacoes from agenda_consultas where id=$1', [id])).notificacoes as Resumo;
  const avisos = (c: Clinica): Promise<Aviso[]> => owner.query(
    `select m.id, k.tipo as canal, m.status,
       array(select o.status from outbox_eventos o where o.tenant_id = m.tenant_id and o.payload->>'mensagemId' = m.id::text) as outbox
     from mensagens_notificacao m join canais_notificacao k on k.id = m.canal_id where m.tenant_id=$1 order by m.criado_em, k.tipo`, [c.tenantId]);
  const mudarFicha = (id: string, estado: string) => owner.query('update pacientes set status_ciclo_vida=$2 where id=$1', [id, estado]);

  it('servidor cai logo depois de gravar a consulta: os dois avisos já existem e saem uma vez cada', async () => {
    const p = await ficha(a);
    depoisDoCommit = cair;
    await expect(criar(a, p)).rejects.toThrow(ServidorCaiu);

    const [consulta] = await consultas(a);
    const gravados = await avisos(a);
    expect(gravados.map(({ canal, status, outbox }) => ({ canal, status, outbox }))).toEqual([
      { canal: 'email', status: 'pendente', outbox: ['pendente'] },
      { canal: 'whatsapp', status: 'pendente', outbox: ['pendente'] }
    ]);
    expect(consulta.notificacoes).toMatchObject({
      email: { status: 'pendente', mensagemId: gravados[0].id },
      whatsapp: { status: 'pendente', mensagemId: gravados[1].id }
    });

    // A rodada da outbox entrega; repetir a entrega não envia de novo.
    for (const { id } of [...gravados, ...gravados]) await worker.processarMensagem(a.tenantId, id);
    expect(enviados).toEqual(['email:agendamento', 'whatsapp:agendamento']);
    // Tentar de novo pela tela reconhece o envio, sem criar outra mensagem.
    depoisDoCommit = async () => undefined;
    await agenda.reprocessarIntegracoes(a.tenantId, consulta.id, a.admin);
    expect((await avisos(a)).map(({ status }) => status)).toEqual(['enviado', 'enviado']);
    expect(await resumo(consulta.id)).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
  });

  it('fluxo normal: uma mensagem por canal, a mesma antes e depois do Google', async () => {
    let durante: Aviso[] = [];
    duranteGoogle = async () => { durante = await avisos(a); };
    const resposta = await criar(a, await ficha(a));
    const depois = await avisos(a);
    expect(durante).toHaveLength(2);
    expect(depois).toEqual(durante);
    expect(resposta.notificacoes).toMatchObject({
      email: { status: 'pendente', mensagemId: depois[0].id }, whatsapp: { status: 'pendente', mensagemId: depois[1].id }
    });
  });

  it('aviso entregue enquanto o Google ainda respondia: o resumo mostra enviado e nada sai de novo', async () => {
    duranteGoogle = async () => {
      const ids = (await avisos(a)).map(({ id }) => id);
      const outro = new ProcessadorNotificacoes(executor, ...(['whatsapp', 'email', 'push'].map((nome) => (worker as never as Record<string, never>)[nome]) as [never, never, never]), cripto);
      for (const id of ids) await outro.processarMensagem(a.tenantId, id);
    };
    const resposta = await criar(a, await ficha(a));
    expect(resposta.notificacoes).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
    expect(enviados).toHaveLength(2);
    expect(await avisos(a)).toHaveLength(2);
  });

  it('consulta remarcada durante a chamada ao Google: vale um aviso só, com o horário novo', async () => {
    const p = await ficha(a);
    const novo = new Date(Date.UTC(2031, 11, 20, 13));
    duranteGoogle = async () => {
      await owner.query(`update agenda_consultas set inicio_em=$2, fim_em=$3, status='reagendada' where tenant_id=$1`, [a.tenantId, novo, new Date(novo.getTime() + 3_600_000)]);
    };
    const resposta = await criar(a, p);
    const todos = await avisos(a);
    const validos = todos.filter(({ status }) => status === 'pendente');
    expect(todos.filter(({ status }) => status === 'cancelado')).toHaveLength(2);
    expect(validos).toHaveLength(2);
    expect(resposta.notificacoes).toMatchObject({
      email: { status: 'pendente', mensagemId: validos[0].id }, whatsapp: { status: 'pendente', mensagemId: validos[1].id }
    });
    for (const { id } of todos) await worker.processarMensagem(a.tenantId, id);
    expect(enviados).toHaveLength(2);
  });

  it('consulta cancelada durante a chamada ao Google: o aviso de agendamento não sai', async () => {
    duranteGoogle = async () => { await owner.query(`update agenda_consultas set status='cancelada' where tenant_id=$1`, [a.tenantId]); };
    await criar(a, await ficha(a));
    for (const { id } of await avisos(a)) await worker.processarMensagem(a.tenantId, id);
    expect(enviados).toEqual([]);
    expect((await avisos(a)).map(({ status }) => status)).toEqual(['cancelado', 'cancelado']);
  });

  it('cancelamento pela clínica: o aviso é gravado junto, mesmo que o servidor caia em seguida', async () => {
    const { id } = await criar(a, await ficha(a));
    depoisDoCommit = cair;
    await expect(agenda.cancelarConsulta(a.tenantId, id, {}, a.admin)).rejects.toThrow(ServidorCaiu);
    const cancelamentos = (await avisos(a)).slice(2);
    expect(cancelamentos.map(({ canal, status, outbox }) => ({ canal, status, outbox }))).toEqual([
      { canal: 'email', status: 'pendente', outbox: ['pendente'] }, { canal: 'whatsapp', status: 'pendente', outbox: ['pendente'] }
    ]);
    // O resumo do agendamento continua lá.
    expect(await resumo(id)).toMatchObject({
      email: { status: 'pendente' }, whatsapp: { status: 'pendente' },
      cancelamentoEmail: { status: 'pendente', mensagemId: cancelamentos[0].id },
      cancelamentoWhatsapp: { status: 'pendente', mensagemId: cancelamentos[1].id }
    });
    // Repetir o cancelamento não cria outro aviso.
    depoisDoCommit = async () => undefined;
    await agenda.cancelarConsulta(a.tenantId, id, {}, a.admin);
    expect(await avisos(a)).toHaveLength(4);
    for (const { id: mensagem } of await avisos(a)) await worker.processarMensagem(a.tenantId, mensagem);
    expect(enviados).toEqual(['email:cancelamento', 'whatsapp:cancelamento']);
  });

  it('desmarcação pelo paciente e cancelamento vindo do Google não avisam o paciente', async () => {
    const { id: noGoogle } = await criar(a, await ficha(a));
    await owner.query("update agenda_consultas set google_calendar_id='primary', google_event_id='evento-sintetico' where id=$1", [noGoogle]);
    await agenda.cancelarConsultaComoSistema(a.tenantId, noGoogle, {}, a.profissionalId, 'evento-sintetico');
    const p = await ficha(a);
    const { id: peloPaciente } = await criar(a, p);
    const usuario = (await um(`insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,$3,'sintetica','Patient') returning id`,
      [a.tenantId, randomUUID(), cripto.criptografar('paciente@exemplo.test')])).id;
    await owner.query('update pacientes set usuario_id=$2 where id=$1', [p, usuario]);
    await agenda.desmarcarConsultaPeloPaciente(a.tenantId, peloPaciente, usuario);
    for (const id of [noGoogle, peloPaciente]) {
      expect((await consultas(a)).find((c) => c.id === id)?.status).toBe('cancelada');
      expect(await resumo(id)).not.toHaveProperty('cancelamentoEmail');
    }
    expect(await avisos(a)).toHaveLength(4);
  });

  it('cancelar em DELETION_PENDING continua valendo e não grava aviso', async () => {
    const p = await ficha(a);
    const { id } = await criar(a, p);
    const antes = (await avisos(a)).length;
    await mudarFicha(p, 'DELETION_PENDING');
    await agenda.cancelarConsulta(a.tenantId, id, {}, a.admin);
    expect((await consultas(a))[0].status).toBe('cancelada');
    expect(await avisos(a)).toHaveLength(antes);
  });

  describe('falha ao gravar um aviso', () => {
    /** O banco recusa a mensagem do canal de e-mail, como faria uma falha inesperada no meio da gravação. */
    beforeEach(() => owner.query(`create function aviso_recusado() returns trigger language plpgsql as $$ begin
        if exists (select 1 from canais_notificacao k where k.id = new.canal_id and k.tipo = 'email') then raise exception 'recusa sintetica'; end if;
        return new; end $$;
      create trigger aviso_recusado before insert on mensagens_notificacao for each row execute function aviso_recusado();`));
    const liberar = () => owner.query('drop trigger if exists aviso_recusado on mensagens_notificacao; drop function if exists aviso_recusado()');
    afterEach(liberar);

    it('não desfaz a consulta nem o outro canal; fica em falha e pode ser reprocessado', async () => {
      depoisDoCommit = cair;
      await expect(criar(a, await ficha(a))).rejects.toThrow(ServidorCaiu);
      const [consulta] = await consultas(a);
      expect((await avisos(a)).map(({ canal }) => canal)).toEqual(['whatsapp']);
      expect(consulta.notificacoes).toMatchObject({ email: { status: 'falhou' }, whatsapp: { status: 'pendente' } });
      // A resposta e o banco não recebem o texto do erro do banco, que poderia citar o conteúdo da linha.
      expect(JSON.stringify(consulta.notificacoes)).not.toContain('recusa sintetica');
      await liberar();
      depoisDoCommit = async () => undefined;
      await agenda.reprocessarIntegracoes(a.tenantId, consulta.id, a.admin);
      expect((await avisos(a)).map(({ canal }) => canal).sort()).toEqual(['email', 'whatsapp']);
      expect(await resumo(consulta.id)).toMatchObject({ email: { status: 'pendente' } });
    });

    it('não desfaz o cancelamento', async () => {
      const { id } = await criar(a, await ficha(a));
      depoisDoCommit = cair;
      await expect(agenda.cancelarConsulta(a.tenantId, id, {}, a.admin)).rejects.toThrow(ServidorCaiu);
      expect((await consultas(a))[0].status).toBe('cancelada');
      expect(await resumo(id)).toMatchObject({ cancelamentoEmail: { status: 'falhou' }, cancelamentoWhatsapp: { status: 'pendente' } });
    });
  });

  it('se a gravação da consulta falha, não sobra aviso nem outbox', async () => {
    await owner.query(`create function consulta_recusada() returns trigger language plpgsql as $$ begin raise exception 'recusa sintetica'; end $$;
      create constraint trigger consulta_recusada after insert on agenda_consultas deferrable initially deferred for each row execute function consulta_recusada();`);
    try {
      await expect(criar(a, await ficha(a))).rejects.toThrow('recusa sintetica');
    } finally {
      await owner.query('drop trigger consulta_recusada on agenda_consultas; drop function consulta_recusada()');
    }
    expect(await consultas(a)).toEqual([]);
    expect(await avisos(a)).toEqual([]);
    expect((await um('select count(*)::int as n from outbox_eventos')).n).toBe(0);
  });

  it('sem canal, sem modelo ou sem contato: a consulta fica e o aviso é ignorado', async () => {
    const p = await ficha(a);
    depoisDoCommit = cair;
    await owner.query(`update canais_notificacao set ativo = false where tenant_id=$1 and tipo='email'`, [a.tenantId]);
    await expect(criar(a, p, { whatsappContato: undefined })).rejects.toThrow(ServidorCaiu);
    expect((await consultas(a))[0].notificacoes).toMatchObject({
      email: { status: 'ignorado', motivo: 'canal_ausente' }, whatsapp: { status: 'ignorado', motivo: 'contato_ausente' }
    });
    expect(await avisos(a)).toEqual([]);
  });

  it('com os avisos desligados no pedido, nada é gravado, nem ao reprocessar depois de uma queda', async () => {
    depoisDoCommit = cair;
    await expect(criar(a, await ficha(a), { enviarNotificacoes: false })).rejects.toThrow(ServidorCaiu);
    const [consulta] = await consultas(a);
    depoisDoCommit = async () => undefined;
    await agenda.reprocessarIntegracoes(a.tenantId, consulta.id, a.admin);
    expect(await avisos(a)).toEqual([]);
    expect(await resumo(consulta.id)).toMatchObject({ email: { status: 'ignorado', motivo: 'notificacoes_desativadas' } });
  });

  it('só usa canal e modelo da própria clínica', async () => {
    await owner.query('update canais_notificacao set ativo = false where tenant_id=$1', [b.tenantId]);
    await criar(b, await ficha(b));
    await criar(a, await ficha(a));
    expect(await avisos(b)).toEqual([]);
    const estranhos = await um(`select count(*)::int as n from mensagens_notificacao m join canais_notificacao k on k.id=m.canal_id
      join templates_mensagem t on t.id=m.template_id join pacientes p on p.id=m.paciente_id
      where k.tenant_id<>m.tenant_id or t.tenant_id<>m.tenant_id or p.tenant_id<>m.tenant_id`);
    expect(estranhos.n).toBe(0);
    expect(await avisos(a)).toHaveLength(2);
  });

  describe('reprocessar uma mensagem que falhou pela central', () => {
    async function falha(c: Clinica, pacienteId: string | null): Promise<string> {
      const canal = await um(`select id from canais_notificacao where tenant_id=$1 and tipo='email'`, [c.tenantId]);
      return (await um(`insert into mensagens_notificacao(tenant_id,paciente_id,canal_id,status,erro,payload) values($1,$2,$3,'falhou','sintetico','{}') returning id`,
        [c.tenantId, pacienteId, canal.id])).id;
    }
    const estado = (id: string) => um('select status, erro, reenvio_explicito from mensagens_notificacao where id=$1', [id]);
    const intacta = { status: 'falhou', erro: 'sintetico', reenvio_explicito: false };
    const reprocessar = (c: Clinica, id: string) => operacoes.reprocessarFalhaComunicacao(c.tenantId, `mensagem:${id}`);

    it('aceita ficha ativa, arquivada, retida e mensagem sem ficha', async () => {
      for (const p of [await ficha(a), await ficha(a, 'ARCHIVED'), await ficha(a, 'RETENTION_HELD'), null]) {
        const id = await falha(a, p);
        await reprocessar(a, id);
        expect(await estado(id)).toMatchObject({ status: 'pendente', reenvio_explicito: true });
      }
    });

    it('recusa ficha em eliminação (409), eliminada (404) e mensagem de outra clínica (404), sem mudar nada', async () => {
      const casos: Array<[Clinica, string, typeof ConflictException | typeof NotFoundException]> = [
        [a, await falha(a, await ficha(a, 'DELETION_PENDING')), ConflictException],
        [a, await falha(a, await ficha(a, 'DELETED')), NotFoundException],
        [b, await falha(a, await ficha(a)), NotFoundException]
      ];
      for (const [c, id, erro] of casos) {
        await expect(reprocessar(c, id)).rejects.toThrow(erro);
        expect(await estado(id)).toEqual(intacta);
      }
    });

    const esperando = async () => (await um(`select count(*)::int as n from pg_stat_activity where usename='avisos_transacao_runtime' and wait_event_type='Lock'`)).n;
    const esperarTrava = async () => {
      for (let i = 0; i < 100 && !(await esperando()); i += 1) await new Promise((r) => setTimeout(r, 20));
      expect(await esperando()).toBe(1);
    };

    it('pedido repetido ao mesmo tempo: o segundo espera o primeiro e responde 404', async () => {
      const id = await falha(a, await ficha(a));
      const primeiro = owner.createQueryRunner();
      await primeiro.connect();
      await primeiro.startTransaction();
      try {
        await primeiro.query(`update mensagens_notificacao set status='pendente' where id=$1`, [id]);
        const segundo = reprocessar(a, id).then(() => 'aceita', (erro: unknown) => erro);
        await esperarTrava();
        await primeiro.commitTransaction();
        expect(await segundo).toBeInstanceOf(NotFoundException);
        expect(await estado(id)).toMatchObject({ status: 'pendente', reenvio_explicito: false });
      } finally {
        if (primeiro.isTransactionActive) await primeiro.rollbackTransaction();
        await primeiro.release();
      }
    });

    it('espera a eliminação em andamento e respeita o resultado dela', async () => {
      const p = await ficha(a);
      const id = await falha(a, p);
      const eliminacao = owner.createQueryRunner();
      await eliminacao.connect();
      await eliminacao.startTransaction();
      try {
        // Ordem da eliminação: ficha e depois mensagens. A central segue a mesma, então espera em vez de travar em ciclo.
        await eliminacao.query('select id from pacientes where id=$1 for update', [p]);
        const tentativa = reprocessar(a, id).then(() => 'aceita', (erro: unknown) => erro);
        await esperarTrava();
        await eliminacao.query(`update mensagens_notificacao set status='cancelado' where id=$1`, [id]);
        await eliminacao.query(`update pacientes set status_ciclo_vida='DELETED' where id=$1`, [p]);
        await eliminacao.commitTransaction();
        expect(await tentativa).toBeInstanceOf(NotFoundException);
        expect((await estado(id)).status).toBe('cancelado');
      } finally {
        if (eliminacao.isTransactionActive) await eliminacao.rollbackTransaction();
        await eliminacao.release();
      }
    });
  });
});
