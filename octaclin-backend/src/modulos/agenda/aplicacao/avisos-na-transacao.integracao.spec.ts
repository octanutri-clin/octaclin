import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource, DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ServicoLembretesAgenda } from '../../automacoes/aplicacao/servico-lembretes-agenda';
import { ProcessadorNotificacoes } from '../../comunicacoes/aplicacao/processador-notificacoes';
import { aplicarConteudoMensagem, lerPayloadMensagem } from '../../comunicacoes/aplicacao/cripto-conteudo-mensagem';
import { ProcessadorOutboxComunicacoes } from '../../comunicacoes/aplicacao/processador-outbox-comunicacoes';
import { ServicoComunicacoes } from '../../comunicacoes/aplicacao/servico-comunicacoes';
import { FalhaSemEnvio } from '../../comunicacoes/infraestrutura/adaptadores/adaptador-notificacao';
import { ServicoOperacoes } from '../../operacoes/aplicacao/servico-operacoes';
import { listarFalhasComEnvio } from './conferencia-avisos';
import { ProcessadorConferenciaAvisos } from './processador-conferencia-avisos';
import { ServicoAgenda } from './servico-agenda';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;

interface Clinica { tenantId: string; profissionalId: string; admin: UsuarioAutenticado }
interface Aviso { id: string; canal: string; status: string; outbox: string[] }
type Resumo = Record<string, { status: string; mensagemId?: string; motivo?: string; erro?: string } | undefined>;

/** Situação sintética: o processo parou depois do commit da consulta, antes de qualquer trabalho seguinte. */
class ServidorCaiu extends Error {}

suite('CV-04 fatia 4a: avisos da consulta sem perda nem horário velho (PostgreSQL descartável)', () => {
  const envAntes = { ...process.env };
  const cripto = new CriptografiaDadosSensiveis();
  let container: StartedTestContainer, owner: DataSource, runtime: DataSource, executor: ExecutorTenant, a: Clinica, b: Clinica;
  let comunicacoes: ServicoComunicacoes, agenda: ServicoAgenda, operacoes: ServicoOperacoes, worker: ProcessadorNotificacoes;
  let outbox: ProcessadorOutboxComunicacoes, conferencia: ProcessadorConferenciaAvisos;
  /** Roda no lugar da busca da conexão do Google, o primeiro passo depois do commit e da publicação. */
  let depoisDoCommit: () => Promise<void>;
  /** Roda dentro da chamada ao Google. */
  let duranteGoogle: () => Promise<void>;
  let enviados: string[];
  /** Horário da consulta em cada aviso que saiu. */
  let horarios: unknown[];
  /** Toda chamada ao provedor, inclusive a que falhou, com o horário do aviso. */
  let tentativas: unknown[];
  /** Destino de cada aviso que saiu. */
  let destinos: unknown[];
  /** Falha do provedor: `true` é a resposta perdida; um erro é lançado como veio. */
  let provedorFora: boolean | Error;
  /** Roda depois que o provedor aceitou, antes de a resposta chegar ao worker. */
  let depoisDeAceitar: () => Promise<unknown>;
  /** Roda dentro da chamada ao provedor, antes de ele aceitar ou falhar. */
  let aoTentar: () => Promise<unknown>;
  let googleRemovidos: string[];
  let resultadoGoogle: Record<string, unknown>;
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
    const google = {
      criarEvento: async () => { await duranteGoogle(); return resultadoGoogle; },
      cancelarEvento: async ({ eventId }: { eventId: string }) => { googleRemovidos.push(eventId); return { sincronizado: true }; }
    };
    const conexao = { obterConexaoAtiva: async () => { await depoisDoCommit(); return undefined; } };
    agenda = new ServicoAgenda(executor, cripto, google as never, comunicacoes, conexao as never, { reconciliarConsultaNaTransacao: async () => undefined } as never);
    operacoes = new ServicoOperacoes(executor, comunicacoes, google as never, conexao as never, {} as never, cripto);
    const provedor = { enviar: async ({ canal, payload }: { canal: { tipo: string }; payload: Record<string, unknown> }) => {
      tentativas.push(payload.consultaInicioEm);
      await aoTentar();
      if (provedorFora) throw provedorFora === true ? new Error('sem resposta do provedor') : provedorFora;
      destinos.push(payload.destino);
      enviados.push(`${canal.tipo}:${payload.avisoConsulta}`);
      horarios.push(payload.consultaInicioEm);
      await depoisDeAceitar();
      return { id: 'provedor-sintetico' };
    } };
    worker = new ProcessadorNotificacoes(executor, provedor as never, provedor as never, provedor as never, cripto);
    // As rodadas usam a conexão do dono só para listar as clínicas e travar a rodada; o trabalho roda no papel de runtime.
    outbox = new ProcessadorOutboxComunicacoes(owner, executor, comunicacoes, worker);
    conferencia = new ProcessadorConferenciaAvisos(owner, executor, agenda);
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
    horarios = [];
    destinos = [];
    tentativas = [];
    provedorFora = false;
    depoisDeAceitar = async () => undefined;
    aoTentar = async () => undefined;
    googleRemovidos = [];
    resultadoGoogle = { sincronizado: false, motivo: 'configuracao_ausente' };
    await owner.query('truncate outbox_eventos, mensagens_notificacao, agenda_consultas cascade');
    await owner.query('update canais_notificacao set ativo = true');
    await owner.query(`delete from templates_mensagem where codigo_externo = 'outro'`);
    await owner.query('update templates_mensagem set aprovado = true');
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

  const conferencias = async () => (await owner.query(`select status from outbox_eventos where tipo='agenda.avisos.conferir' order by criado_em`)).map((linha: { status: string }) => linha.status);
  /** As duas rodadas, na ordem pedida. */
  const rodadas = async (ordem: 'conferencia' | 'entrega' = 'conferencia') => {
    if (ordem === 'conferencia') await conferencia.processarPendentes();
    await outbox.processarPendentes();
    if (ordem === 'entrega') { await conferencia.processarPendentes(); await outbox.processarPendentes(); }
  };
  /** Passa o prazo em que o pedido de avisos ainda é da requisição que criou a consulta. */
  const envelhecer = () => owner.query(`update outbox_eventos set reivindicado_em = reivindicado_em - interval '6 minutes' where status='processando'`);
  const novoHorario = () => {
    const inicio = new Date(Date.UTC(2031, 0, 1, 18) + (dia += 1) * 86_400_000);
    return { inicioEm: inicio.toISOString(), fimEm: new Date(inicio.getTime() + 3_600_000).toISOString() };
  };
  const remarcar = async (c: Clinica) => {
    const novo = novoHorario();
    await agenda.remarcarConsulta(c.tenantId, (await consultas(c))[0].id, novo as never, c.admin);
    return novo.inicioEm;
  };

  const esperando = async () => (await um(`select count(*)::int as n from pg_stat_activity where usename='avisos_transacao_runtime' and wait_event_type='Lock'`)).n;
  const esperarTrava = async () => {
    for (let i = 0; i < 100 && !(await esperando()); i += 1) await new Promise((r) => setTimeout(r, 20));
    expect(await esperando()).toBe(1);
  };

  /** A consulta criada por uma requisição que parou antes de avisar: só o pedido ficou. */
  const criarECair = async (c: Clinica, extra?: Record<string, unknown>) => {
    const antes = depoisDoCommit;
    depoisDoCommit = cair;
    await expect(criar(c, await ficha(c), extra)).rejects.toThrow(ServidorCaiu);
    depoisDoCommit = antes;
  };
  const pedidos = () => owner.query(`select status, tentativas, erro, payload->'canais' as canais from outbox_eventos where tipo='agenda.avisos.conferir' order by criado_em`);
  const naTela = async (c: Clinica) => (await agenda.listarConsultas(c.tenantId, c.admin))[0].notificacoes as Resumo;
  const saidas = () => [...enviados].sort();
  const OS_DOIS = ['email:agendamento', 'whatsapp:agendamento'];
  const lancar = async () => { throw new Error('texto do banco'); };

  it.each(['conferencia', 'entrega'] as const)('servidor cai logo depois de gravar a consulta: fica só o pedido, e as rodadas (%s primeiro) avisam uma vez cada canal', async (ordem) => {
    await criarECair(a);
    const [consulta] = await consultas(a);
    expect(await avisos(a)).toEqual([]);
    expect((await um('select count(*)::int as n from outbox_eventos where tipo <> $1', ['agenda.avisos.conferir'])).n).toBe(0);
    expect(await pedidos()).toEqual([{ status: 'processando', tentativas: 0, erro: null, canais: ['email', 'whatsapp'] }]);
    expect(consulta.notificacoes).toEqual({});

    // Nos primeiros minutos o pedido ainda é da requisição. Depois a rodada o assume; repetir não envia de novo.
    await rodadas(ordem);
    expect(enviados).toEqual([]);
    await envelhecer();
    await rodadas(ordem);
    await rodadas(ordem);
    expect(saidas()).toEqual(OS_DOIS);
    expect(await pedidos()).toEqual([{ status: 'processado', tentativas: 1, erro: null, canais: [] }]);
    // A limpeza de eventos processados usa a data; a reivindicação termina com o pedido.
    expect(await um(`select processado_em is not null as datado, reivindicado_em from outbox_eventos where tipo='agenda.avisos.conferir'`))
      .toEqual({ datado: true, reivindicado_em: null });
    // Tentar de novo pela tela reconhece o envio, sem criar outra mensagem.
    await agenda.reprocessarIntegracoes(a.tenantId, consulta.id, a.admin);
    expect((await avisos(a)).map(({ status }) => status)).toEqual(['enviado', 'enviado']);
    expect(await resumo(consulta.id)).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
  });

  it('fluxo normal: nenhuma mensagem existe antes de o Google responder; depois, uma por canal, pronta para sair', async () => {
    let durante: Aviso[] | undefined;
    duranteGoogle = async () => { await rodadas(); durante = await avisos(a); };
    const resposta = await criar(a, await ficha(a));
    expect(durante).toEqual([]);
    const depois = await avisos(a);
    expect(depois.map(({ canal, status, outbox: eventos }) => ({ canal, status, eventos }))).toEqual([
      { canal: 'email', status: 'pendente', eventos: ['pendente'] }, { canal: 'whatsapp', status: 'pendente', eventos: ['pendente'] }
    ]);
    expect(await conferencias()).toEqual(['processado']);
    const esperado = { email: { status: 'pendente', mensagemId: depois[0].id }, whatsapp: { status: 'pendente', mensagemId: depois[1].id } };
    expect(resposta.notificacoes).toMatchObject(esperado);
    expect((await consultas(a))[0].notificacoes).toMatchObject(esperado);
  });

  it('os avisos vão para a fila logo depois do commit, sem esperar a rodada; falha ao publicar não derruba a criação', async () => {
    const publicar = jest.spyOn(comunicacoes, 'publicarEventoNotificacao').mockRejectedValueOnce(new Error('fila fora'));
    try {
      await criar(a, await ficha(a));
      publicar.mockClear();
      await criar(b, await ficha(b));
      expect(publicar.mock.calls.map(([, id]) => id)).toEqual((await avisos(b)).map(({ id }) => id));
    } finally {
      publicar.mockRestore();
    }
    await rodadas();
    expect(enviados).toHaveLength(4);
  });

  describe('R4-788-01: o aviso sai com o horário que valer quando ele nasce', () => {
    const conferirNovo = async (novo: string) => {
      expect(saidas()).toEqual(OS_DOIS);
      expect(horarios).toEqual([novo, novo]);
      // Nenhuma mensagem com o horário velho chegou a existir.
      const todos = await avisos(a);
      expect(todos.map(({ status }) => status)).toEqual(['enviado', 'enviado']);
      const [consulta] = await consultas(a);
      expect([consulta.notificacoes.email?.mensagemId, consulta.notificacoes.whatsapp?.mensagemId]).toEqual(todos.map(({ id }) => id));
      expect(await conferencias()).toEqual(['processado']);
    };

    it('remarcada no meio da criação, com as rodadas passando antes e depois', async () => {
      let novo = '';
      duranteGoogle = async () => {
        await rodadas();
        novo = await remarcar(a);
        await rodadas('entrega');
      };
      const resposta = await criar(a, await ficha(a));
      expect(enviados).toEqual([]);
      expect(resposta).toMatchObject({ inicioEm: new Date(novo), notificacoes: { email: { status: 'pendente' }, whatsapp: { status: 'pendente' } } });
      await rodadas();
      await conferirNovo(novo);
    });

    it.each(['conferencia', 'entrega'] as const)('servidor cai, a consulta é remarcada e o prazo vence antes de qualquer rodada (%s primeiro)', async (ordem) => {
      await criarECair(a);
      const novo = await remarcar(a);
      await envelhecer();
      await rodadas(ordem);
      await rodadas(ordem);
      await conferirNovo(novo);
    });

    it.each([['na requisição', false], ['na rodada', true]])('remarcada no último instante antes de o aviso nascer, %s', async (_nome, naRodada) => {
      let novo = '';
      if (naRodada) { await criarECair(a); await envelhecer(); }
      const original = agenda.emitirAvisosPedidos.bind(agenda);
      const espiao = jest.spyOn(agenda, 'emitirAvisosPedidos').mockImplementationOnce(async (...x) => { novo = await remarcar(a); return original(...x); });
      try {
        if (naRodada) await conferencia.processarPendentes();
        else await criar(a, await ficha(a));
      } finally {
        espiao.mockRestore();
      }
      await rodadas();
      await conferirNovo(novo);
    });

    it('remarcação que chega enquanto o aviso nasce espera a gravação terminar; o aviso velho não sai', async () => {
      const listar = comunicacoes.listarCanais.bind(comunicacoes);
      let remarcacao: Promise<unknown> | undefined;
      const [outroPool, novo] = [await new DataSource({ ...runtime.options } as DataSourceOptions).initialize(), novoHorario()];
      const outraAgenda = new ServicoAgenda(new ExecutorTenant(outroPool), cripto, {} as never, comunicacoes,
        { obterConexaoAtiva: async () => undefined } as never, { reconciliarConsultaNaTransacao: async () => undefined } as never);
      const espiao = jest.spyOn(comunicacoes, 'listarCanais').mockImplementation(async (tenantId, transacao) => {
        if (transacao && !remarcacao) {
          const [{ id }] = await consultas(a);
          remarcacao = outraAgenda.remarcarConsulta(a.tenantId, id, novo as never, a.admin);
          await esperarTrava();
        }
        return listar(tenantId, transacao);
      });
      try {
        await criar(a, await ficha(a));
        await remarcacao;
      } finally {
        espiao.mockRestore();
        await outroPool.destroy();
      }
      expect(remarcacao).toBeDefined();
      await rodadas();
      expect(enviados).toEqual([]);
      expect((await avisos(a)).map(({ status }) => status)).toEqual(['cancelado', 'cancelado']);
    });

    it('se gravar o aviso falha na requisição, nada fica para sair, e a rodada avisa com o horário novo', async () => {
      const espiao = jest.spyOn(agenda as unknown as { emitirAvisoDoCanal: () => Promise<never> }, 'emitirAvisoDoCanal').mockImplementation(lancar);
      const { id } = await criar(a, await ficha(a));
      espiao.mockRestore();
      expect(await avisos(a)).toEqual([]);
      expect(await pedidos()).toEqual([{ status: 'processando', tentativas: 0, erro: null, canais: ['email', 'whatsapp'] }]);
      const novo = await remarcar(a);
      await envelhecer();
      await rodadas('entrega');
      await conferirNovo(novo);
      expect((await consultas(a))[0].id).toBe(id);
    });
  });

  it('quem perdeu o pedido não grava nada: a requisição que voltou tarde não repete o que a rodada já fez', async () => {
    duranteGoogle = async () => {
      await envelhecer();
      await rodadas();
      expect(saidas()).toEqual(OS_DOIS);
      await remarcar(a);
    };
    await criar(a, await ficha(a));
    expect(await avisos(a)).toHaveLength(2);
    expect(await conferencias()).toEqual(['processado']);

    // O pedido que outra rodada assumiu também não é devolvido por quem o perdeu.
    await criarECair(b);
    await envelhecer();
    const espiao = jest.spyOn(agenda, 'emitirAvisosPedidos').mockImplementationOnce(async () => {
      await owner.query(`update outbox_eventos set reivindicado_em = now() where status='processando'`);
      return lancar();
    });
    await conferencia.processarTenant(b.tenantId);
    espiao.mockRestore();
    expect(await conferencias()).toEqual(['processado', 'processando']);

    // Nem é atendido o pedido que já se encerrou, mesmo que a linha guardasse a mesma reivindicação.
    const { id: consultaId } = (await consultas(b))[0];
    const desde = new Date();
    const { id } = await um('select id from outbox_eventos where tenant_id=$1', [b.tenantId]);
    await owner.query(`update outbox_eventos set status='falhou', reivindicado_em=$2 where id=$1`, [id, desde]);
    await agenda.emitirAvisosPedidos(b.tenantId, consultaId, { id, desde });
    expect(await avisos(b)).toEqual([]);
  });

  it('rodada que falha cinco vezes deixa o pedido em falha, sem o texto do erro; pela central ele volta e é atendido', async () => {
    await criarECair(a);
    await envelhecer();
    const falha = jest.spyOn(agenda, 'emitirAvisosPedidos').mockImplementation(lancar);
    try {
      await conferencia.processarPendentes();
      expect(await pedidos()).toEqual([{ status: 'pendente', tentativas: 1, erro: 'aviso_nao_conferido', canais: ['email', 'whatsapp'] }]);
      for (let i = 0; i < 6; i += 1) await conferencia.processarPendentes();
      expect(await pedidos()).toEqual([{ status: 'falhou', tentativas: 5, erro: 'aviso_nao_conferido', canais: ['email', 'whatsapp'] }]);
    } finally {
      falha.mockRestore();
    }
    const evento = (await um(`select id from outbox_eventos where tipo='agenda.avisos.conferir'`)).id;
    await operacoes.reprocessarFalhaComunicacao(a.tenantId, `outbox:${evento}`);
    await rodadas();
    expect(saidas()).toEqual(OS_DOIS);
    expect(await conferencias()).toEqual(['processado']);
  });

  it.each([
    ['cancelada', 'consulta_encerrada', async () => { await owner.query(`update agenda_consultas set status='cancelada' where tenant_id=$1`, [a.tenantId]); }],
    ['que já começou', 'consulta_passada', async () => { await owner.query(`update agenda_consultas set inicio_em=now() - interval '1 minute' where tenant_id=$1`, [a.tenantId]); }],
    ['remarcada e de ficha em eliminação', undefined, async () => {
      await remarcar(a);
      await owner.query(`update pacientes set status_ciclo_vida='DELETION_PENDING' where tenant_id=$1`, [a.tenantId]);
    }],
    ['de ficha em eliminação', undefined, async () => { await owner.query(`update pacientes set status_ciclo_vida='DELETION_PENDING' where tenant_id=$1`, [a.tenantId]); }],
    ['de ficha eliminada', undefined, async () => { await owner.query(`update pacientes set status_ciclo_vida='DELETED' where tenant_id=$1`, [a.tenantId]); }]
  ])('retomada de consulta %s: nada sai, nada é criado e o pedido se encerra', async (_nome, motivo, mudar) => {
    await criarECair(a);
    await mudar();
    await envelhecer();
    await rodadas('entrega');
    expect(enviados).toEqual([]);
    expect(await avisos(a)).toEqual([]);
    expect(await conferencias()).toEqual(['processado']);
    const { email, whatsapp } = (await consultas(a))[0].notificacoes;
    const ignorado = motivo ? { status: 'ignorado', motivo } : undefined;
    expect([email, whatsapp]).toEqual([ignorado, ignorado]);
  });

  it('retomada de consulta que já foi apagada: o pedido se encerra', async () => {
    await criarECair(a);
    await owner.query('delete from agenda_consultas where tenant_id=$1', [a.tenantId]);
    await envelhecer();
    await rodadas();
    expect(await conferencias()).toEqual(['processado']);
  });

  it('R4-788-05: a consulta começou com o aviso já na fila: ele não sai', async () => {
    const { id } = await criar(a, await ficha(a));
    // Só o relógio anda: a mensagem e a consulta continuam com o mesmo horário e a mesma versão.
    const [{ inicio_em: inicio }] = await owner.query('select inicio_em from agenda_consultas where id=$1', [id]);
    jest.useFakeTimers({ now: inicio, doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'hrtime', 'performance', 'queueMicrotask'] });
    try {
      for (const { id: mensagem } of await avisos(a)) await worker.processarMensagem(a.tenantId, mensagem);
      // Reenviar pela tela também não manda o que já passou.
      await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
    } finally {
      jest.useRealTimers();
    }
    await rodadas();
    expect(enviados).toEqual([]);
    expect(await owner.query('select distinct status, erro from mensagens_notificacao')).toEqual([{ status: 'cancelado', erro: 'consulta_passada' }]);
    expect(await resumo(id)).toMatchObject({ email: { status: 'ignorado', motivo: 'consulta_passada' }, whatsapp: { status: 'ignorado', motivo: 'consulta_passada' } });
  });

  it('a retomada de uma clínica não toca a outra', async () => {
    await criarECair(a);
    await criarECair(b);
    await envelhecer();
    await conferencia.processarTenant(b.tenantId);
    const porClinica = await owner.query(`select tenant_id, status from outbox_eventos where tipo='agenda.avisos.conferir'`);
    expect(porClinica).toEqual(expect.arrayContaining([{ tenant_id: a.tenantId, status: 'processando' }, { tenant_id: b.tenantId, status: 'processado' }]));
    // Nem com o pedido e a consulta da outra na mão.
    const [{ id }] = await consultas(a);
    const alheio = await um(`select id, reivindicado_em as desde from outbox_eventos where tenant_id=$1`, [a.tenantId]);
    await agenda.emitirAvisosPedidos(b.tenantId, id, alheio);
    expect(await avisos(a)).toEqual([]);
    expect((await um('select status from outbox_eventos where id=$1', [alheio.id])).status).toBe('processando');
  });

  describe('a clínica reenvia pela tela com o pedido ainda aberto', () => {
    const reenviar = async () => agenda.reprocessarIntegracoes(a.tenantId, (await consultas(a))[0].id, a.admin);
    const concluir = async () => { await envelhecer(); await rodadas(); await rodadas(); };

    it.each([['ainda na fila', false], ['já entregue', true]])('com o aviso %s, o pedido o reconhece e não cria outro', async (_nome, entregue) => {
      await criarECair(a);
      await reenviar();
      const antes = await avisos(a);
      if (entregue) await outbox.processarPendentes();
      await concluir();
      expect(saidas()).toEqual(OS_DOIS);
      expect((await avisos(a)).map(({ id }) => id)).toEqual(antes.map(({ id }) => id));
      expect(await conferencias()).toEqual(['processado']);
    });

    it('consulta remarcada depois do reenvio: o pedido avisa o horário novo', async () => {
      await criarECair(a);
      await reenviar();
      const novo = await remarcar(a);
      await concluir();
      expect(horarios).toEqual([novo, novo]);
    });

    it('substituto criado pela tela com o conteúdo de agora continua no resumo', async () => {
      await criarECair(a);
      await reenviar();
      await remarcar(a);
      await reenviar();
      const antes = (await consultas(a))[0].notificacoes;
      await envelhecer();
      await conferencia.processarPendentes();
      expect((await consultas(a))[0].notificacoes).toEqual(antes);
      expect(await avisos(a)).toHaveLength(4);
      await outbox.processarPendentes();
      expect(saidas()).toEqual(OS_DOIS);
    });

    it('o aviso do reenvio foi cancelado e a consulta voltou ao mesmo horário: sai um substituto', async () => {
      await criarECair(a);
      await reenviar();
      await owner.query(`update mensagens_notificacao set status='cancelado', erro='conteudo_obsoleto'`);
      await concluir();
      expect(saidas()).toEqual(OS_DOIS);
      expect((await consultas(a))[0].notificacoes).toMatchObject({ email: { status: 'pendente' }, whatsapp: { status: 'pendente' } });
    });

    it('o aviso do horário atual já saiu, mas a tela aponta para outro: o resumo volta a mostrar o que saiu', async () => {
      await criarECair(a);
      const [{ id }] = await consultas(a);
      const { inicio_em: inicio, fim_em: fim } = await um('select inicio_em, fim_em from agenda_consultas where id=$1', [id]);
      await reenviar();
      await outbox.processarPendentes();
      const primeiros = (await avisos(a)).map((aviso) => aviso.id);
      await remarcar(a);
      await reenviar();
      await owner.query('update agenda_consultas set inicio_em=$2, fim_em=$3 where id=$1', [id, inicio, fim]);
      await concluir();
      expect(saidas()).toEqual(OS_DOIS);
      expect((await consultas(a))[0].notificacoes).toMatchObject({
        email: { status: 'enviado', mensagemId: primeiros[0] }, whatsapp: { status: 'enviado', mensagemId: primeiros[1] }
      });
    });

    it('o aviso do reenvio falhou no provedor: o pedido não tenta de novo sozinho, e a falha continua visível', async () => {
      await criarECair(a);
      await reenviar();
      await owner.query(`update mensagens_notificacao set status='falhou', erro='sintetico'`);
      await owner.query(`update outbox_eventos set status='processado', processado_em=now() where tipo='notificacao.enviar'`);
      await owner.query(`update agenda_consultas set notificacoes='{}'`);
      await concluir();
      expect(enviados).toEqual([]);
      expect(await avisos(a)).toHaveLength(2);
      expect((await consultas(a))[0].notificacoes).toMatchObject({ email: { status: 'falhou' }, whatsapp: { status: 'falhou' } });
      expect(await conferencias()).toEqual(['processado']);
    });

    const horario = async () => {
      const { inicio_em: inicio, fim_em: fim } = await um('select inicio_em, fim_em from agenda_consultas where tenant_id=$1', [a.tenantId]);
      return { inicioEm: inicio.toISOString() as string, fimEm: fim.toISOString() as string };
    };
    const irPara = async (h: { inicioEm: string; fimEm: string }) => agenda.remarcarConsulta(a.tenantId, (await consultas(a))[0].id, h as never, a.admin);
    const ids = async () => { const { email, whatsapp } = (await consultas(a))[0].notificacoes; return [email?.mensagemId, whatsapp?.mensagemId]; };
    /** O provedor recebe a chamada e não responde; o evento de entrega já foi atendido e o job já saiu da fila. */
    const tentarSemResposta = async () => {
      provedorFora = true;
      for (const aviso of (await avisos(a)).filter(({ status }) => status === 'pendente')) await worker.processarMensagem(a.tenantId, aviso.id, { propagarErro: false });
      provedorFora = false;
      await owner.query(`update outbox_eventos set status='processado', processado_em=now() where tipo='notificacao.enviar'`);
    };

    describe('R4-788-06: só vale o aviso com o conteúdo de agora', () => {
      it('reenvio em A, remarcação e reenvio em B, volta a A antes de qualquer entrega: o paciente recebe A', async () => {
        await criarECair(a);
        const h = await horario();
        await reenviar();
        await remarcar(a);
        await reenviar();
        const deB = await ids();
        await irPara(h);
        await envelhecer();
        await conferencia.processarPendentes();
        expect((await consultas(a))[0].notificacoes).toMatchObject({ email: { status: 'pendente' }, whatsapp: { status: 'pendente' } });
        expect((await ids()).filter((id) => deB.includes(id))).toEqual([]);
        await rodadas();
        await rodadas();
        expect(saidas()).toEqual(OS_DOIS);
        expect(horarios).toEqual([h.inicioEm, h.inicioEm]);
        expect((await avisos(a)).filter(({ status }) => status === 'enviado').map(({ id }) => id)).toEqual(await ids());
        expect(await conferencias()).toEqual(['processado']);
      });

      it.each([['no resumo', false], ['fora do resumo', true]])('modelo editado depois do reenvio, com o aviso velho %s: sai um aviso com o modelo de agora', async (_nome, semResumo) => {
        await criarECair(a);
        await reenviar();
        const velhos = await ids();
        if (semResumo) await owner.query(`update agenda_consultas set notificacoes='{}'`);
        await owner.query(`update templates_mensagem set nome = nome || ' (novo)' where tenant_id=$1`, [a.tenantId]);
        await concluir();
        expect(saidas()).toEqual(OS_DOIS);
        expect((await ids()).filter((id) => velhos.includes(id))).toEqual([]);
        expect((await avisos(a)).filter(({ status }) => status === 'enviado').map(({ id }) => id)).toEqual(await ids());
      });

      it('A pode ter chegado ao paciente e B não saiu: o pedido não manda A de novo e mostra a falha', async () => {
        await criarECair(a);
        const h = await horario();
        await reenviar();
        const deA = await ids();
        await tentarSemResposta();
        await remarcar(a);
        await reenviar();
        await irPara(h);
        await concluir();
        expect(tentativas).toEqual([h.inicioEm, h.inicioEm]);
        expect(await ids()).toEqual(deA);
        expect((await consultas(a))[0].notificacoes).toMatchObject({ email: { status: 'falhou' }, whatsapp: { status: 'falhou' } });
        // A clínica decide: o reenvio pela tela manda A de novo.
        await reenviar();
        await rodadas();
        expect(horarios).toEqual([h.inicioEm, h.inicioEm]);
      });

      it('a primeira tentativa ficou sem resposta e o segundo reenvio saiu: o resumo mostra o que saiu', async () => {
        await criarECair(a);
        await reenviar();
        await tentarSemResposta();
        await owner.query(`update templates_mensagem set nome = nome || ' (mais um)' where tenant_id=$1`, [a.tenantId]);
        await reenviar();
        const segundos = await ids();
        await outbox.processarPendentes();
        expect(saidas()).toEqual(OS_DOIS);
        await owner.query(`update agenda_consultas set notificacoes='{}'`);
        await concluir();
        expect(saidas()).toEqual(OS_DOIS);
        expect((await consultas(a))[0].notificacoes).toMatchObject({
          email: { status: 'enviado', mensagemId: segundos[0] }, whatsapp: { status: 'enviado', mensagemId: segundos[1] }
        });
      });

      it('B saiu por último, mas a tela ainda mostra A enviado: de volta a A, o paciente recebe A de novo', async () => {
        await criarECair(a);
        const h = await horario();
        await reenviar();
        await outbox.processarPendentes();
        await reenviar();
        await owner.query(`update agenda_consultas set notificacoes = jsonb_set(jsonb_set(notificacoes, '{email,status}', '"enviado"'), '{whatsapp,status}', '"enviado"')`);
        const deA = JSON.stringify((await consultas(a))[0].notificacoes);
        const novo = await remarcar(a);
        // O reenvio de B gravou e entregou os avisos, mas parou antes de gravar o resumo.
        await owner.query(`update agenda_consultas set notificacoes='{}'`);
        await reenviar();
        await outbox.processarPendentes();
        await owner.query('update agenda_consultas set notificacoes=$1', [deA]);
        await irPara(h);
        await concluir();
        expect(horarios).toEqual([h.inicioEm, h.inicioEm, novo, novo, h.inicioEm, h.inicioEm]);
      });

      it('sem achar o aviso de agora no limite da busca, o canal continua no pedido; o reenvio pela tela resolve', async () => {
        await criarECair(a);
        const [h, outro] = [await horario(), novoHorario()];
        for (let volta = 0; volta < 22; volta += 1) {
          await irPara(volta % 2 ? outro : h);
          await reenviar();
        }
        const [antes, ultimos] = [(await avisos(a)).length, await ids()];
        await irPara(h);
        await envelhecer();
        await conferencia.processarPendentes();
        expect((await avisos(a)).length).toBe(antes);
        expect(await pedidos()).toEqual([{ status: 'pendente', tentativas: 1, erro: 'aviso_nao_conferido', canais: ['email', 'whatsapp'] }]);
        // O resumo mostra a falha sem perder o último aviso: é dele que o reenvio pela tela continua.
        expect((await consultas(a))[0].notificacoes).toMatchObject({ email: { status: 'falhou', mensagemId: ultimos[0] }, whatsapp: { status: 'falhou', mensagemId: ultimos[1] } });
        await reenviar();
        // A outbox entrega em lotes: os muitos avisos antigos passam por ela antes.
        for (let volta = 0; volta < 5; volta += 1) await rodadas();
        expect(horarios).toEqual([h.inicioEm, h.inicioEm]);
        expect(await conferencias()).toEqual(['processado']);
      });
    });

    it('a consulta começou antes de o aviso do reenvio sair: a tela mostra isso, e o reenvio volta a valer se ela for remarcada', async () => {
      await criarECair(a);
      await reenviar();
      await owner.query(`update outbox_eventos set status='processado', processado_em=now() where tipo='notificacao.enviar'`);
      const h = await horario();
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'performance', 'hrtime'], now: new Date(h.fimEm) });
      try { await conferencia.processarPendentes(); } finally { jest.useRealTimers(); }
      const passada = { status: 'ignorado', motivo: 'consulta_passada' };
      expect((await consultas(a))[0].notificacoes).toMatchObject({ email: passada, whatsapp: passada });
      expect(await conferencias()).toEqual(['processado']);
      const novo = await remarcar(a);
      await reenviar();
      await rodadas();
      expect(horarios).toEqual([novo, novo]);
    });

    describe('R4-788-09: o reenvio grava o aviso de outro horário enquanto a rodada procura', () => {
      /** Os avisos de B já existem, mas a chave deles só aparece quando `aoGravar` a devolve, por outra conexão. */
      const prepararCorrida = async () => {
        await criarECair(a);
        const h = await horario();
        await reenviar();
        const novo = await remarcar(a);
        await reenviar();
        const deB = await ids() as string[];
        const chaves = await owner.query('select id, chave_idempotencia as chave from mensagens_notificacao where id = any($1)', [deB]) as Array<{ id: string; chave: string }>;
        await owner.query(`update mensagens_notificacao set chave_idempotencia = 'fora:' || id where id = any($1)`, [deB]);
        await irPara(h);
        await envelhecer();
        return { h, novo, deB, chaves };
      };
      const conferirQueSaiuA = async (h: { inicioEm: string }, deB: string[]) => {
        expect(await conferencias()).toEqual(['processado']);
        expect((await ids()).filter((id) => deB.includes(id as string))).toEqual([]);
        await rodadas();
        expect(saidas()).toEqual(OS_DOIS);
        expect(horarios).toEqual([h.inicioEm, h.inicioEm]);
        expect(await resumoDosDois()).toEqual(['pendente', 'pendente']);
        expect((await avisos(a)).filter(({ status }) => status === 'enviado').map(({ id }) => id)).toEqual(await ids());
      };
      const resumoDosDois = async () => { const { email, whatsapp } = (await consultas(a))[0].notificacoes; return [email?.status, whatsapp?.status]; };

      it('gravado entre a busca e a criação: o pedido não fecha com ele', async () => {
        const { h, deB, chaves } = await prepararCorrida();
        const original = comunicacoes.dispararAvisoAgenda.bind(comunicacoes);
        const espiao = jest.spyOn(comunicacoes, 'dispararAvisoAgenda').mockImplementation(async (...x) => {
          for (const { id, chave } of chaves) if (chave === x[1].chaveIdempotencia) await owner.query('update mensagens_notificacao set chave_idempotencia=$2 where id=$1', [id, chave]);
          return original(...x);
        });
        try { await conferencia.processarPendentes(); } finally { espiao.mockRestore(); }
        await conferirQueSaiuA(h, deB);
      });

      it('ainda sem commit quando a rodada grava: ela espera, confere e grava o aviso de agora', async () => {
        const { h, deB, chaves } = await prepararCorrida();
        const outra = owner.createQueryRunner();
        await outra.connect();
        try {
          await outra.startTransaction();
          for (const { id, chave } of chaves) await outra.query('update mensagens_notificacao set chave_idempotencia=$2 where id=$1', [id, chave]);
          const rodada = conferencia.processarPendentes();
          await esperarTrava();
          await outra.commitTransaction();
          await rodada;
        } finally {
          if (outra.isTransactionActive) await outra.rollbackTransaction();
          await outra.release();
        }
        await conferirQueSaiuA(h, deB);
      });

      it('se o aviso gravado no meio é o de agora, a rodada o aproveita', async () => {
        await criarECair(a);
        await reenviar();
        const deA = await ids();
        const chaves = await owner.query('select id, chave_idempotencia as chave from mensagens_notificacao') as Array<{ id: string; chave: string }>;
        await owner.query(`update mensagens_notificacao set chave_idempotencia = 'fora:' || id`);
        await owner.query(`update agenda_consultas set notificacoes='{}'`);
        await envelhecer();
        const original = comunicacoes.dispararAvisoAgenda.bind(comunicacoes);
        const espiao = jest.spyOn(comunicacoes, 'dispararAvisoAgenda').mockImplementation(async (...x) => {
          for (const { id, chave } of chaves) if (chave === x[1].chaveIdempotencia) await owner.query('update mensagens_notificacao set chave_idempotencia=$2 where id=$1', [id, chave]);
          return original(...x);
        });
        try { await conferencia.processarPendentes(); } finally { espiao.mockRestore(); }
        expect(await ids()).toEqual(deA);
        expect(await avisos(a)).toHaveLength(2);
        await rodadas();
        expect(saidas()).toEqual(OS_DOIS);
      });
    });

    describe('R4-788-10: modelo do WhatsApp que perdeu a aprovação depois do reenvio', () => {
      const revogar = async () => {
        await criarECair(a);
        await reenviar();
        const antes = await ids();
        // A aprovação só existe no WhatsApp: no e-mail, o mesmo campo não muda nada.
        await owner.query('update templates_mensagem set aprovado = false where tenant_id=$1', [a.tenantId]);
        return antes;
      };

      it('com outro modelo aprovado, o paciente recebe por ele', async () => {
        const antes = await revogar();
        await owner.query(`insert into templates_mensagem(tenant_id,canal,codigo_externo,nome,conteudo,aprovado) values($1,'whatsapp','outro','outro','{}',true)`, [a.tenantId]);
        await concluir();
        await rodadas();
        const depois = await ids();
        expect(depois[0]).toBe(antes[0]);
        expect(depois[1]).not.toBe(antes[1]);
        expect(saidas()).toEqual(OS_DOIS);
        expect((await avisos(a)).filter(({ status }) => status === 'enviado').map(({ id }) => id).sort()).toEqual([...depois].sort());
      });

      it('sem outro modelo, a tela mostra o motivo e aceita o reenvio depois da nova aprovação', async () => {
        await revogar();
        await concluir();
        expect((await consultas(a))[0].notificacoes.whatsapp).toEqual({ status: 'ignorado', motivo: 'template_ausente' });
        expect(saidas()).toEqual(['email:agendamento']);
        await owner.query('update templates_mensagem set aprovado = true');
        await reenviar();
        await rodadas();
        expect(saidas()).toEqual(OS_DOIS);
      });
    });

    it.each([['ainda não saiu', false], ['já saiu', true]])('R4-788-15: consulta cancelada com o pedido aberto e um reenvio que %s', async (_nome, saiu) => {
      await criarECair(a);
      await reenviar();
      if (saiu) await outbox.processarPendentes();
      await agenda.cancelarConsulta(a.tenantId, (await consultas(a))[0].id, {}, a.admin);
      await concluir();
      const encerrada = { status: 'ignorado', motivo: 'consulta_encerrada' };
      const [{ notificacoes }] = await consultas(a);
      expect({ email: notificacoes.email, whatsapp: notificacoes.whatsapp }).toMatchObject(saiu
        ? { email: { status: 'enviado' }, whatsapp: { status: 'enviado' } } : { email: encerrada, whatsapp: encerrada });
      expect(saidas()).toEqual([...(saiu ? OS_DOIS : []), 'email:cancelamento', 'whatsapp:cancelamento'].sort());
    });

    describe('R4-788-08: a rodada não repete o que o reenvio já tentou', () => {
      it('o reenvio de B falhou no provedor: a rodada não publica de novo, e a falha aparece', async () => {
        await criarECair(a);
        await reenviar();
        const novo = await remarcar(a);
        await reenviar();
        const deB = await ids();
        await tentarSemResposta();
        expect(tentativas).toEqual([novo, novo]);
        await envelhecer();
        // O job antigo não existe mais: publicar é criar outro, que o worker atende.
        const publicar = jest.spyOn(comunicacoes, 'publicarEventoNotificacao')
          .mockImplementation(async (tenantId, id) => worker.processarMensagem(tenantId, id, { falhaExigeAutorizacao: true }));
        try {
          await conferencia.processarPendentes();
          expect(publicar).not.toHaveBeenCalled();
        } finally {
          publicar.mockRestore();
        }
        expect(tentativas).toEqual([novo, novo]);
        expect(await ids()).toEqual(deB);
        expect((await consultas(a))[0].notificacoes).toMatchObject({ email: { status: 'falhou' }, whatsapp: { status: 'falhou' } });
        expect(await conferencias()).toEqual(['processado']);
        // Um novo pedido da clínica retoma a mesma mensagem.
        const fila = jest.spyOn(comunicacoes as unknown as { enfileirarNotificacao: () => Promise<void> }, 'enfileirarNotificacao').mockResolvedValue(undefined);
        try { await reenviar(); } finally { fila.mockRestore(); }
        expect(await ids()).toEqual(deB);
        for (const id of deB) await worker.processarMensagem(a.tenantId, id as string, { falhaExigeAutorizacao: true });
        expect(horarios).toEqual([novo, novo]);
      });

      it.each([['no resumo', false], ['fora do resumo', true]])('a rodada só publica o aviso que ela mesma criou; o que já existia, %s, sai pela outbox dele', async (_nome, semResumo) => {
        await criarECair(a);
        await reenviar();
        const [email] = await ids();
        await owner.query(`update mensagens_notificacao set status='cancelado', erro='conteudo_obsoleto' where id=$1`, [email]);
        if (semResumo) await owner.query(`update agenda_consultas set notificacoes='{}'`);
        await envelhecer();
        const publicar = jest.spyOn(comunicacoes, 'publicarEventoNotificacao');
        try {
          await conferencia.processarPendentes();
          expect(publicar.mock.calls.map(([, id]) => id)).toEqual([(await ids())[0]]);
        } finally {
          publicar.mockRestore();
        }
        await rodadas();
        expect(saidas()).toEqual(OS_DOIS);
      });

      it.each([['com', false], ['sem', true]])('o aviso que já saiu, %s a marca da tentativa, aparece como enviado e não se repete, nem com o modelo editado', async (_nome, semMarca) => {
        await criarECair(a);
        await reenviar();
        await outbox.processarPendentes();
        if (semMarca) await owner.query('update mensagens_notificacao set tentativa_externa_em = null');
        await owner.query(`update templates_mensagem set nome = nome || ' (outro)' where tenant_id=$1`, [a.tenantId]);
        await concluir();
        expect(saidas()).toEqual(OS_DOIS);
        expect(await avisos(a)).toHaveLength(2);
        expect((await consultas(a))[0].notificacoes).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
      });
    });
  });

  describe('R4-788-11: a fila perdeu o job depois que a entrega foi dada por publicada', () => {
    /** A outbox publicou e encerrou; o job sumiu antes de o worker pegar a mensagem. */
    const perderJobs = (ha = '11 minutes') => owner.query(
      `update outbox_eventos set status='processado', processado_em = now() - $1::interval where tipo='notificacao.enviar'`, [ha]);
    const comecou = () => owner.query(`update agenda_consultas set inicio_em = now() - interval '1 hour', fim_em = now()`);
    const envelhecerMensagens = () => owner.query(`update mensagens_notificacao set criado_em = criado_em - interval '11 minutes'`);
    const fila = () => jest.spyOn(comunicacoes as unknown as { enfileirarNotificacao: (...x: unknown[]) => Promise<void> }, 'enfileirarNotificacao');
    const comRedis = async (acao: () => Promise<void>) => {
      process.env.REDIS_URL = 'redis://sintetico.invalid';
      try { await acao(); } finally { delete process.env.REDIS_URL; }
    };

    it('aviso reenviado com o pedido aberto: a recuperação o entrega uma vez', async () => {
      await criarECair(a);
      await agenda.reprocessarIntegracoes(a.tenantId, (await consultas(a))[0].id, a.admin);
      await perderJobs();
      await envelhecer();
      await rodadas();
      expect(enviados).toEqual([]);
      expect(await conferencias()).toEqual(['processado']);
      await outbox.recuperarAvisosParados();
      await outbox.recuperarAvisosParados();
      expect(saidas()).toEqual(OS_DOIS);
      expect(await avisos(a)).toHaveLength(2);
    });

    it('com a fila no ar, recupera o job pelo mesmo id; sem resposta dela, não envia direto e espera a próxima rodada', async () => {
      await criar(a, await ficha(a));
      const mensagens = (await avisos(a)).map((aviso) => aviso.id).sort();
      await perderJobs();
      const processar = jest.spyOn(worker, 'processarMensagem');
      try {
        await comRedis(async () => {
          const enfileirar = fila().mockRejectedValue(new Error('fila fora'));
          try {
            // Uma falha da fila basta: o resto da rodada não espera por ela. A rodada seguinte começa pelo outro aviso.
            await outbox.recuperarAvisosParados();
            expect(enfileirar).toHaveBeenCalledTimes(1);
            await outbox.recuperarAvisosParados();
            expect(enfileirar.mock.calls.map(([, mensagemId]) => mensagemId).sort()).toEqual(mensagens);
            enfileirar.mockClear();
            enfileirar.mockResolvedValue(undefined);
            await outbox.recuperarAvisosParados();
            expect(enfileirar.mock.calls.map(([tenantId, mensagemId, retomar]) => [tenantId, mensagemId, retomar]).sort()).toEqual(mensagens.map((mensagem) => [a.tenantId, mensagem, true]));
          } finally { enfileirar.mockRestore(); }
        });
        // O job que a fila ainda guarda é o único a enviar.
        expect(processar).not.toHaveBeenCalled();
      } finally { processar.mockRestore(); }
    });

    it.each([
      ['falhou com a resposta perdida', 'falhou', 'now()'],
      ['falhou antes do provedor', 'falhou', 'null'],
      ['já teve tentativa e a central reabriu', 'pendente', 'now()']
    ])('R4-788-12: reenvio que %s entre a busca e o envio direto fica como está', async (_nome, status, tentativa) => {
      await criarECair(a);
      const [{ id }] = await consultas(a);
      await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
      await remarcar(a);
      // O aviso do horário novo substitui o outro e leva a autorização explícita, que vale para uma tentativa.
      await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
      const explicitos = () => owner.query('select status from mensagens_notificacao where reenvio_explicito');
      expect(await explicitos()).toEqual([{ status: 'pendente' }, { status: 'pendente' }]);
      await perderJobs();
      const original = worker.processarMensagem.bind(worker);
      const processar = jest.spyOn(worker, 'processarMensagem').mockImplementation(async (...x) => {
        await owner.query(`update mensagens_notificacao set status='${status}', tentativa_externa_em=${tentativa} where id=$1 and reenvio_explicito`, [x[1]]);
        await original(...x);
      });
      try {
        await outbox.recuperarAvisosParados();
        expect(processar).toHaveBeenCalledTimes(2);
      } finally { processar.mockRestore(); }
      expect(tentativas).toEqual([]);
      expect(await explicitos()).toEqual([{ status }, { status }]);
    });

    it.each([['futura', false], ['que já começou', true]])('aviso de cancelamento de consulta %s também é recuperado (R4-788-13)', async (_nome, passada) => {
      const { id } = await criar(a, await ficha(a));
      await rodadas();
      await owner.query(passada ? `update agenda_consultas set inicio_em = now() - interval '1 hour', fim_em = now()` : 'select 1');
      await agenda.cancelarConsulta(a.tenantId, id, {}, a.admin);
      await perderJobs();
      await outbox.recuperarAvisosParados();
      expect(saidas()).toEqual([...OS_DOIS, 'email:cancelamento', 'whatsapp:cancelamento'].sort());
    });

    it('R4-788-14: com mais de 20 avisos parados e os jobs ainda na fila, cada rodada continua de onde a anterior parou', async () => {
      for (let i = 0; i < 11; i += 1) await criar(a, await ficha(a));
      await criar(b, await ficha(b));
      await perderJobs();
      const deA = (await avisos(a)).map(({ id }) => id).sort();
      const deB = (await avisos(b)).map(({ id }) => id).sort();
      await comRedis(async () => {
        const enfileirar = fila().mockResolvedValue(undefined);
        const vistos = (c: Clinica) => enfileirar.mock.calls.filter(([tenantId]) => tenantId === c.tenantId).map(([, id]) => id as string);
        try {
          await outbox.recuperarAvisosParados();
          expect(vistos(a)).toHaveLength(20);
          expect(vistos(b).sort()).toEqual(deB);
          await outbox.recuperarAvisosParados();
          expect(vistos(a)).toHaveLength(40);
          // Os que faltavam vêm primeiro, e a volta recomeça do início.
          expect(vistos(a).slice(0, 22).sort()).toEqual(deA);
          expect(vistos(a).slice(22, 40)).toEqual(vistos(a).slice(0, 18));
        } finally { enfileirar.mockRestore(); }
      });
    });

    it.each([
      ['a entrega foi publicada há pouco', () => perderJobs('9 minutes')],
      ['a entrega ainda está na outbox', async () => undefined],
      ['a entrega falhou e já aparece na central', () => owner.query(`update outbox_eventos set status='falhou' where tipo='notificacao.enviar'`)],
      ['o provedor já foi chamado', async () => { await perderJobs(); await owner.query('update mensagens_notificacao set tentativa_externa_em = now()'); }],
      ['a mensagem falhou', async () => { await perderJobs(); await owner.query(`update mensagens_notificacao set status='falhou'`); }],
      ['a mensagem é antiga', async () => { await perderJobs(); await owner.query(`update mensagens_notificacao set criado_em = now() - interval '8 days'`); }],
      ['a consulta já começou, mas a entrega acabou de ser publicada', async () => { await perderJobs('9 minutes'); await comecou(); }],
      ['a consulta já começou, mas a entrega ainda está na outbox', async () => { await comecou(); }]
    ])('não mexe quando %s', async (_nome, preparar) => {
      await criar(a, await ficha(a));
      await preparar();
      const antes = await avisos(a);
      const processar = jest.spyOn(worker, 'processarMensagem');
      try {
        await outbox.recuperarAvisosParados();
        expect(processar).not.toHaveBeenCalled();
      } finally { processar.mockRestore(); }
      expect(await avisos(a)).toEqual(antes);
    });

    it('a consulta mudou enquanto o aviso estava parado: ele não sai; a ficha em eliminação também o segura', async () => {
      await criar(a, await ficha(a));
      await criar(b, await ficha(b));
      await perderJobs();
      await remarcar(a);
      await owner.query(`update pacientes set status_ciclo_vida='DELETION_PENDING' where tenant_id=$1`, [b.tenantId]);
      try {
        await outbox.recuperarAvisosParados();
        expect(tentativas).toEqual([]);
        expect([...await avisos(a), ...await avisos(b)].map(({ status }) => status)).toEqual(['cancelado', 'cancelado', 'cancelado', 'cancelado']);
      } finally {
        await owner.query(`update pacientes set status_ciclo_vida='ACTIVE' where tenant_id=$1`, [b.tenantId]);
      }
    });

    describe('R4-788-17: a fila está fora e o horário da consulta se aproxima', () => {
      const parado = { status: 'pendente', motivo: 'envio_parado' };

      it('a agenda mostra que o aviso está parado; quando a fila volta e ele sai, mostra o envio', async () => {
        const { id } = await criar(a, await ficha(a));
        expect((await naTela(a)).email).toEqual({ status: 'pendente', mensagemId: expect.any(String) });
        await perderJobs();
        // Mensagem de poucos minutos ainda está no caminho normal.
        expect((await naTela(a)).email).not.toHaveProperty('motivo');
        await envelhecerMensagens();
        // Nem a mensagem antiga cuja entrega acabou de ser publicada, ou de ser aberta de novo.
        await perderJobs('9 minutes');
        expect((await naTela(a)).email).not.toHaveProperty('motivo');
        await owner.query(`update outbox_eventos set status='pendente', processado_em = null where tipo='notificacao.enviar'`);
        expect((await naTela(a)).email).not.toHaveProperty('motivo');
        await perderJobs();
        await comRedis(async () => {
          const enfileirar = fila().mockRejectedValue(new Error('fila fora'));
          try { await outbox.recuperarAvisosParados(); } finally { enfileirar.mockRestore(); }
        });
        expect(await naTela(a)).toMatchObject({ email: parado, whatsapp: parado });
        const feed = await agenda.listarFeed(a.tenantId, { inicioEm: '2031-01-01T00:00:00Z', fimEm: '2033-01-01T00:00:00Z' } as never, a.admin);
        expect(feed).toEqual([expect.objectContaining({ id, notificacoes: expect.objectContaining({ email: expect.objectContaining(parado) }) })]);
        // É só leitura: o resumo gravado não muda.
        expect((await resumo(id)).email).not.toHaveProperty('motivo');
        // Quem acaba de reenviar com sucesso vê o aviso na fila, e não parado.
        const reenfileirar = fila().mockResolvedValue(undefined);
        try {
          const resposta = await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
          expect(resposta.notificacoes).toMatchObject({ email: { status: 'pendente' }, whatsapp: { status: 'pendente' } });
          expect(JSON.stringify(resposta.notificacoes)).not.toContain('envio_parado');
        } finally { reenfileirar.mockRestore(); }
        await outbox.recuperarAvisosParados();
        expect(saidas()).toEqual(OS_DOIS);
        expect(await naTela(a)).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
      });

      it('reenviar com a fila fora mostra a falha; se o aviso sair depois, a agenda mostra o envio', async () => {
        const { id } = await criar(a, await ficha(a));
        await perderJobs();
        await envelhecerMensagens();
        const enfileirar = fila().mockRejectedValue(new Error('fila fora'));
        try { await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin); } finally { enfileirar.mockRestore(); }
        expect(await naTela(a)).toMatchObject({ email: { status: 'falhou' }, whatsapp: { status: 'falhou' } });
        await outbox.recuperarAvisosParados();
        expect(saidas()).toEqual(OS_DOIS);
        expect(await naTela(a)).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
      });

      it.each([['pendente', false], ['em falha, depois de um reenvio sem fila', true]])('o horário passou: com o resumo %s, a rodada registra o motivo e nada sai, nem quando a fila volta', async (_nome, reenviado) => {
        const { id } = await criar(a, await ficha(a));
        await criar(b, await ficha(b));
        await perderJobs();
        await envelhecerMensagens();
        if (reenviado) {
          const enfileirar = fila().mockRejectedValue(new Error('fila fora'));
          try { await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin); } finally { enfileirar.mockRestore(); }
        }
        await owner.query(`update agenda_consultas set inicio_em = now() - interval '1 hour', fim_em = now() where id=$1`, [id]);
        const passada = { status: 'ignorado', motivo: 'consulta_passada' };
        // O registro não depende da fila.
        await comRedis(async () => {
          const enfileirar = fila().mockRejectedValue(new Error('fila fora'));
          try { await outbox.recuperarAvisosParados(); } finally { enfileirar.mockRestore(); }
        });
        expect(await owner.query('select status, erro from mensagens_notificacao where tenant_id=$1', [a.tenantId]))
          .toEqual([{ status: 'cancelado', erro: 'consulta_passada' }, { status: 'cancelado', erro: 'consulta_passada' }]);
        expect((await avisos(b)).map(({ status }) => status)).toEqual(['pendente', 'pendente']);
        expect(await naTela(a)).toMatchObject({ email: passada, whatsapp: passada });
        for (const { id: mensagem } of await avisos(a)) await worker.process({ data: { tenantId: a.tenantId, mensagemId: mensagem }, attemptsMade: 0 } as never);
        expect(tentativas).toEqual([]);
      });

      it('o cancelamento que ficou parado não é encerrado pelo horário', async () => {
        const { id } = await criar(a, await ficha(a));
        await rodadas();
        await comecou();
        await agenda.cancelarConsulta(a.tenantId, id, {}, a.admin);
        await perderJobs();
        await envelhecerMensagens();
        expect(await naTela(a)).toMatchObject({ email: { status: 'enviado' }, cancelamentoEmail: parado, cancelamentoWhatsapp: parado });
        await outbox.recuperarAvisosParados();
        expect(saidas()).toEqual([...OS_DOIS, 'email:cancelamento', 'whatsapp:cancelamento'].sort());
        expect(await naTela(a)).toMatchObject({ cancelamentoEmail: { status: 'enviado' }, cancelamentoWhatsapp: { status: 'enviado' } });
      });

      it('o aviso suprimido porque a consulta mudou aparece como não enviado, e o reenvio manda o atual', async () => {
        const { id } = await criar(a, await ficha(a));
        const novo = await remarcar(a);
        await outbox.processarPendentes();
        expect(enviados).toEqual([]);
        expect(await naTela(a)).toMatchObject({ email: { status: 'falhou' }, whatsapp: { status: 'falhou' } });
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await outbox.processarPendentes();
        expect(horarios).toEqual([novo, novo]);
      });
    });

    describe('R4-788-16: a nova tentativa do mesmo job não repete um envio que pode ter chegado', () => {
      /** O BullMQ repete o job até três vezes enquanto ele falhar. */
      const executarJob = async (mensagemId: string) => {
        for (let attemptsMade = 0; attemptsMade < 3; attemptsMade += 1) {
          try { return await worker.process({ data: { tenantId: a.tenantId, mensagemId }, attemptsMade } as never); } catch { /* nova tentativa */ }
        }
      };
      const recuperado = async () => {
        await criar(a, await ficha(a));
        await perderJobs();
        await comRedis(async () => {
          const enfileirar = fila().mockResolvedValue(undefined);
          try { await outbox.recuperarAvisosParados(); } finally { enfileirar.mockRestore(); }
        });
        return (await avisos(a)).map(({ id }) => id);
      };

      it('resposta perdida: uma chamada só, a falha aparece na agenda e na central, e só um novo pedido reenvia', async () => {
        const ids = await recuperado();
        provedorFora = true;
        for (const id of ids) await executarJob(id);
        expect(tentativas).toHaveLength(2);
        expect((await avisos(a)).map(({ status }) => status)).toEqual(['falhou', 'falhou']);
        const [{ id }] = await consultas(a);
        expect(await naTela(a)).toMatchObject({ email: { status: 'falhou', erro: expect.stringContaining('pode ter chegado') } });
        // O pedido da clínica vale para uma tentativa, também com três execuções do job.
        const enfileirar = fila().mockResolvedValue(undefined);
        try { await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin); } finally { enfileirar.mockRestore(); }
        for (const mensagem of ids) await executarJob(mensagem);
        expect(tentativas).toHaveLength(4);
        provedorFora = false;
        for (const mensagem of ids) await executarJob(mensagem);
        expect(tentativas).toHaveLength(4);
        expect(enviados).toEqual([]);
      });

      it('sem fila configurada, a repetição da outbox também não reenvia', async () => {
        await criar(a, await ficha(a));
        provedorFora = true;
        for (let i = 0; i < 6; i += 1) await outbox.processarPendentes();
        expect(tentativas).toHaveLength(2);
        expect((await avisos(a)).map(({ status }) => status)).toEqual(['falhou', 'falhou']);
      });

      it('o provedor recusou ou nem foi chamado: a nova tentativa do job continua', async () => {
        const ids = await recuperado();
        provedorFora = new FalhaSemEnvio('recusado');
        await expect(worker.process({ data: { tenantId: a.tenantId, mensagemId: ids[0] }, attemptsMade: 0 } as never)).rejects.toThrow('recusado');
        expect(await um('select status, tentativa_externa_em from mensagens_notificacao where id=$1', [ids[0]])).toEqual({ status: 'falhou', tentativa_externa_em: null });
        provedorFora = false;
        for (const id of ids) await executarJob(id);
        expect(saidas()).toEqual(OS_DOIS);
      });
    });

    describe('R4-788-19: o banco cai depois que o provedor recebeu o aviso', () => {
      const job = (mensagemId: string, attemptsMade = 0) => worker.process({ data: { tenantId: a.tenantId, mensagemId }, attemptsMade } as never);
      /** O BullMQ repete o job até três vezes enquanto ele falhar. */
      const executarJob = async (mensagemId: string) => {
        for (let feitas = 0; feitas < 3; feitas += 1) try { return await job(mensagemId, feitas); } catch { /* nova tentativa */ }
      };
      const doEmail = async () => { await criar(a, await ficha(a)); return (await avisos(a)).find(({ canal }) => canal === 'email')!.id; };
      const linha = (id: string) => um('select status, tentativa_externa_em is not null as tentou, reenvio_explicito, enviado_em is not null as datado from mensagens_notificacao where id=$1', [id]);
      /** Recusa a gravação da mensagem reservada; devolve quem volta ao normal. */
      const recusarResultado = async (condicao = 'true') => {
        await owner.query(`create or replace function recusar_resultado_sintetico() returns trigger language plpgsql as $f$
          begin if old.status = 'processando' and old.tentativa_externa_em is not null and (${condicao}) then raise exception 'gravacao recusada'; end if; return new; end $f$`);
        await owner.query('create trigger recusar_resultado_sintetico before update on mensagens_notificacao for each row execute function recusar_resultado_sintetico()');
        return () => owner.query('drop trigger recusar_resultado_sintetico on mensagens_notificacao');
      };
      const derrubarConexao = () => owner.query(`select pg_terminate_backend(pid) from pg_stat_activity where usename='avisos_transacao_runtime'`);
      const vencerReserva = () => owner.query(`update mensagens_notificacao set tentativa_externa_em = tentativa_externa_em - interval '11 minutes' where status='processando'`);
      /** Roda `acao` entre a transação que reserva a tentativa e a que envia. */
      const entreReservaEEnvio = async (id: string, acao: () => Promise<unknown>) => {
        const original = executor.executar.bind(executor);
        let feito = false;
        const espiao = jest.spyOn(executor, 'executar').mockImplementation(async (...x: Parameters<typeof original>) => {
          if (!feito && (await linha(id)).status === 'processando') { feito = true; await acao(); }
          return original(...x);
        });
        try { await executarJob(id); } finally { espiao.mockRestore(); }
        expect(feito).toBe(true);
      };

      it('a reserva da tentativa já está gravada quando o provedor é chamado', async () => {
        const id = await doEmail();
        let vista: unknown;
        depoisDeAceitar = async () => { vista = await linha(id); };
        await executarJob(id);
        expect(vista).toEqual({ status: 'processando', tentou: true, reenvio_explicito: false, datado: false });
        expect(await linha(id)).toEqual({ status: 'enviado', tentou: true, reenvio_explicito: false, datado: true });
      });

      it('a conexão cai com a resposta do provedor a caminho: o envio é registrado e o job não repete', async () => {
        const id = await doEmail();
        depoisDeAceitar = derrubarConexao;
        // O envio ficou registrado, então o job termina bem.
        await expect(job(id)).resolves.toBeUndefined();
        await outbox.processarPendentes();
        expect(tentativas).toHaveLength(2);
        expect(enviados.filter((envio) => envio.startsWith('email'))).toHaveLength(1);
        expect(await linha(id)).toEqual({ status: 'enviado', tentou: true, reenvio_explicito: false, datado: true });
      });

      it('nem o registro do envio passa: nada se repete, a rodada o dá como não confirmado, e só um pedido reenvia', async () => {
        const id = await doEmail();
        const [consulta] = await consultas(a);
        const normalizar = await recusarResultado();
        try {
          await executarJob(id);
          await outbox.recuperarAvisosParados();
          expect(await linha(id)).toMatchObject({ status: 'processando', tentou: true });
          expect((await naTela(a)).email).toMatchObject({ status: 'pendente' });
        } finally { await normalizar(); }
        await vencerReserva();
        // A agenda já avisa antes da rodada, e a rodada registra o desfecho.
        const naoConfirmado = { status: 'falhou', erro: expect.stringContaining('pode ter chegado') };
        expect((await naTela(a)).email).toMatchObject(naoConfirmado);
        await outbox.recuperarAvisosParados();
        expect(await linha(id)).toMatchObject({ status: 'falhou', tentou: true, reenvio_explicito: false });
        expect((await naTela(a)).email).toMatchObject(naoConfirmado);
        expect((await um(`select count(*)::int as n from notificacoes where recurso_id=$1`, [id])).n).toBeGreaterThan(0);
        for (let i = 0; i < 3; i += 1) await executarJob(id);
        expect(enviados.filter((envio) => envio.startsWith('email'))).toHaveLength(1);

        await agenda.reprocessarIntegracoes(a.tenantId, consulta.id, a.admin);
        await executarJob(id);
        expect(enviados.filter((envio) => envio.startsWith('email'))).toHaveLength(2);
        expect(await linha(id)).toMatchObject({ status: 'enviado' });
      });

      it('o reenvio pedido pela clínica também vale para uma chamada só', async () => {
        const id = await doEmail();
        provedorFora = true;
        await executarJob(id);
        provedorFora = false;
        await agenda.reprocessarIntegracoes(a.tenantId, (await consultas(a))[0].id, a.admin);
        const normalizar = await recusarResultado(`new.status = 'enviado'`);
        try {
          await executarJob(id);
          await executarJob(id);
        } finally { await normalizar(); }
        await vencerReserva();
        await outbox.recuperarAvisosParados();
        await executarJob(id);
        expect(enviados.filter((envio) => envio.startsWith('email'))).toHaveLength(1);
      });

      it('sem resposta do provedor e sem gravar a falha: não repete', async () => {
        const id = await doEmail();
        provedorFora = true;
        const normalizar = await recusarResultado();
        try { await executarJob(id); } finally { await normalizar(); }
        expect(tentativas).toHaveLength(1);
        await vencerReserva();
        await outbox.recuperarAvisosParados();
        await executarJob(id);
        expect(tentativas).toHaveLength(1);
        expect(await linha(id)).toMatchObject({ status: 'falhou', tentou: true });
      });

      it('o banco cai antes da chamada: a reserva volta atrás, e o job envia uma vez', async () => {
        const id = await doEmail();
        const alvo = worker as unknown as { guardaAvisoConsulta(...x: unknown[]): Promise<unknown> };
        const original = alvo.guardaAvisoConsulta.bind(worker);
        let chamadas = 0;
        const espiao = jest.spyOn(alvo, 'guardaAvisoConsulta').mockImplementation(async (...x) => {
          chamadas += 1;
          if (chamadas === 2) await derrubarConexao();
          return original(...x);
        });
        try { await executarJob(id); } finally { espiao.mockRestore(); }
        expect(chamadas).toBeGreaterThan(2);
        expect(enviados).toEqual(['email:agendamento']);
        expect(await linha(id)).toMatchObject({ status: 'enviado' });
      });

      it('a conexão cai sem resposta do provedor: fica não confirmado na hora, com o aviso na central', async () => {
        const id = await doEmail();
        provedorFora = true;
        aoTentar = derrubarConexao;
        await executarJob(id);
        expect(tentativas).toHaveLength(1);
        expect(await linha(id)).toEqual({ status: 'falhou', tentou: true, reenvio_explicito: false, datado: false });
        expect((await um('select count(*)::int as n from notificacoes where recurso_id=$1', [id])).n).toBeGreaterThan(0);
      });

      it('a conexão cai, e a recusa do provedor prova que nada saiu: o job tenta de novo', async () => {
        const id = await doEmail();
        aoTentar = async () => {
          aoTentar = async () => undefined;
          await derrubarConexao();
          throw new FalhaSemEnvio('recusado');
        };
        await expect(job(id)).rejects.toThrow();
        expect(await linha(id)).toEqual({ status: 'pendente', tentou: false, reenvio_explicito: false, datado: false });
        await executarJob(id);
        expect(await linha(id)).toMatchObject({ status: 'enviado' });
        expect(enviados).toHaveLength(1);
      });

      it('a conexão cai e a ficha é eliminada antes do registro: a linha eliminada não é reescrita', async () => {
        const id = await doEmail();
        depoisDeAceitar = async () => {
          await derrubarConexao();
          await owner.query(`update mensagens_notificacao set status='cancelado', erro='ficha_indisponivel', payload='{}' where id=$1`, [id]);
        };
        await executarJob(id);
        expect(await um('select status, erro, payload from mensagens_notificacao where id=$1', [id])).toEqual({ status: 'cancelado', erro: 'ficha_indisponivel', payload: {} });
        expect(enviados).toHaveLength(1);
      });

      it('o banco cai antes da chamada de um reenvio: a mensagem volta como estava, com a autorização', async () => {
        const id = await doEmail();
        provedorFora = true;
        await executarJob(id);
        provedorFora = false;
        await agenda.reprocessarIntegracoes(a.tenantId, (await consultas(a))[0].id, a.admin);
        const antes = { status: 'falhou', tentou: true, reenvio_explicito: true, datado: false };
        await owner.query(`update mensagens_notificacao set status='falhou', reenvio_explicito=true, tentativa_externa_em='2030-01-01T00:00:00Z' where id=$1`, [id]);
        const alvo = worker as unknown as { guardaAvisoConsulta(...x: unknown[]): Promise<unknown> };
        const original = alvo.guardaAvisoConsulta.bind(worker);
        let chamadas = 0;
        const espiao = jest.spyOn(alvo, 'guardaAvisoConsulta').mockImplementation(async (...x) => {
          chamadas += 1;
          if (chamadas === 2) await derrubarConexao();
          return original(...x);
        });
        try { await expect(job(id)).rejects.toThrow(); } finally { espiao.mockRestore(); }
        expect(await linha(id)).toEqual(antes);
        expect((await um('select tentativa_externa_em from mensagens_notificacao where id=$1', [id])).tentativa_externa_em).toEqual(new Date('2030-01-01T00:00:00Z'));
        expect(enviados).toEqual([]);
      });

      it.each([
        ['encerrada pela rodada', `status='falhou'`],
        ['de outra tentativa', `tentativa_externa_em = tentativa_externa_em + interval '1 second'`]
      ])('entre a reserva e a chamada, a linha ficou %s: quem reservou antes não envia', async (_nome, mudanca) => {
        const id = await doEmail();
        await entreReservaEEnvio(id, () => owner.query(`update mensagens_notificacao set ${mudanca} where id=$1`, [id]));
        expect(tentativas).toEqual([]);
        expect(await linha(id)).toMatchObject({ tentou: true });
      });

      it('a consulta muda entre a reserva e a chamada: nada sai, e a marca da tentativa não fica', async () => {
        const id = await doEmail();
        await entreReservaEEnvio(id, () => owner.query(`update agenda_consultas set inicio_em = inicio_em + interval '1 day', fim_em = fim_em + interval '1 day'`));
        expect(tentativas).toEqual([]);
        expect(await linha(id)).toEqual({ status: 'cancelado', tentou: false, reenvio_explicito: false, datado: false });
      });

      it('a ficha entra em eliminação entre a reserva e a chamada: nada sai', async () => {
        const id = await doEmail();
        await entreReservaEEnvio(id, () => owner.query(`update pacientes set status_ciclo_vida='DELETION_PENDING' where status_ciclo_vida='ACTIVE'`));
        expect(tentativas).toEqual([]);
        expect(await linha(id)).toMatchObject({ status: 'cancelado', tentou: false });
      });

      it('a rodada só encerra a reserva vencida que ninguém está usando, da própria clínica', async () => {
        const id = await doEmail();
        await owner.query(`update mensagens_notificacao set status='processando', tentativa_externa_em = now() - interval '9 minutes' where id=$1`, [id]);
        await outbox.recuperarAvisosParados();
        expect(await linha(id)).toMatchObject({ status: 'processando' });
        const livre = (await avisos(a)).find(({ canal }) => canal === 'whatsapp')!.id;
        await owner.query(`update mensagens_notificacao set status='processando', tentativa_externa_em = now() where id=$1`, [livre]);
        await vencerReserva();
        const trava = owner.createQueryRunner();
        await trava.startTransaction();
        try {
          await trava.query('select 1 from mensagens_notificacao where id=$1 for update', [id]);
          await outbox.recuperarAvisosParados();
          expect(await linha(id)).toMatchObject({ status: 'processando' });
          // A que está em uso não segura as outras.
          expect(await linha(livre)).toMatchObject({ status: 'falhou', tentou: true });
        } finally { await trava.rollbackTransaction(); await trava.release(); }
        // Mensagem que não é aviso da agenda tem a própria reconciliação.
        const { id: outra } = await um(`insert into mensagens_notificacao(tenant_id,canal_id,status,payload,tentativa_externa_em)
          select tenant_id, canal_id, 'processando', '{}', now() - interval '1 hour' from mensagens_notificacao where id=$1 returning id`, [id]);
        await outbox.recuperarAvisosParados();
        expect(await linha(outra)).toMatchObject({ status: 'processando' });
        expect(await linha(id)).toMatchObject({ status: 'falhou', tentou: true });
      });
    });

    it('R4-788-20: o reenvio falhou na fila, e o aviso saiu depois sem confirmação: a agenda diz que pode ter chegado', async () => {
      const { id } = await criar(a, await ficha(a));
      await perderJobs();
      await envelhecerMensagens();
      const enfileirar = fila().mockRejectedValue(new Error('fila fora'));
      try { await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin); } finally { enfileirar.mockRestore(); }
      // Antes de qualquer tentativa, a falha da fila ainda descreve o que aconteceu.
      expect((await naTela(a)).email).toEqual({ status: 'falhou', mensagemId: expect.any(String), erro: 'fila fora' });
      // Falha antes do provedor: nada saiu, e a explicação gravada continua valendo.
      const situar = (mudanca: string) => owner.query(`update mensagens_notificacao set ${mudanca} where canal_id in (select id from canais_notificacao where tipo='email')`);
      await situar(`status='falhou'`);
      expect((await naTela(a)).email).toMatchObject({ status: 'falhou', erro: 'fila fora' });
      // Em envio: a falha da fila já passou.
      await situar(`status='processando', tentativa_externa_em=now()`);
      expect((await naTela(a)).email).toEqual({ status: 'pendente', mensagemId: expect.any(String) });
      await situar(`status='pendente', tentativa_externa_em=null`);
      provedorFora = true;
      await outbox.recuperarAvisosParados();
      expect(tentativas).toHaveLength(2);
      const naoConfirmado = { status: 'falhou', erro: expect.stringContaining('pode ter chegado') };
      expect(await naTela(a)).toMatchObject({ email: naoConfirmado, whatsapp: naoConfirmado });
      // Só leitura: o que está gravado na consulta não muda.
      expect((await resumo(id)).email?.erro).toBe('fila fora');
    });
  });

  describe('R4-788-18: o WhatsApp do aviso foi associado a outra ficha', () => {
    const X = '5500000000001', Y = '5500000000002';
    const comContato = async (whatsapp?: string) => {
      const id = await ficha(a);
      if (whatsapp) await contato(id, whatsapp);
      return id;
    };
    const contato = (id: string, whatsapp: string) => owner.query('update pacientes set contato_criptografado=$2 where id=$1',
      [id, cripto.criptografar(JSON.stringify({ whatsapp, email: 'paciente@exemplo.test' }))]);
    /** Consulta de `paciente` com o pedido aberto e um reenvio pela tela; depois o contato é associado a `outra`. */
    const associada = async (paciente: string, antesDeAssociar?: () => Promise<unknown>) => {
      depoisDoCommit = cair;
      await expect(criar(a, paciente, { whatsappContato: X })).rejects.toThrow(ServidorCaiu);
      depoisDoCommit = async () => undefined;
      const [{ id }] = await consultas(a);
      await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
      await antesDeAssociar?.();
      const outra = await comContato();
      const { mensagensAtualizadas } = await comunicacoes.associarContatoWhatsapp(a.tenantId, { contato: X, pacienteId: outra } as never, a.admin);
      expect(mensagensAtualizadas).toBe(1);
      return { id, outra };
    };
    const concluir = async () => { await envelhecer(); await rodadas(); };
    const enviadosDe = async (paciente: string) => (await um(
      `select count(*)::int as n from mensagens_notificacao m join canais_notificacao k on k.id=m.canal_id where m.paciente_id=$1 and k.tipo='whatsapp' and m.status='enviado'`, [paciente])).n;
    const reenviar = async (id: string) => { await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin); await rodadas(); };

    it('o contato continua sendo o da ficha da consulta: sai um aviso novo, em nome dela, uma vez', async () => {
      const paciente = await comContato(X);
      const { id, outra } = await associada(paciente);
      await concluir();
      await rodadas();
      expect(saidas()).toEqual(OS_DOIS);
      expect(destinos).toContain(X);
      expect(await enviadosDe(paciente)).toBe(1);
      expect(await enviadosDe(outra)).toBe(0);
      expect(await conferencias()).toEqual(['processado']);
      const [{ id: vigente }] = await owner.query(`select m.id from mensagens_notificacao m join canais_notificacao k on k.id=m.canal_id where k.tipo='whatsapp' and m.status='enviado'`);
      expect((await resumo(id)).whatsapp?.mensagemId).toBe(vigente);
    });

    it('a ficha tem outro contato: nada sai sozinho, a agenda avisa, e o reenvio usa o contato da ficha', async () => {
      const paciente = await comContato(Y);
      const { id } = await associada(paciente);
      await concluir();
      expect(saidas()).toEqual(['email:agendamento']);
      expect((await resumo(id)).whatsapp).toEqual({ status: 'falhou', mensagemId: expect.any(String), erro: expect.stringContaining('associado a outro paciente') });
      await reenviar(id);
      expect(saidas()).toEqual(OS_DOIS);
      expect(destinos).toContain(Y);
      expect(destinos).not.toContain(X);
      expect(await enviadosDe(paciente)).toBe(1);
      // R4-788-30: a consulta fica com uma origem só, sem perder o resto.
      const { payload } = await um('select payload from agenda_consultas');
      expect(payload).toMatchObject({ whatsappContatoConfirmado: Y, whatsappContato: X, emailContatoConfirmado: 'paciente@exemplo.test', pacienteNome: expect.any(String) });
      expect(payload).not.toHaveProperty('whatsappContatoDigitado');
      // Depois disso, reenviar de novo não repete.
      await reenviar(id);
      expect(saidas()).toEqual(OS_DOIS);
    });

    it('a ficha tem outro contato e o reenvio vem antes de a fila andar: só o contato da ficha recebe', async () => {
      const paciente = await comContato(Y);
      const { id } = await associada(paciente);
      await reenviar(id);
      await concluir();
      expect(saidas()).toEqual(OS_DOIS);
      expect(destinos).toContain(Y);
      expect(destinos).not.toContain(X);
      expect(await enviadosDe(paciente)).toBe(1);
      expect((await resumo(id)).whatsapp).toMatchObject({ status: 'enviado' });
    });

    it('sem o aviso no resumo, o pedido aberto o encontra pela chave e também não envia', async () => {
      const { id } = await associada(await comContato(Y));
      await owner.query(`update agenda_consultas set notificacoes='{}'`);
      await concluir();
      expect(saidas()).toEqual(['email:agendamento']);
      expect((await resumo(id)).whatsapp).toMatchObject({ status: 'falhou', erro: expect.stringContaining('associado a outro paciente') });
    });

    it('a ficha não tem contato: o reenvio não manda para o número da outra pessoa até alguém preencher', async () => {
      const paciente = await comContato();
      const { id } = await associada(paciente);
      await concluir();
      await reenviar(id);
      expect(saidas()).toEqual(['email:agendamento']);
      expect((await resumo(id)).whatsapp).toMatchObject({ status: 'falhou', erro: expect.stringContaining('associado a outro paciente') });
      await contato(paciente, Y);
      await reenviar(id);
      expect(saidas()).toEqual(OS_DOIS);
      expect(destinos).not.toContain(X);
    });

    it.each([
      ['depois', 'outro contato', true, Y], ['antes', 'outro contato', false, Y], ['antes', 'o mesmo contato', false, X]
    ] as const)('associado depois de sair, com o reenvio %s de o pedido fechar e a ficha com %s: o envio vale, nada se repete', async (_nome, _ficha, fechar, naFicha) => {
      const { id } = await associada(await comContato(naFicha), () => outbox.processarPendentes());
      if (fechar) await concluir();
      await reenviar(id);
      await concluir();
      // O contato digitado à parte não é trocado pelo da ficha quando o aviso já saiu.
      expect((await um('select payload from agenda_consultas')).payload.whatsappContatoConfirmado).toBe(naFicha === X ? X : undefined);
      expect(saidas()).toEqual(OS_DOIS);
      expect(await resumo(id)).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
    });

    it('associado depois da emissão: o worker não envia, e a agenda mostra que falta', async () => {
      const paciente = await comContato(X);
      const { id } = await criar(a, paciente, { whatsappContato: X });
      await comunicacoes.associarContatoWhatsapp(a.tenantId, { contato: X, pacienteId: await comContato() } as never, a.admin);
      await outbox.processarPendentes();
      expect(saidas()).toEqual(['email:agendamento']);
      const tela = (await agenda.listarConsultas(a.tenantId, a.admin))[0].notificacoes as Resumo;
      expect(tela).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'falhou' } });
      await reenviar(id);
      expect(saidas()).toEqual(OS_DOIS);
      expect(await enviadosDe(paciente)).toBe(1);
    });

    describe('R4-788-21: o contato muda depois da conferência', () => {
      const Z = '5500000000003';
      /** Roda `acao` logo antes de a agenda gravar o aviso substituto. */
      const antesDeGravar = (acao: () => Promise<unknown>) => {
        const original = comunicacoes.dispararAvisoAgenda.bind(comunicacoes);
        const espiao = jest.spyOn(comunicacoes, 'dispararAvisoAgenda').mockImplementation(async (...x) => {
          espiao.mockImplementation(original);
          await acao();
          return original(...x);
        });
        return espiao;
      };

      it.each([['Y', Y], ['X', X]])('entre a conferência e a gravação, a ficha recebe outro contato e %s passa a outra: nada vai para ele', async (_nome, conferido) => {
        const paciente = await comContato(conferido);
        const { id } = await associada(paciente);
        const espiao = antesDeGravar(async () => { await contato(paciente, Z); await comContato(conferido); });
        try { await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin); } finally { espiao.mockRestore(); }
        await outbox.processarPendentes();
        // R4-788-38: o próprio reenvio refaz o canal com o contato novo, e a rodada não repete.
        expect(saidas()).toEqual(OS_DOIS);
        expect((await naTela(a)).whatsapp).toMatchObject({ status: 'enviado' });
        await concluir();
        expect(destinos).not.toContain(X);
        expect(destinos).not.toContain(conferido);
        expect(saidas()).toEqual(OS_DOIS);
        expect(destinos).toContain(Z);
        // O e-mail que já saiu não é refeito.
        await reenviar(id);
        expect(saidas()).toEqual(OS_DOIS);
      });

      it.each([['Y', Y], ['X', X]])('depois da gravação e antes do envio, a ficha troca o contato %s: o worker não envia, e o reenvio usa o novo', async (_nome, conferido) => {
        const paciente = await comContato(conferido);
        const { id } = await associada(paciente);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await contato(paciente, Z);
        await outbox.processarPendentes();
        expect(saidas()).toEqual(['email:agendamento']);
        expect((await naTela(a)).whatsapp).toMatchObject({ status: 'falhou' });
        await reenviar(id);
        expect(saidas()).toEqual(OS_DOIS);
        expect(destinos).toContain(Z);
        await concluir();
        expect(saidas()).toEqual(OS_DOIS);
        expect(await enviadosDe(paciente)).toBe(1);
      });

      it('a ficha deixa de aceitar WhatsApp antes do envio: não sai', async () => {
        const paciente = await comContato(Y);
        const { id } = await associada(paciente);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await owner.query('update pacientes set contato_criptografado=$2 where id=$1',
          [paciente, cripto.criptografar(JSON.stringify({ whatsapp: Y, email: 'paciente@exemplo.test', preferencias: { whatsapp: false } }))]);
        await outbox.processarPendentes();
        expect(saidas()).toEqual(['email:agendamento']);
      });

      it('a clínica reenvia antes de o worker ver o contato antigo: o aviso pendente é trocado pelo novo', async () => {
        const paciente = await comContato(Y);
        const { id } = await associada(paciente);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await contato(paciente, Z);
        await reenviar(id);
        expect(saidas()).toEqual(OS_DOIS);
        expect(destinos).toContain(Z);
        expect(destinos).not.toContain(Y);
      });

      it('no pedido automático, o aviso gravado com o contato da ficha também depende dele', async () => {
        const paciente = await comContato(X);
        await associada(paciente);
        await envelhecer();
        await conferencia.processarPendentes();
        await contato(paciente, Z);
        await outbox.processarPendentes();
        expect(saidas()).toEqual(['email:agendamento']);
        expect((await naTela(a)).whatsapp).toMatchObject({ status: 'falhou' });
      });

      it('número dividido entre fichas: o substituto suprimido por troca de contato também não volta para o antigo', async () => {
        const paciente = await comContato(X);
        const { id } = await associada(paciente);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await contato(paciente, Z);
        await outbox.processarPendentes();
        // Consulta sem contato confirmado, como as criadas antes dele: só a marca do aviso anterior diz de onde veio o destino.
        await owner.query(`update agenda_consultas set payload = payload - 'whatsappContatoConfirmado' where id=$1`, [id]);
        await contato(paciente, Y);
        await reenviar(id);
        expect(destinos).toContain(Y);
        expect(destinos).not.toContain(X);
      });

      it('cancelada com o contato confirmado, e a ficha com outro: o aviso de cancelamento vai para o novo, uma vez', async () => {
        const paciente = await comContato(Y);
        const { id } = await associada(paciente);
        await reenviar(id);
        expect(destinos).toContain(Y);
        await contato(paciente, Z);
        destinos = [];
        await agenda.cancelarConsulta(a.tenantId, id, {} as never, a.admin);
        await rodadas();
        const todos = [...OS_DOIS, 'email:cancelamento', 'whatsapp:cancelamento'].sort();
        expect(saidas()).toEqual(todos);
        expect(destinos).toContain(Z);
        expect(destinos).not.toContain(Y);
        await reenviar(id);
        expect(saidas()).toEqual(todos);
      });

      it('consulta remarcada com o contato confirmado, e a ficha com outro: o aviso novo não vai para o antigo', async () => {
        const paciente = await comContato(Y);
        const { id } = await associada(paciente);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await remarcar(a);
        await contato(paciente, Z);
        await outbox.processarPendentes();
        await reenviar(id);
        expect(destinos).toContain(Z);
        expect(destinos).not.toContain(Y);
        expect(destinos).not.toContain(X);
      });

      it('a associação espera a gravação do substituto e leva junto o aviso que nasceu com aquele contato', async () => {
        const { id } = await criar(a, await comContato(), { whatsappContato: X });
        await owner.query(`update templates_mensagem set conteudo='{"revisado":true}' where tenant_id=$1 and canal='whatsapp'`, [a.tenantId]);
        const outra = await comContato();
        const segunda = await new DataSource({ ...runtime.options, extra: { max: 1 } } as DataSourceOptions).initialize();
        let associacao: Promise<unknown> | undefined;
        let esperou = false;
        const alvo = comunicacoes as unknown as { persistirMensagem(...x: unknown[]): Promise<unknown> };
        const original = alvo.persistirMensagem.bind(comunicacoes);
        const espiao = jest.spyOn(alvo, 'persistirMensagem').mockImplementation(async (...x) => {
          espiao.mockImplementation(original);
          const servico = new ServicoComunicacoes(new ExecutorTenant(segunda), {} as never, cripto);
          associacao = servico.associarContatoWhatsapp(a.tenantId, { contato: X, pacienteId: outra } as never, a.admin);
          for (let i = 0; i < 100 && !esperou; i += 1) { esperou = (await esperando()) === 1; await new Promise((r) => setTimeout(r, 20)); }
          return original(...x);
        });
        try {
          await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
          await associacao;
        } finally { espiao.mockRestore(); await segunda.destroy(); }
        expect(esperou).toBe(true);
        await outbox.processarPendentes();
        expect(destinos).not.toContain(X);
      });

      it('o contato digitado no agendamento, diferente do da ficha, continua valendo quando ninguém o associou', async () => {
        const paciente = await comContato(Y);
        await criar(a, paciente, { whatsappContato: X });
        await contato(paciente, Z);
        await outbox.processarPendentes();
        expect(saidas()).toEqual(OS_DOIS);
        expect(destinos).toContain(X);
      });
    });
  });

  describe('R4-788-22: a consulta sabe que o contato é o da ficha', () => {
    const ANTIGO = { email: 'antigo@exemplo.test', whatsapp: '5500000000011' };
    const NOVO = { email: 'novo@exemplo.test', whatsapp: '5500000000022' };
    const contatos = (id: string, dados: object) => owner.query('update pacientes set contato_criptografado=$2 where id=$1',
      [id, cripto.criptografar(JSON.stringify(dados))]);
    const comContatos = async (dados: object = ANTIGO) => { const id = await ficha(a); await contatos(id, dados); return id; };
    const VAZIO = { emailContato: undefined, whatsappContato: undefined };
    const IGUAL = { emailContato: ' Antigo@Exemplo.test', whatsappContato: '+55 (00) 00000-0011' };
    const DIGITADO = { emailContato: 'digitado@exemplo.test', whatsappContato: '5500000000033' };
    const DOIS_DO_CANCELAMENTO = ['email:cancelamento', 'whatsapp:cancelamento'];
    const cancelar = (id: string) => agenda.cancelarConsulta(a.tenantId, id, {} as never, a.admin);
    const reenviar = async (id: string) => { await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin); await rodadas(); };
    const comPedidoAberto = async (paciente: string, extra: Record<string, unknown>) => {
      depoisDoCommit = cair;
      await expect(criar(a, paciente, extra)).rejects.toThrow(ServidorCaiu);
      depoisDoCommit = async () => undefined;
      return (await consultas(a))[0].id;
    };
    const paraONovo = () => expect([...destinos].sort()).toEqual([NOVO.whatsapp, NOVO.email]);

    it.each([['não preenchido', VAZIO], ['preenchido com o mesmo contato', IGUAL]])('campo %s, pedido aberto e a ficha troca o contato: o aviso nasce para o novo', async (_nome, extra) => {
      const paciente = await comContatos();
      await comPedidoAberto(paciente, extra);
      await contatos(paciente, NOVO);
      await comContatos(ANTIGO);
      await envelhecer();
      await rodadas();
      await rodadas();
      paraONovo();
      expect(await naTela(a)).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
      expect(await conferencias()).toEqual(['processado']);
    });

    it.each([['não preenchido', VAZIO], ['preenchido com o mesmo contato', IGUAL]])('campo %s, avisada e cancelada depois da troca: o cancelamento vai para o novo', async (_nome, extra) => {
      const paciente = await comContatos();
      const { id } = await criar(a, paciente, extra);
      await rodadas();
      expect([...destinos].map((destino) => String(destino).replace(/^\+55 .*/, ANTIGO.whatsapp).trim().toLowerCase()).sort()).toEqual([ANTIGO.whatsapp, ANTIGO.email]);
      await contatos(paciente, NOVO);
      destinos = [];
      enviados = [];
      await cancelar(id);
      await rodadas();
      paraONovo();
      expect(saidas()).toEqual(DOIS_DO_CANCELAMENTO);
      await reenviar(id);
      expect(saidas()).toEqual(DOIS_DO_CANCELAMENTO);
    });

    it('a ficha troca o contato entre o cancelamento e o envio: não sai para o antigo, e o reenvio usa o novo', async () => {
      const paciente = await comContatos();
      const { id } = await criar(a, paciente, VAZIO);
      await rodadas();
      destinos = [];
      await cancelar(id);
      await contatos(paciente, NOVO);
      await rodadas();
      expect(destinos).toEqual([]);
      expect(await naTela(a)).toMatchObject({ cancelamentoEmail: { status: 'falhou' }, cancelamentoWhatsapp: { status: 'falhou' } });
      await reenviar(id);
      paraONovo();
    });

    it('avisada, troca de contato e remarcada: o reenvio vai para o novo, sem ficar preso ao aviso que já saiu', async () => {
      const paciente = await comContatos();
      const { id } = await criar(a, paciente, VAZIO);
      await rodadas();
      await contatos(paciente, NOVO);
      await remarcar(a);
      destinos = [];
      await reenviar(id);
      paraONovo();
    });

    it('troca de contato depois de avisada, sem mudar a consulta: reenviar não repete o aviso', async () => {
      const paciente = await comContatos();
      const { id } = await criar(a, paciente, VAZIO);
      await rodadas();
      await contatos(paciente, NOVO);
      await reenviar(id);
      expect(saidas()).toEqual(OS_DOIS);
      expect(await naTela(a)).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
    });

    it('reenviada com o pedido aberto, e a ficha troca antes de sair: o pedido cria o aviso para o novo', async () => {
      const paciente = await comContatos();
      const id = await comPedidoAberto(paciente, VAZIO);
      await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
      await contatos(paciente, NOVO);
      await envelhecer();
      await rodadas();
      paraONovo();
      expect(await naTela(a)).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
    });

    it.each([
      ['removido da ficha', {}, { status: 'falhou', erro: expect.stringContaining('não está mais na ficha') }],
      ['recusado pelo paciente', { ...ANTIGO, preferencias: { email: false, whatsapp: false } }, { status: 'ignorado', motivo: 'preferencia_desativada' }]
    ])('contato %s: o cancelamento não sai, a agenda avisa, e o reenvio sai quando a ficha puder receber', async (_nome, dados, falta) => {
      const paciente = await comContatos();
      const { id } = await criar(a, paciente, VAZIO);
      await rodadas();
      await contatos(paciente, dados);
      destinos = [];
      await cancelar(id);
      await rodadas();
      await reenviar(id);
      expect(destinos).toEqual([]);
      expect(await naTela(a)).toMatchObject({ cancelamentoEmail: falta, cancelamentoWhatsapp: falta });
      await contatos(paciente, NOVO);
      await reenviar(id);
      paraONovo();
    });

    it('contato digitado à parte: a troca na ficha não muda o destino do pedido aberto nem do cancelamento', async () => {
      const paciente = await comContatos();
      const id = await comPedidoAberto(paciente, DIGITADO);
      await contatos(paciente, NOVO);
      await envelhecer();
      await rodadas();
      await cancelar(id);
      await rodadas();
      expect([...destinos].sort()).toEqual([DIGITADO.whatsappContato, DIGITADO.whatsappContato, DIGITADO.emailContato, DIGITADO.emailContato]);
      expect((await um('select payload from agenda_consultas')).payload).toEqual(expect.not.objectContaining({ emailContatoConfirmado: expect.anything(), whatsappContatoConfirmado: expect.anything() }));
    });

    it('cada canal tem a própria origem', async () => {
      const paciente = await comContatos();
      const { id } = await criar(a, paciente, { emailContato: DIGITADO.emailContato, whatsappContato: undefined });
      await rodadas();
      await contatos(paciente, NOVO);
      destinos = [];
      await cancelar(id);
      await rodadas();
      expect([...destinos].sort()).toEqual([NOVO.whatsapp, DIGITADO.emailContato]);
    });

    it.each(['reenvio', 'cancelamento'])('consulta anterior a esta versão: o %s com o contato igual ao da ficha registra a origem', async (acao) => {
      const paciente = await comContatos();
      const { id } = await criar(a, paciente, VAZIO);
      await rodadas();
      await owner.query(`update agenda_consultas set payload = payload - 'emailContatoConfirmado' - 'whatsappContatoConfirmado'`);
      if (acao === 'reenvio') await reenviar(id);
      else await cancelar(id);
      expect((await um('select payload from agenda_consultas')).payload).toMatchObject({ emailContatoConfirmado: ANTIGO.email, whatsappContatoConfirmado: ANTIGO.whatsapp });
      destinos = [];
      await contatos(paciente, NOVO);
      if (acao === 'reenvio') await cancelar(id);
      await rodadas();
      if (acao === 'cancelamento') { expect(destinos).toEqual([]); await reenviar(id); }
      paraONovo();
    });

    it('número associado a outra ficha, mas que ainda é o da consulta: o reenvio registra a origem, e o cancelamento segue a ficha', async () => {
      const paciente = await comContatos({});
      const { id } = await criar(a, paciente, { whatsappContato: ANTIGO.whatsapp });
      const outra = await comContatos({});
      await comunicacoes.associarContatoWhatsapp(a.tenantId, { contato: ANTIGO.whatsapp, pacienteId: outra } as never, a.admin);
      // A ficha recebe o número só depois da primeira conferência, e a consulta muda enquanto o aviso é gravado.
      const original = comunicacoes.dispararAvisoAgenda.bind(comunicacoes);
      const espiao = jest.spyOn(comunicacoes, 'dispararAvisoAgenda').mockImplementation(async (...x) => {
        await contatos(paciente, { whatsapp: ANTIGO.whatsapp });
        await owner.query(`update agenda_consultas set payload = payload || '{"gravadoPorOutro":true}'`);
        return original(...x);
      });
      try { await reenviar(id); } finally { espiao.mockRestore(); }
      expect(destinos).toContain(ANTIGO.whatsapp);
      expect((await um('select payload from agenda_consultas')).payload).toMatchObject({ whatsappContatoConfirmado: ANTIGO.whatsapp, gravadoPorOutro: true });
      await contatos(paciente, { whatsapp: NOVO.whatsapp });
      destinos = [];
      await cancelar(id);
      await rodadas();
      expect(destinos).toContain(NOVO.whatsapp);
      expect(destinos).not.toContain(ANTIGO.whatsapp);
    });

    const CANAIS = ['email', 'whatsapp'] as const;
    const DE_CONTATOS = (dados: { emailContato: string; whatsappContato: string }) => ({ email: dados.emailContato, whatsapp: dados.whatsappContato });
    const mensagens = () => owner.query(
      `select m.id, k.tipo as canal, m.payload, m.conteudo_criptografado as conteudo from mensagens_notificacao m join canais_notificacao k on k.id = m.canal_id order by m.criado_em, k.tipo`
    ) as Promise<Array<{ id: string; canal: 'email' | 'whatsapp'; payload: Record<string, unknown>; conteudo?: Buffer }>>;
    const payloadDe = ({ payload, conteudo }: { payload: Record<string, unknown>; conteudo?: Buffer }) =>
      lerPayloadMensagem({ payload, conteudoCriptografado: conteudo } as never, cripto) as Record<string, unknown>;
    const regravar = async (id: string, payload: Record<string, unknown>) => {
      const linha: { payload: Record<string, unknown>; conteudoCriptografado?: Buffer } = { payload: {} };
      aplicarConteudoMensagem(linha as never, payload as never, cripto);
      await owner.query('update mensagens_notificacao set payload=$2, conteudo_criptografado=$3 where id=$1', [id, JSON.stringify(linha.payload), linha.conteudoCriptografado]);
    };
    /** Deixa consulta e mensagens como a versão anterior gravava: sem a origem do contato em lugar nenhum. */
    const semOrigem = async () => {
      await owner.query(`update agenda_consultas set payload = payload - 'emailContatoConfirmado' - 'whatsappContatoConfirmado' - 'emailContatoDigitado' - 'whatsappContatoDigitado'`);
      for (const mensagem of await mensagens()) {
        const { destinoDaFicha: _origem, ...payload } = payloadDe(mensagem);
        await regravar(mensagem.id, payload);
      }
      expect((await mensagens()).some((mensagem) => 'destinoDaFicha' in payloadDe(mensagem))).toBe(false);
    };

    describe('R4-788-23: a coincidência com a ficha não muda a origem do contato digitado', () => {
      it.each([
        ['tinha outro contato', ANTIGO, 'reenvio'], ['não tinha contato', {}, 'reenvio'],
        ['tinha outro contato', ANTIGO, 'cancelamento'], ['tinha outro contato', ANTIGO, 'pedido aberto']
      ])('a ficha %s, passa um tempo com o contato digitado e troca de novo (%s): nada vai para o último', async (_nome, inicial, acao) => {
        const paciente = await comContatos(inicial);
        const id = acao === 'pedido aberto' ? await comPedidoAberto(paciente, DIGITADO) : (await criar(a, paciente, DIGITADO)).id;
        if (acao !== 'pedido aberto') await rodadas();
        await contatos(paciente, DE_CONTATOS(DIGITADO));
        if (acao === 'reenvio') await reenviar(id);
        if (acao === 'cancelamento') await cancelar(id);
        if (acao === 'pedido aberto') { await envelhecer(); await conferencia.processarPendentes(); }
        await contatos(paciente, NOVO);
        await rodadas();
        if (acao !== 'cancelamento') await cancelar(id);
        await rodadas();
        await reenviar(id);
        const dois = [DIGITADO.whatsappContato, DIGITADO.emailContato];
        expect([...destinos].sort()).toEqual([dois[0], dois[0], dois[1], dois[1]]);
        expect(saidas()).toEqual([...OS_DOIS, ...DOIS_DO_CANCELAMENTO].sort());
      });
    });

    const statusDe = async (id: string) => (await um('select status from mensagens_notificacao where id=$1', [id])).status;
    /** Roda `acao` entre a transação que reserva a tentativa e a que envia, uma vez, como um job sem repetição. */
    const entregarCom = async (id: string, acao: () => Promise<unknown>) => {
      const original = executor.executar.bind(executor);
      let feito = false;
      let falha: unknown;
      const espiao = jest.spyOn(executor, 'executar').mockImplementation(async (...x: Parameters<typeof original>) => {
        // A falha de `acao` é guardada: o worker a trataria como erro do envio.
        if (!feito && (await statusDe(id)) === 'processando') { feito = true; await acao().catch((erro: unknown) => { falha = erro; }); }
        return original(...x);
      });
      try { await worker.process({ data: { tenantId: a.tenantId, mensagemId: id }, attemptsMade: 0 } as never).catch(() => undefined); } finally { espiao.mockRestore(); }
      if (falha) throw falha;
      expect(feito).toBe(true);
    };

    const voltarPelaCentral = async () => {
      const evento = (await um(`select id from outbox_eventos where tipo='agenda.avisos.conferir'`)).id;
      await operacoes.reprocessarFalhaComunicacao(a.tenantId, `outbox:${evento}`);
    };
    const falhas = async () => (await um(`select payload->'falhas' as falhas from outbox_eventos where tipo='agenda.avisos.conferir'`)).falhas;
    /** Roda a conferência com a rodada inteira falhando, antes de decidir por canal. */
    const rodadasQueFalham = async (vezes: number) => {
      const espiao = jest.spyOn(agenda, 'emitirAvisosPedidos').mockRejectedValue(new Error('falha sintetica'));
      try { for (let i = 0; i < vezes; i += 1) await conferencia.processarPendentes(); } finally { espiao.mockRestore(); }
    };

    describe('R4-788-24: a conferência roda com o aviso do reenvio nas mãos do worker', () => {
      const reservado = async () => {
        const paciente = await comContatos();
        const id = await comPedidoAberto(paciente, VAZIO);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await envelhecer();
        return { paciente, mensagemDe: async (canal: string) => (await mensagens()).find((mensagem) => mensagem.canal === canal)!.id };
      };

      it.each(CANAIS)('%s: a ficha troca o contato e a conferência passa antes da segunda etapa; o aviso sai depois para o novo', async (canal) => {
        const { paciente, mensagemDe } = await reservado();
        const mensagemId = await mensagemDe(canal);
        await entregarCom(mensagemId, async () => {
          await contatos(paciente, NOVO);
          await conferencia.processarPendentes();
          expect(await pedidos()).toEqual([{ status: 'pendente', tentativas: 0, erro: null, canais: [canal] }]);
        });
        expect(destinos).toEqual([]);
        expect(await statusDe(mensagemId)).toBe('cancelado');
        await rodadas();
        await rodadas();
        paraONovo();
        expect(await naTela(a)).toMatchObject({ email: { status: 'enviado' }, whatsapp: { status: 'enviado' } });
        expect(await conferencias()).toEqual(['processado']);
      });

      it.each(CANAIS)('%s: o reservado saiu; o pedido se encerra sem repetir, por mais que a conferência tenha esperado', async (canal) => {
        const { mensagemDe } = await reservado();
        await entregarCom(await mensagemDe(canal), async () => {
          for (let i = 0; i < 7; i += 1) await conferencia.processarPendentes();
          expect(await pedidos()).toEqual([{ status: 'pendente', tentativas: 0, erro: null, canais: [canal] }]);
        });
        await rodadas();
        await rodadas();
        expect(saidas()).toEqual(OS_DOIS);
        expect(await conferencias()).toEqual(['processado']);
      });

      it.each(CANAIS)('%s: sem resposta do provedor, o pedido se encerra em falha e nada é repetido, nem com outro contato', async (canal) => {
        const { paciente, mensagemDe } = await reservado();
        provedorFora = true;
        await entregarCom(await mensagemDe(canal), () => conferencia.processarPendentes());
        provedorFora = false;
        await contatos(paciente, NOVO);
        await rodadas();
        await rodadas();
        expect(tentativas).toHaveLength(1);
        expect((await naTela(a))[canal]).toMatchObject({ status: 'falhou' });
        expect(await conferencias()).toEqual(['processado']);
      });

      it('a reserva que ficou presa é encerrada pela rodada, e o pedido termina com ela', async () => {
        const { mensagemDe } = await reservado();
        const presa = await mensagemDe('email');
        await owner.query(`update mensagens_notificacao set status='processando', tentativa_externa_em=now() - interval '11 minutes' where id=$1`, [presa]);
        await conferencia.processarPendentes();
        expect(await conferencias()).toEqual(['pendente']);
        await outbox.recuperarAvisosParados();
        await rodadas();
        expect(await conferencias()).toEqual(['processado']);
        expect(await naTela(a)).toMatchObject({ email: { status: 'falhou' } });
        expect(enviados).toEqual(['whatsapp:agendamento']);
      });

      it('o reservado não está no resumo: o pedido o encontra pela chave e também espera', async () => {
        const { mensagemDe } = await reservado();
        await owner.query(`update agenda_consultas set notificacoes='{}'`);
        await entregarCom(await mensagemDe('email'), async () => {
          await conferencia.processarPendentes();
          expect(await pedidos()).toEqual([{ status: 'pendente', tentativas: 0, erro: null, canais: ['email'] }]);
        });
        await rodadas();
        expect(saidas()).toEqual(OS_DOIS);
      });

      it('a própria requisição que criou a consulta também espera o aviso que a tela já pôs na mão do worker', async () => {
        const paciente = await comContatos();
        duranteGoogle = async () => {
          duranteGoogle = async () => undefined;
          await agenda.reprocessarIntegracoes(a.tenantId, (await consultas(a))[0].id, a.admin);
          await owner.query(`update mensagens_notificacao set status='processando', tentativa_externa_em=now()`);
        };
        await criar(a, paciente, VAZIO);
        expect(await pedidos()).toEqual([{ status: 'pendente', tentativas: 0, erro: null, canais: ['email', 'whatsapp'] }]);
      });

      describe('R4-788-33: a rodada inteira falha enquanto o worker está com o aviso', () => {
        it.each(CANAIS.flatMap((canal) => [[canal, 'depois de uma rodada que viu a reserva', 1], [canal, 'sem nenhuma rodada ter visto a reserva', 0]] as const))(
          '%s, %s: o pedido espera, e o contato novo recebe o aviso sem a central', async (canal, _nome, antes) => {
            const { paciente, mensagemDe } = await reservado();
            await entregarCom(await mensagemDe(canal), async () => {
              await contatos(paciente, NOVO);
              if (antes) await conferencia.processarPendentes();
              await rodadasQueFalham(8);
              expect(await conferencias()).toEqual(['pendente']);
              // O reservado não conta. O outro, que está só na fila, conta as oito, a não ser que uma rodada já o tenha resolvido.
              expect(await falhas()).toEqual(antes ? {} : { [canal === 'email' ? 'whatsapp' : 'email']: 8 });
            });
            expect(destinos).toEqual([]);
            await rodadas();
            await rodadas();
            paraONovo();
            expect(await conferencias()).toEqual(['processado']);
          });

        it.each(CANAIS)('%s: depois da espera, ele ainda tem as próprias tentativas; esgotadas, o pedido fica em falha com os dois', async (canal) => {
          const { paciente, mensagemDe } = await reservado();
          await entregarCom(await mensagemDe(canal), async () => { await contatos(paciente, NOVO); await rodadasQueFalham(8); });
          await rodadasQueFalham(4);
          expect(await conferencias()).toEqual(['pendente']);
          await rodadasQueFalham(1);
          expect(await pedidos()).toMatchObject([{ status: 'falhou', erro: 'aviso_nao_conferido' }]);
          expect([...(await pedidos())[0].canais].sort()).toEqual(['email', 'whatsapp']);
        });

        it.each(CANAIS)('%s: o reservado saiu durante as falhas; nada se repete', async (canal) => {
          const { mensagemDe } = await reservado();
          await entregarCom(await mensagemDe(canal), () => rodadasQueFalham(8));
          await rodadas();
          await rodadas();
          expect(saidas()).toEqual(OS_DOIS);
          expect(await conferencias()).toEqual(['processado']);
        });

        it('a reserva venceu e ninguém a encerrou: a espera acaba, e o pedido fica em falha', async () => {
          const { mensagemDe } = await reservado();
          await owner.query(`update mensagens_notificacao set status='processando', tentativa_externa_em=now() - interval '16 minutes' where id=$1`, [await mensagemDe('email')]);
          await rodadasQueFalham(5);
          expect(await conferencias()).toEqual(['falhou']);
        });

        it('o aviso reservado é de outra consulta: não segura este pedido', async () => {
          const { mensagemDe } = await reservado();
          const outra = (await criar(a, await comContatos(), VAZIO)).id;
          await owner.query(`update mensagens_notificacao set status='processando', tentativa_externa_em=now(), aviso_consulta_id=$2 where id=$1`, [await mensagemDe('email'), outra]);
          await rodadasQueFalham(5);
          expect((await conferencias()).sort()).toEqual(['falhou', 'processado']);
        });
      });

      it('um canal espera e o outro falha ao gravar: a rodada conta como tentativa', async () => {
        const paciente = await comContatos({ email: ANTIGO.email });
        const id = await comPedidoAberto(paciente, VAZIO);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await contatos(paciente, ANTIGO);
        await owner.query(`update agenda_consultas set payload = payload || $1::jsonb`, [JSON.stringify({ whatsappContatoConfirmado: ANTIGO.whatsapp })]);
        await envelhecer();
        const espiao = jest.spyOn(comunicacoes, 'dispararAvisoAgenda').mockImplementation(lancar);
        try {
          await entregarCom((await mensagens())[0].id, async () => {
            await conferencia.processarPendentes();
            expect(await pedidos()).toEqual([{ status: 'pendente', tentativas: 1, erro: 'aviso_nao_conferido', canais: ['whatsapp', 'email'] }]);
          });
        } finally { espiao.mockRestore(); }
        await rodadas();
        await rodadas();
        expect(saidas()).toEqual(OS_DOIS);
      });
    });

    describe('R4-788-27: um canal esgota as tentativas de gravar enquanto o outro espera o worker', () => {
      const doCanal = (dados: { payload: Record<string, unknown> }) => (String(dados.payload.destino).includes('@') ? 'email' : 'whatsapp');
      /** O aviso de `canal` está com o worker, e o do outro ainda não existe. Gravar um aviso falha enquanto o canal estiver em `semGravar`. */
      const preparar = async (canal: 'email' | 'whatsapp') => {
        const outro = canal === 'email' ? 'whatsapp' : 'email';
        const paciente = await comContatos({ [canal]: ANTIGO[canal] });
        const id = await comPedidoAberto(paciente, VAZIO);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await contatos(paciente, ANTIGO);
        await owner.query(`update agenda_consultas set payload = payload || $1::jsonb`, [JSON.stringify({ [`${outro}ContatoConfirmado`]: ANTIGO[outro] })]);
        await envelhecer();
        const semGravar = new Set<string>([outro]);
        const original = comunicacoes.dispararAvisoAgenda.bind(comunicacoes);
        const espiao = jest.spyOn(comunicacoes, 'dispararAvisoAgenda').mockImplementation(async (...x) => {
          if (semGravar.has(doCanal(x[1] as never))) return lancar();
          return original(...x);
        });
        return { paciente, outro, semGravar, reservada: (await mensagens())[0].id, liberar: () => espiao.mockRestore() };
      };
      it.each(CANAIS)('%s reservado e a ficha troca o contato: ele ainda ganha o aviso novo; o outro fica em falha até a central pedir', async (canal) => {
        const { paciente, outro, reservada, liberar } = await preparar(canal);
        try {
          await entregarCom(reservada, async () => {
            await contatos(paciente, NOVO);
            for (let i = 0; i < 8; i += 1) await conferencia.processarPendentes();
            expect(await pedidos()).toMatchObject([{ status: 'pendente', erro: 'aviso_nao_conferido' }]);
          });
          expect(destinos).toEqual([]);
          await rodadas();
          expect(destinos).toEqual([NOVO[canal]]);
          expect(await pedidos()).toMatchObject([{ status: 'falhou', erro: 'aviso_nao_conferido', canais: [outro] }]);
        } finally { liberar(); }
        await voltarPelaCentral();
        await rodadas();
        paraONovo();
        expect(await conferencias()).toEqual(['processado']);
      });

      it('reaberto pela central, o canal tem de novo todas as tentativas', async () => {
        const { reservada, liberar } = await preparar('email');
        try {
          await entregarCom(reservada, async () => { for (let i = 0; i < 6; i += 1) await conferencia.processarPendentes(); });
          await rodadas();
          expect(await conferencias()).toEqual(['falhou']);
          await voltarPelaCentral();
          for (let i = 0; i < 4; i += 1) await conferencia.processarPendentes();
          expect(await conferencias()).toEqual(['pendente']);
          await conferencia.processarPendentes();
          expect(await conferencias()).toEqual(['falhou']);
        } finally { liberar(); }
      });

      it('a rodada inteira falha: conta para os dois canais, e o pedido continua aberto até o limite', async () => {
        await comPedidoAberto(await comContatos(), VAZIO);
        await envelhecer();
        const espiao = jest.spyOn(agenda, 'emitirAvisosPedidos').mockRejectedValue(new Error('falha sintetica'));
        try {
          for (let i = 0; i < 4; i += 1) await conferencia.processarPendentes();
          expect(await pedidos()).toMatchObject([{ status: 'pendente', erro: 'aviso_nao_conferido', canais: ['email', 'whatsapp'] }]);
          await conferencia.processarPendentes();
          expect(await pedidos()).toMatchObject([{ status: 'falhou', canais: ['email', 'whatsapp'] }]);
        } finally { espiao.mockRestore(); }
        await voltarPelaCentral();
        await rodadas();
        expect(saidas()).toEqual(OS_DOIS);
      });

      it.each(CANAIS)('%s reservado sai: não se repete, e só o outro fica em falha', async (canal) => {
        const { outro, reservada, liberar } = await preparar(canal);
        try {
          await entregarCom(reservada, async () => { for (let i = 0; i < 8; i += 1) await conferencia.processarPendentes(); });
          await rodadas();
          await rodadas();
          expect(destinos).toEqual([ANTIGO[canal]]);
          expect(await pedidos()).toMatchObject([{ status: 'falhou', canais: [outro] }]);
        } finally { liberar(); }
      });

      it('depois da espera, o canal que nunca tinha falhado tem as próprias tentativas', async () => {
        const { paciente, semGravar, reservada, liberar } = await preparar('email');
        try {
          await entregarCom(reservada, async () => {
            await contatos(paciente, NOVO);
            for (let i = 0; i < 8; i += 1) await conferencia.processarPendentes();
          });
          semGravar.add('email');
          for (let i = 0; i < 4; i += 1) await conferencia.processarPendentes();
          expect(await conferencias()).toEqual(['pendente']);
          semGravar.delete('email');
          await rodadas();
          expect(destinos).toEqual([NOVO.email]);
          expect(await pedidos()).toMatchObject([{ status: 'falhou', canais: ['whatsapp'] }]);
        } finally { liberar(); }
      });

      it('os dois esgotam as tentativas: o pedido fica em falha com os dois', async () => {
        const { paciente, semGravar, reservada, liberar } = await preparar('email');
        try {
          await entregarCom(reservada, async () => { await contatos(paciente, NOVO); await conferencia.processarPendentes(); });
          semGravar.add('email');
          for (let i = 0; i < 8; i += 1) await conferencia.processarPendentes();
          expect(await pedidos()).toEqual([{ status: 'falhou', tentativas: 6, erro: 'aviso_nao_conferido', canais: ['email', 'whatsapp'] }]);
        } finally { liberar(); }
      });
    });

    describe('R4-788-34: o contato sai da ficha com o aviso do reenvio ainda na fila', () => {
      describe.each(CANAIS)('%s', (canal) => {
        const outro = canal === 'email' ? 'whatsapp' : 'email';
        const semContato = async (noResumo: boolean) => {
          const paciente = await comContatos();
          const id = await comPedidoAberto(paciente, VAZIO);
          await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
          if (!noResumo) await owner.query(`update agenda_consultas set notificacoes='{}'`);
          await contatos(paciente, { [outro]: ANTIGO[outro] });
          await envelhecer();
          return paciente;
        };

        it.each([['no resumo', true], ['fora do resumo', false]])('aviso %s: a falha chega à central, e o contato de volta recebe um aviso só', async (_nome, noResumo) => {
          const paciente = await semContato(noResumo);
          const antes = (await mensagens()).find((mensagem) => mensagem.canal === canal)!.id;
          await conferencia.processarPendentes();
          // O aviso ainda está na fila: a falha já aparece, com a referência dele e a explicação.
          expect((await consultas(a))[0].notificacoes[canal]).toEqual({ status: 'falhou', mensagemId: antes, erro: expect.stringContaining('Confira o contato na ficha') });
          await rodadas();
          expect(saidas()).toEqual([`${outro}:agendamento`]);
          expect(await pedidos()).toMatchObject([{ status: 'pendente', erro: 'aviso_nao_conferido', canais: [canal] }]);
          for (let i = 0; i < 5; i += 1) await rodadas();
          expect(await pedidos()).toMatchObject([{ status: 'falhou', canais: [canal] }]);
          expect((await operacoes.listarFalhasComunicacao(a.tenantId, { origem: 'outbox' })).itens).toHaveLength(1);
          expect((await naTela(a))[canal]).toMatchObject({ status: 'falhou', mensagemId: antes });
          await contatos(paciente, ANTIGO);
          await voltarPelaCentral();
          await rodadas();
          await rodadas();
          expect(saidas()).toEqual(OS_DOIS);
          expect(await conferencias()).toEqual(['processado']);
        });

        it('o resumo aponta para um aviso já substituído: a falha passa a apontar para o último', async () => {
          const paciente = await comContatos();
          const id = await comPedidoAberto(paciente, VAZIO);
          await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
          const [{ notificacoes: primeiro }] = await consultas(a);
          await contatos(paciente, NOVO);
          await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
          const [{ notificacoes: ultimo }] = await consultas(a);
          expect(ultimo[canal]!.mensagemId).not.toBe(primeiro[canal]!.mensagemId);
          await owner.query('update agenda_consultas set notificacoes=$1', [JSON.stringify(primeiro)]);
          await contatos(paciente, { [outro]: NOVO[outro] });
          await envelhecer();
          await conferencia.processarPendentes();
          expect((await consultas(a))[0].notificacoes[canal]).toMatchObject({ status: 'falhou', mensagemId: ultimo[canal]!.mensagemId });
        });

        it('o aviso já saiu: o contato removido não vira falha', async () => {
          const paciente = await comContatos();
          const id = await comPedidoAberto(paciente, VAZIO);
          await reenviar(id);
          await contatos(paciente, { [outro]: ANTIGO[outro] });
          await envelhecer();
          await rodadas();
          expect(saidas()).toEqual(OS_DOIS);
          expect(await conferencias()).toEqual(['processado']);
          expect((await consultas(a))[0].notificacoes[canal]).toMatchObject({ status: 'enviado' });
        });

        it('o aviso está com o worker: o pedido espera o desfecho, e só depois conta a falha', async () => {
          const paciente = await comContatos();
          const id = await comPedidoAberto(paciente, VAZIO);
          await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
          await envelhecer();
          await entregarCom((await mensagens()).find((mensagem) => mensagem.canal === canal)!.id, async () => {
            await contatos(paciente, { [outro]: ANTIGO[outro] });
            for (let i = 0; i < 6; i += 1) await conferencia.processarPendentes();
            expect(await pedidos()).toEqual([{ status: 'pendente', tentativas: 0, erro: null, canais: [canal] }]);
          });
          expect(destinos).toEqual([]);
          await rodadas();
          expect(await pedidos()).toMatchObject([{ status: 'pendente', erro: 'aviso_nao_conferido', canais: [canal] }]);
          await contatos(paciente, ANTIGO);
          await rodadas();
          await rodadas();
          expect(saidas()).toEqual(OS_DOIS);
          expect(await conferencias()).toEqual(['processado']);
        });

        it('R4-788-36: só a mensagem antiga diz que o contato é o da ficha, e ele sai de lá: a falha também chega à central', async () => {
          const paciente = await semContato(true);
          await owner.query(`update agenda_consultas set payload = payload - $1`, [`${canal}ContatoConfirmado`]);
          const antes = (await mensagens()).find((mensagem) => mensagem.canal === canal)!.id;
          await conferencia.processarPendentes();
          expect(await pedidos()).toMatchObject([{ status: 'pendente', erro: 'aviso_nao_conferido', canais: [canal] }]);
          expect((await consultas(a))[0].notificacoes[canal]).toMatchObject({ status: 'falhou', mensagemId: antes });
          await rodadas();
          expect(saidas()).toEqual([`${outro}:agendamento`]);
          // O contato de volta: a origem passa para a consulta, e sai um aviso só.
          await contatos(paciente, ANTIGO);
          await rodadas();
          await rodadas();
          expect(saidas()).toEqual(OS_DOIS);
          expect(await conferencias()).toEqual(['processado']);
        });

        describe('R4-788-37: o pedido falhou, e a mensagem dele sai depois', () => {
          const naCentral = async () => (await operacoes.listarFalhasComunicacao(a.tenantId, { origem: 'outbox' })).itens.length;
          const falharOPedido = async () => {
            const paciente = await semContato(true);
            for (let i = 0; i < 5; i += 1) await conferencia.processarPendentes();
            expect(await pedidos()).toMatchObject([{ status: 'falhou', canais: [canal] }]);
            expect(await naCentral()).toBe(1);
            return paciente;
          };

          it('a central deixa de pedir providência, sem outro envio', async () => {
            await contatos(await falharOPedido(), ANTIGO);
            await rodadas('entrega');
            expect(saidas()).toEqual(OS_DOIS);
            expect(await pedidos()).toMatchObject([{ status: 'processado', erro: null, canais: [] }]);
            expect(await naCentral()).toBe(0);
            await rodadas();
            expect(saidas()).toEqual(OS_DOIS);
          });

          it('a falha do outro canal continua lá, sozinha', async () => {
            const paciente = await falharOPedido();
            await owner.query(`update outbox_eventos set payload = jsonb_set(payload, '{canais}', '["email","whatsapp"]') where tipo='agenda.avisos.conferir'`);
            await owner.query(`update mensagens_notificacao set status='cancelado' where id=$1`, [(await mensagens()).find((mensagem) => mensagem.canal === outro)!.id]);
            await contatos(paciente, ANTIGO);
            await rodadas('entrega');
            expect(saidas()).toContain(`${canal}:agendamento`);
            expect(await pedidos()).toMatchObject([{ status: 'falhou', erro: 'aviso_nao_conferido', canais: [outro] }]);
            expect(await naCentral()).toBe(1);
          });

          it('a mensagem não saiu, ou a que saiu é de outro horário: a falha fica', async () => {
            const paciente = await falharOPedido();
            await conferencia.processarPendentes();
            expect(await pedidos()).toMatchObject([{ status: 'falhou', canais: [canal] }]);
            await contatos(paciente, ANTIGO);
            await outbox.processarPendentes();
            expect(saidas()).toEqual(OS_DOIS);
            await owner.query(`update agenda_consultas set inicio_em = inicio_em + interval '1 hour', fim_em = fim_em + interval '1 hour'`);
            await conferencia.processarPendentes();
            expect(await pedidos()).toMatchObject([{ status: 'falhou', canais: [canal] }]);
          });

          it('o outro canal ainda está na fila: ele continua no pedido', async () => {
            const paciente = await falharOPedido();
            await owner.query(`update outbox_eventos set payload = jsonb_set(payload, '{canais}', '["email","whatsapp"]') where tipo='agenda.avisos.conferir'`);
            await contatos(paciente, ANTIGO);
            await outbox.processarPendentes();
            await owner.query(`update mensagens_notificacao set status='pendente' where id=$1`, [(await mensagens()).find((mensagem) => mensagem.canal === outro)!.id]);
            await agenda.baixarFalhasEntregues(a.tenantId);
            expect(await pedidos()).toMatchObject([{ status: 'falhou', canais: [outro] }]);
          });

          it('só os pedidos com aviso entregue são examinados, e o reaberto entre a lista e a trava não é tocado', async () => {
            const paciente = await falharOPedido();
            const listar = () => executor.executar(a.tenantId, (gerenciador) => listarFalhasComEnvio(gerenciador, a.tenantId));
            expect(await listar()).toEqual([]);
            await contatos(paciente, ANTIGO);
            await outbox.processarPendentes();
            expect(await listar()).toHaveLength(1);
            const original = executor.executar.bind(executor);
            const espiao = jest.spyOn(executor, 'executar').mockImplementationOnce(async (tenantId, acao) => {
              const lista = await original(tenantId, acao);
              await voltarPelaCentral();
              return lista;
            });
            try { await agenda.baixarFalhasEntregues(a.tenantId); } finally { espiao.mockRestore(); }
            expect(await pedidos()).toMatchObject([{ status: 'pendente', canais: [canal] }]);
          });

          it('a central reabre o pedido durante a conferência dela: a reabertura vale', async () => {
            await contatos(await falharOPedido(), ANTIGO);
            await outbox.processarPendentes();
            await voltarPelaCentral();
            await rodadas();
            expect(saidas()).toEqual(OS_DOIS);
            expect(await conferencias()).toEqual(['processado']);
          });
        });

        it('o contato volta antes de o aviso sair: a mesma mensagem serve', async () => {
          const paciente = await semContato(true);
          const antes = (await mensagens()).map((mensagem) => mensagem.id);
          await conferencia.processarPendentes();
          await contatos(paciente, ANTIGO);
          await rodadas();
          await rodadas();
          expect(saidas()).toEqual(OS_DOIS);
          expect((await mensagens()).map((mensagem) => mensagem.id)).toEqual(antes);
          expect(await conferencias()).toEqual(['processado']);
        });
      });
    });

    describe('R4-788-28: o contato é o da ficha, e o paciente recusa o canal ao agendar', () => {
      const RECUSADO = { status: 'ignorado', motivo: 'preferencia_desativada' };
      const recusando = (canal: string, dados: object = ANTIGO) => ({ ...dados, preferencias: { [canal]: false } });
      const marcas = async () => (await um('select payload from agenda_consultas')).payload as Record<string, unknown>;

      describe.each(CANAIS)('%s', (canal) => {
        const outro = canal === 'email' ? 'whatsapp' : 'email';
        it('preenchido pelo formulário: não sai, a agenda diz por quê, e a origem continua sendo a ficha', async () => {
          const paciente = await comContatos(recusando(canal));
          const { id } = await criar(a, paciente, IGUAL);
          expect(await mensagens()).toHaveLength(1);
          await rodadas();
          expect(saidas()).toEqual([`${outro}:agendamento`]);
          expect(await naTela(a)).toMatchObject({ [canal]: RECUSADO, [outro]: { status: 'enviado' } });
          expect(await conferencias()).toEqual(['processado']);
          expect(await marcas()).toMatchObject({ [`${canal}ContatoConfirmado`]: ANTIGO[canal] });
          expect(await marcas()).not.toHaveProperty(`${canal}ContatoDigitado`);
          await cancelar(id);
          await rodadas();
          expect(saidas()).toEqual([`${outro}:agendamento`, `${outro}:cancelamento`]);
          expect((await naTela(a))[canal === 'email' ? 'cancelamentoEmail' : 'cancelamentoWhatsapp']).toMatchObject(RECUSADO);
        });

        it('campo vazio: o contato recusado não entra na consulta nem no convite do Google, e a agenda diz por quê', async () => {
          const convidados: unknown[] = [];
          const criarEvento = jest.spyOn((agenda as unknown as { googleCalendar: { criarEvento: (dados: { emailConvidado?: string }) => Promise<unknown> } }).googleCalendar, 'criarEvento')
            .mockImplementation(async ({ emailConvidado }) => { convidados.push(emailConvidado); return resultadoGoogle; });
          try { await criar(a, await comContatos(recusando(canal)), VAZIO); } finally { criarEvento.mockRestore(); }
          await rodadas();
          expect(saidas()).toEqual([`${outro}:agendamento`]);
          expect((await naTela(a))[canal]).toMatchObject(RECUSADO);
          expect(convidados).toEqual([canal === 'email' ? undefined : ANTIGO.email]);
          for (const marca of ['Contato', 'ContatoConfirmado', 'ContatoDigitado']) expect(await marcas()).not.toHaveProperty(`${canal}${marca}`);
          expect(await marcas()).toMatchObject({ [`${outro}Contato`]: ANTIGO[outro] });
        });

        describe('R4-788-38: o contato muda enquanto o reenvio busca a conexão do Google', () => {
          const reenviarEnquanto = async (id: string, acao: () => Promise<unknown>) => {
            depoisDoCommit = async () => { await acao(); };
            await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
            depoisDoCommit = async () => undefined;
            await rodadas();
          };

          it('campo vazio, e o paciente volta a aceitar com outro contato: um reenvio só basta', async () => {
            const paciente = await comContatos(recusando(canal));
            const { id } = await criar(a, paciente, VAZIO);
            await rodadas();
            expect(saidas()).toEqual([`${outro}:agendamento`]);
            await reenviarEnquanto(id, () => contatos(paciente, { ...ANTIGO, [canal]: NOVO[canal as 'email'] }));
            expect(saidas()).toEqual(OS_DOIS);
            expect(destinos).toContain(NOVO[canal as 'email']);
            expect((await naTela(a))[canal]).toMatchObject({ status: 'enviado' });
          });

          it('contato da ficha trocado: um reenvio só basta', async () => {
            const paciente = await comContatos();
            const { id } = await criar(a, paciente, VAZIO);
            await owner.query('truncate outbox_eventos, mensagens_notificacao cascade');
            await owner.query(`update agenda_consultas set notificacoes='{}'`);
            await reenviarEnquanto(id, () => contatos(paciente, { ...ANTIGO, [canal]: NOVO[canal as 'email'] }));
            expect(saidas()).toEqual(OS_DOIS);
            expect(destinos).toContain(NOVO[canal as 'email']);
            expect(destinos).not.toContain(ANTIGO[canal as 'email']);
          });

          it('a consulta também é remarcada, já depois da primeira tentativa: o reenvio não cria aviso que a agenda não mostraria', async () => {
            const paciente = await comContatos(recusando(canal));
            const { id } = await criar(a, paciente, VAZIO);
            await rodadas();
            const interno = agenda as unknown as { consultaComContatoDeAgora: (...args: unknown[]) => Promise<unknown> };
            const original = interno.consultaComContatoDeAgora.bind(agenda);
            const espiao = jest.spyOn(interno, 'consultaComContatoDeAgora').mockImplementation(async (...args) => {
              await owner.query(`update agenda_consultas set inicio_em = inicio_em + interval '1 hour', fim_em = fim_em + interval '1 hour'`);
              return original(...args);
            });
            try { await reenviarEnquanto(id, () => contatos(paciente, ANTIGO)); } finally { espiao.mockRestore(); }
            expect((await mensagens()).filter((mensagem) => mensagem.canal === canal)).toEqual([]);
          });

          it('o paciente passa a recusar: não sai, e a agenda diz por quê', async () => {
            const paciente = await comContatos({ [outro]: ANTIGO[outro as 'email'] });
            const { id } = await criar(a, paciente, VAZIO);
            await rodadas();
            await reenviarEnquanto(id, () => contatos(paciente, recusando(canal)));
            expect(saidas()).toEqual([`${outro}:agendamento`]);
            expect((await naTela(a))[canal]).toMatchObject(RECUSADO);
          });

          it('a ficha entra em eliminação: nada sai', async () => {
            const paciente = await comContatos(recusando(canal));
            const { id } = await criar(a, paciente, VAZIO);
            await rodadas();
            await reenviarEnquanto(id, async () => { await contatos(paciente, ANTIGO); await mudarFicha(paciente, 'DELETION_PENDING'); });
            expect(saidas()).toEqual([`${outro}:agendamento`]);
          });
        });

        describe('R4-788-39: só o aviso gravado diz que o contato é o da ficha', () => {
          /** Aviso na fila com a origem, e a consulta sem ela, como a versão anterior deixava. */
          const soNoAviso = async (aberto = false) => {
            const paciente = await comContatos();
            const id = aberto ? await comPedidoAberto(paciente, VAZIO) : (await criar(a, paciente, VAZIO)).id;
            if (aberto) { await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin); await envelhecer(); }
            await owner.query('update agenda_consultas set payload = payload - $1', [`${canal}ContatoConfirmado`]);
            expect(payloadDe((await mensagens()).find((mensagem) => mensagem.canal === canal)!)).toMatchObject({ destinoDaFicha: true });
            return { paciente, id };
          };
          const semEle = { [outro]: ANTIGO[outro as 'email'] };
          const comNovo = { ...ANTIGO, [canal]: NOVO[canal] };
          const soParaONovo = async () => {
            expect([...destinos].sort()).toEqual([ANTIGO[outro as 'email'], NOVO[canal]].sort());
            expect((await naTela(a))[canal]).toMatchObject({ status: 'enviado' });
            expect(await marcas()).toMatchObject({ [`${canal}ContatoConfirmado`]: NOVO[canal] });
          };

          it.each([['direto', false], ['depois de ficar sem nenhum', true]])('pedido aberto, e a ficha ganha outro contato %s: o aviso sai para ele, uma vez', async (_nome, vazio) => {
            const { paciente } = await soNoAviso(true);
            if (vazio) { await contatos(paciente, semEle); await conferencia.processarPendentes(); }
            await contatos(paciente, comNovo);
            for (let i = 0; i < 3; i += 1) await rodadas();
            await soParaONovo();
            expect(await conferencias()).toEqual(['processado']);
          });

          it.each([['direto', false], ['depois de ficar sem nenhum', true]])('reenvio pela tela, e a ficha ganha outro contato %s: um clique basta', async (_nome, vazio) => {
            const { paciente, id } = await soNoAviso();
            if (vazio) { await contatos(paciente, semEle); await rodadas(); }
            await contatos(paciente, comNovo);
            await reenviar(id);
            await reenviar(id);
            await soParaONovo();
          });

          it('o novo contato vem com a recusa do canal: não sai, e a agenda diz por quê', async () => {
            const { paciente, id } = await soNoAviso();
            await contatos(paciente, recusando(canal, comNovo));
            await reenviar(id);
            expect(saidas()).toEqual([`${outro}:agendamento`]);
            expect((await naTela(a))[canal]).toMatchObject(RECUSADO);
          });

          it('já avisada, e a ficha perde ou troca o contato: o cancelamento não vai para o antigo', async () => {
            for (const [dados, esperado] of [[semEle, []], [comNovo, [NOVO[canal]]]] as const) {
              await owner.query('truncate outbox_eventos, mensagens_notificacao, agenda_consultas cascade');
              const { paciente, id } = await soNoAviso();
              await rodadas();
              await contatos(paciente, dados);
              destinos = [];
              await cancelar(id);
              await rodadas();
              expect([...destinos].sort()).toEqual([ANTIGO[outro as 'email'], ...esperado].sort());
            }
          });

          it.each(['o aviso é para outro contato', 'o aviso é de outra consulta dele', 'o aviso não diz de onde veio o contato'])('%s: a origem continua desconhecida, e ele sai como foi informado', async (caso) => {
            const { paciente, id } = await soNoAviso();
            const campo = `${canal}Contato`;
            const informado = canal === 'email' ? DIGITADO.emailContato : DIGITADO.whatsappContato;
            if (caso.includes('outro contato')) await owner.query('update agenda_consultas set payload = payload || $1::jsonb', [JSON.stringify({ [campo]: informado })]);
            if (caso.includes('outra consulta')) {
              await owner.query(`delete from mensagens_notificacao where canal_id in (select id from canais_notificacao where tipo = $1)`, [canal]);
              await criar(a, paciente, VAZIO);
            }
            if (caso.includes('não diz')) {
              const aviso = (await mensagens()).find((mensagem) => mensagem.canal === canal)!;
              const { destinoDaFicha: _origem, ...payload } = payloadDe(aviso);
              await regravar(aviso.id, payload);
            }
            await rodadas();
            await contatos(paciente, comNovo);
            destinos = [];
            await cancelar(id);
            await rodadas();
            expect([...destinos].sort()).toEqual([ANTIGO[outro as 'email'], caso.includes('outro contato') ? informado : ANTIGO[canal]].sort());
          });

          it('a consulta diz que o contato foi digitado: ele vale, mesmo com o aviso dizendo o contrário', async () => {
            const { paciente, id } = await soNoAviso();
            await rodadas();
            await owner.query('update agenda_consultas set payload = payload || $1::jsonb', [JSON.stringify({ [`${canal}ContatoDigitado`]: true })]);
            await contatos(paciente, comNovo);
            destinos = [];
            await cancelar(id);
            await rodadas();
            expect([...destinos].sort()).toEqual([ANTIGO.whatsapp, ANTIGO.email]);
          });

          it('o aviso passou para outra ficha: o pedido não troca o contato sozinho, e fica em falha para a clínica', async () => {
            const { paciente } = await soNoAviso(true);
            await owner.query(`update mensagens_notificacao set paciente_id = $2 where canal_id in (select id from canais_notificacao where tipo = $1)`, [canal, await ficha(a)]);
            await contatos(paciente, comNovo);
            await rodadas();
            await rodadas();
            expect(saidas()).toEqual([`${outro}:agendamento`]);
            expect((await naTela(a))[canal]).toMatchObject({ status: 'falhou' });
          });
        });

        describe('R4-788-40: o paciente aceita logo depois de o reenvio ler a recusa', () => {
          /** Roda `acao` entre a primeira tentativa e a releitura. */
          const depoisDaRecusa = async (id: string, acao: () => Promise<unknown>) => {
            const interno = agenda as unknown as { consultaComContatoDeAgora: (...args: unknown[]) => Promise<unknown> };
            const original = interno.consultaComContatoDeAgora.bind(agenda);
            const espiao = jest.spyOn(interno, 'consultaComContatoDeAgora').mockImplementation(async (...args) => { await acao(); return original(...args); });
            try { await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin); return espiao.mock.calls.length; } finally { espiao.mockRestore(); }
          };
          const doCanal = async () => (await mensagens()).filter((mensagem) => mensagem.canal === canal).length;

          it.each([['o mesmo contato', ANTIGO, IGUAL], ['o mesmo contato, em campo vazio', ANTIGO, VAZIO], ['outro contato', NOVO, IGUAL]])('com %s: um reenvio só basta, e sai um aviso', async (_nome, dados, extra) => {
            const paciente = await comContatos(recusando(canal));
            const { id } = await criar(a, paciente, extra);
            await rodadas();
            expect(await depoisDaRecusa(id, () => contatos(paciente, { ...ANTIGO, [canal]: dados[canal] }))).toBe(1);
            await rodadas();
            await reenviar(id);
            expect(saidas()).toEqual(OS_DOIS);
            expect(destinos).toContain(dados[canal]);
            expect(await doCanal()).toBe(1);
            expect((await naTela(a))[canal]).toMatchObject({ status: 'enviado' });
          });

          it('consulta cancelada: vale para o aviso do cancelamento', async () => {
            const paciente = await comContatos(recusando(canal));
            const { id } = await criar(a, paciente, IGUAL);
            await rodadas();
            await cancelar(id);
            await rodadas();
            await depoisDaRecusa(id, () => contatos(paciente, ANTIGO));
            await rodadas();
            expect(saidas()).toEqual([`${outro}:agendamento`, ...DOIS_DO_CANCELAMENTO].sort());
          });

          it.each(['continua recusando', 'entra em eliminação', 'tem a consulta remarcada'])('o paciente %s: nada sai', async (caso) => {
            const paciente = await comContatos(recusando(canal));
            const { id } = await criar(a, paciente, IGUAL);
            await rodadas();
            await depoisDaRecusa(id, async () => {
              if (caso !== 'continua recusando') await contatos(paciente, ANTIGO);
              if (caso === 'entra em eliminação') await mudarFicha(paciente, 'DELETION_PENDING');
              if (caso === 'tem a consulta remarcada') await owner.query(`update agenda_consultas set inicio_em = inicio_em + interval '1 hour', fim_em = fim_em + interval '1 hour'`);
            });
            await rodadas();
            expect(saidas()).toEqual([`${outro}:agendamento`]);
            expect(await doCanal()).toBe(0);
          });
        });

        describe('R4-788-41: o cancelamento é repetido, e o aviso dele ainda não existe', () => {
          /** Avisada, já cancelada por quem não avisa o paciente, e com a origem do contato só no aviso do agendamento. */
          const cancelada = async () => {
            const paciente = await comContatos();
            const { id } = await criar(a, paciente, VAZIO);
            await rodadas();
            await owner.query('update agenda_consultas set status = $2, payload = payload - $1', [`${canal}ContatoConfirmado`, 'cancelada']);
            destinos = [];
            return { paciente, id };
          };
          const semEle = { [outro]: ANTIGO[outro as 'email'] };
          const doOutro = ANTIGO[outro as 'email'];

          it.each([
            ['perdeu o contato', semEle, undefined],
            ['trocou o contato', { ...ANTIGO, [canal]: NOVO[canal] }, NOVO[canal]],
            ['trocou o contato e recusa o canal', recusando(canal, { ...ANTIGO, [canal]: NOVO[canal] }), undefined],
            ['tem o mesmo contato', ANTIGO, ANTIGO[canal]]
          ])('a ficha %s: nada vai para um contato que ela não tem, e repetir não duplica', async (_nome, dados, esperado) => {
            const { paciente, id } = await cancelada();
            await contatos(paciente, dados);
            for (let i = 0; i < 2; i += 1) { await cancelar(id); await rodadas(); }
            expect([...destinos].sort()).toEqual([doOutro, ...(esperado ? [esperado] : [])].sort());
          });

          it('a ficha perde o contato depois da trava, enquanto o Google responde: não sai para ele', async () => {
            const { paciente, id } = await cancelada();
            depoisDoCommit = async () => { await contatos(paciente, semEle); };
            try { await cancelar(id); } finally { depoisDoCommit = async () => undefined; }
            await rodadas();
            expect(destinos).toEqual([doOutro]);
          });

          it('a gravação confere sozinha: mesmo que a consulta chegue sem a marca, não sai para o contato perdido', async () => {
            const { paciente, id } = await cancelada();
            depoisDoCommit = async () => {
              await contatos(paciente, semEle);
              await owner.query('update agenda_consultas set payload = payload - $1', [`${canal}ContatoConfirmado`]);
            };
            const interno = agenda as unknown as { seguirContatosDaFicha: (...args: unknown[]) => Promise<void> };
            const espiao = jest.spyOn(interno, 'seguirContatosDaFicha').mockResolvedValue(undefined);
            try { await cancelar(id); } finally { espiao.mockRestore(); depoisDoCommit = async () => undefined; }
            await rodadas();
            expect(destinos).toEqual([doOutro]);
          });

          it('campo vazio, e a ficha só tem o contato agora: o aviso sai para ele', async () => {
            const paciente = await comContatos({});
            const { id } = await criar(a, paciente, VAZIO);
            await owner.query(`update agenda_consultas set status = 'cancelada'`);
            await contatos(paciente, ANTIGO);
            await cancelar(id);
            await rodadas();
            expect(saidas()).toEqual(DOIS_DO_CANCELAMENTO);
          });

          it('ficha em eliminação: a repetição não grava contato nem avisa', async () => {
            const { paciente, id } = await cancelada();
            await contatos(paciente, { ...ANTIGO, [canal]: NOVO[canal] });
            await mudarFicha(paciente, 'DELETION_PENDING');
            await cancelar(id);
            await rodadas();
            expect(destinos).toEqual([]);
            expect(await marcas()).not.toHaveProperty(`${canal}ContatoConfirmado`);
          });
        });

        describe('R4-788-42: o mesmo contato volta à ficha durante o reenvio', () => {
          it.each([['agendamento', false], ['cancelamento', true]])('aviso de %s: um reenvio só basta, e sai um aviso', async (_nome, cancelado) => {
            const paciente = await comContatos();
            const { id } = await criar(a, paciente, VAZIO);
            await owner.query('truncate outbox_eventos, mensagens_notificacao cascade');
            await owner.query(`update agenda_consultas set notificacoes = '{}', status = $1`, [cancelado ? 'cancelada' : 'agendada']);
            await contatos(paciente, { [outro]: ANTIGO[outro as 'email'] });
            const interno = agenda as unknown as { consultaComContatoDeAgora: (...args: unknown[]) => Promise<unknown> };
            const original = interno.consultaComContatoDeAgora.bind(agenda);
            const espiao = jest.spyOn(interno, 'consultaComContatoDeAgora').mockImplementation(async (...args) => { await contatos(paciente, ANTIGO); return original(...args); });
            try { await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin); } finally { espiao.mockRestore(); }
            await rodadas();
            expect(saidas()).toEqual(cancelado ? DOIS_DO_CANCELAMENTO : OS_DOIS);
            await reenviar(id);
            expect(saidas()).toEqual(cancelado ? DOIS_DO_CANCELAMENTO : OS_DOIS);
            expect((await mensagens()).filter((mensagem) => mensagem.canal === canal)).toHaveLength(1);
          });

          it('ele não volta: continua em falha, sem aviso', async () => {
            const paciente = await comContatos();
            const { id } = await criar(a, paciente, VAZIO);
            await owner.query('truncate outbox_eventos, mensagens_notificacao cascade');
            await owner.query(`update agenda_consultas set notificacoes = '{}'`);
            await contatos(paciente, { [outro]: ANTIGO[outro as 'email'] });
            await reenviar(id);
            expect(saidas()).toEqual([`${outro}:agendamento`]);
            expect((await naTela(a))[canal]).toMatchObject({ status: 'falhou' });
          });
        });

        describe('R4-788-31: campo vazio, e o paciente volta a aceitar', () => {
          it('antes da primeira emissão: o aviso nasce para o contato de agora', async () => {
            const paciente = await comContatos(recusando(canal));
            await comPedidoAberto(paciente, VAZIO);
            await contatos(paciente, NOVO);
            await envelhecer();
            await rodadas();
            await rodadas();
            paraONovo();
            expect(await conferencias()).toEqual(['processado']);
          });

          it.each([['gravada agora', false], ['gravada pela versão anterior', true]])('depois dela, consulta %s: o reenvio sai para o contato de agora, uma vez', async (_nome, anterior) => {
            const paciente = await comContatos(recusando(canal));
            const { id } = await criar(a, paciente, VAZIO);
            await rodadas();
            if (anterior) {
              await semOrigem();
              await owner.query(`update agenda_consultas set notificacoes = notificacoes || $1::jsonb`, [JSON.stringify({ [canal]: { status: 'ignorado', motivo: 'contato_ausente' } })]);
            }
            await reenviar(id);
            expect(saidas()).toEqual([`${outro}:agendamento`]);
            expect((await naTela(a))[canal]).toMatchObject(RECUSADO);
            const doOutro = (await naTela(a))[outro];
            await contatos(paciente, NOVO);
            await reenviar(id);
            await reenviar(id);
            expect(destinos).toEqual([ANTIGO[outro], NOVO[canal]]);
            expect(await naTela(a)).toMatchObject({ [canal]: { status: 'enviado' }, [outro]: doOutro });
            expect(await marcas()).toMatchObject({ [`${canal}ContatoConfirmado`]: NOVO[canal] });
          });

          it('o cancelamento também sai para ele', async () => {
            const paciente = await comContatos(recusando(canal));
            const { id } = await criar(a, paciente, VAZIO);
            await rodadas();
            await contatos(paciente, NOVO);
            await cancelar(id);
            await rodadas();
            expect(saidas()).toEqual([`${outro}:agendamento`, ...DOIS_DO_CANCELAMENTO].sort());
          });

          it('aceita, a clínica reenvia, e ele recusa de novo antes da entrega: não sai', async () => {
            const paciente = await comContatos(recusando(canal));
            const { id } = await criar(a, paciente, VAZIO);
            await rodadas();
            await contatos(paciente, ANTIGO);
            await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
            await contatos(paciente, recusando(canal));
            await rodadas();
            expect(saidas()).toEqual([`${outro}:agendamento`]);
            expect((await naTela(a))[canal]).toMatchObject(RECUSADO);
          });

          it.each(['reenvio', 'pedido aberto'])('a ficha só ganha o contato depois de agendar (%s): o aviso sai para ele', async (acao) => {
            const paciente = await comContatos({ [outro]: ANTIGO[outro] });
            const id = acao === 'reenvio' ? (await criar(a, paciente, VAZIO)).id : await comPedidoAberto(paciente, VAZIO);
            if (acao === 'reenvio') await rodadas();
            await contatos(paciente, ANTIGO);
            if (acao === 'reenvio') await reenviar(id);
            else { await envelhecer(); await rodadas(); }
            expect(saidas()).toEqual(OS_DOIS);
          });
        });

        describe('R4-788-32: aviso e consulta da versão anterior, sem a origem, na fila', () => {
          it.each([['igual', VAZIO], ['escrito de outro jeito', IGUAL]])('o contato é o da ficha (%s), e o paciente recusa: não sai', async (_nome, extra) => {
            const paciente = await comContatos();
            await criar(a, paciente, extra);
            await semOrigem();
            await contatos(paciente, recusando(canal));
            await rodadas();
            expect(saidas()).toEqual([`${outro}:agendamento`]);
            expect((await naTela(a))[canal]).toMatchObject(RECUSADO);
          });

          it('o contato não é o da ficha: a origem continua desconhecida, e ele sai como antes', async () => {
            await criar(a, await comContatos(recusando(canal)), DIGITADO);
            await semOrigem();
            await rodadas();
            expect(saidas()).toEqual(OS_DOIS);
          });
        });

        it('contato digitado à parte que depois coincide com o da ficha: a recusa do canal dela não o alcança', async () => {
          const paciente = await comContatos();
          await criar(a, paciente, DIGITADO);
          await contatos(paciente, recusando(canal, DE_CONTATOS(DIGITADO)));
          await rodadas();
          expect(saidas()).toEqual(OS_DOIS);
        });

        it('recusa com o aviso já na fila: o worker não envia, e a agenda diz por quê', async () => {
          const paciente = await comContatos();
          await criar(a, paciente, IGUAL);
          await contatos(paciente, recusando(canal));
          await rodadas();
          expect(saidas()).toEqual([`${outro}:agendamento`]);
          expect((await naTela(a))[canal]).toMatchObject(RECUSADO);
        });

        it.each(['com', 'sem'])('recusa depois de o aviso sair, %s ele no resumo da consulta: o reenvio mostra que ele foi enviado', async (resumo) => {
          const paciente = await comContatos();
          const { id } = await criar(a, paciente, IGUAL);
          await rodadas();
          if (resumo === 'sem') await owner.query(`update agenda_consultas set notificacoes='{}'`);
          await contatos(paciente, recusando(canal));
          await reenviar(id);
          expect(saidas()).toEqual(OS_DOIS);
          expect((await naTela(a))[canal]).toMatchObject({ status: 'enviado' });
          expect(((await um('select notificacoes from agenda_consultas')).notificacoes as Record<string, unknown>)[canal]).toMatchObject({ mensagemId: expect.any(String) });
        });

        it('com o pedido aberto, a clínica reenvia, o aviso sai antes de entrar no resumo, e o paciente recusa: a conferência o encontra', async () => {
          const paciente = await comContatos();
          const id = await comPedidoAberto(paciente, IGUAL);
          await reenviar(id);
          expect(saidas()).toEqual(OS_DOIS);
          await owner.query(`update agenda_consultas set notificacoes='{}'`);
          await contatos(paciente, recusando(canal));
          await envelhecer();
          await rodadas();
          expect(saidas()).toEqual(OS_DOIS);
          expect(await conferencias()).toEqual(['processado']);
          expect(((await um('select notificacoes from agenda_consultas')).notificacoes as Record<string, unknown>)[canal]).toMatchObject({ mensagemId: expect.any(String) });
        });

        it('com o pedido aberto, o contato sai da ficha: não vai para o antigo', async () => {
          const paciente = await comContatos(recusando(canal));
          await comPedidoAberto(paciente, IGUAL);
          await contatos(paciente, { [outro]: ANTIGO[outro] });
          await envelhecer();
          await rodadas();
          expect(saidas()).toEqual([`${outro}:agendamento`]);
          expect((await naTela(a))[canal]).toMatchObject({ status: 'falhou' });
        });

        it('o paciente volta a aceitar, com outro contato: o reenvio sai para o atual', async () => {
          const paciente = await comContatos(recusando(canal));
          const { id } = await criar(a, paciente, IGUAL);
          await rodadas();
          await contatos(paciente, NOVO);
          destinos = [];
          await reenviar(id);
          expect(destinos).toEqual([NOVO[canal]]);
        });

        it('recusa depois do aviso pendente: o reenvio não sai, e o aceite de volta não repete nada', async () => {
          const paciente = await comContatos();
          const { id } = await criar(a, paciente, VAZIO);
          await contatos(paciente, recusando(canal));
          await reenviar(id);
          await reenviar(id);
          expect(saidas()).toEqual([`${outro}:agendamento`]);
          await contatos(paciente, ANTIGO);
          await reenviar(id);
          await reenviar(id);
          expect(saidas()).toEqual(OS_DOIS);
        });

        it.each(['reenvio', 'cancelamento'])('consulta anterior às marcas de origem: o %s também respeita a recusa', async (acao) => {
          const paciente = await comContatos();
          const { id } = await criar(a, paciente, IGUAL);
          await owner.query('truncate outbox_eventos, mensagens_notificacao cascade');
          await owner.query(`update agenda_consultas set notificacoes='{}'`);
          await semOrigem();
          await contatos(paciente, recusando(canal));
          if (acao === 'reenvio') await reenviar(id);
          else { await cancelar(id); await rodadas(); }
          expect(saidas()).toEqual([`${outro}:${acao === 'reenvio' ? 'agendamento' : 'cancelamento'}`]);
          expect(await marcas()).toMatchObject({ [`${canal}ContatoConfirmado`]: ANTIGO[canal] });
        });

        it('contato digitado à parte: continua valendo, como antes', async () => {
          await criar(a, await comContatos(recusando(canal)), DIGITADO);
          await rodadas();
          expect(saidas()).toEqual(OS_DOIS);
          expect(await marcas()).toMatchObject({ [`${canal}ContatoDigitado`]: true });
        });
      });
    });

    describe('R4-788-35: WhatsApp preenchido sem número nenhum', () => {
      const payloadDaConsulta = async () => (await um('select payload from agenda_consultas')).payload as Record<string, unknown>;
      /** Consulta gravada por uma versão que aceitava o valor, sem a marca de origem. */
      const antiga = async () => {
        const paciente = await comContatos();
        const id = await comPedidoAberto(paciente, DIGITADO);
        await owner.query(`update agenda_consultas set payload = (payload - 'whatsappContatoDigitado') || '{"whatsappContato":"--"}'`);
        return id;
      };
      const AVISO = { status: 'falhou', erro: expect.stringContaining('não tem número') };

      it.each(['--', 'não tem', ' ( ) '])('novo agendamento com "%s": recusado, sem consulta', async (valor) => {
        const paciente = await comContatos();
        await expect(criar(a, paciente, { whatsappContato: valor })).rejects.toThrow('O WhatsApp informado não tem número');
        expect(await consultas(a)).toEqual([]);
      });

      it('série: a recusa vale para o pedido inteiro, sem série vazia', async () => {
        const antes = (await um('select count(*)::int as n from agenda_recorrencias')).n;
        await expect(agenda.criarConsultasRecorrentes(a.tenantId, {
          ...(pedido(await comContatos(), { whatsappContato: '--' }) as object), frequencia: 'semanal', totalOcorrencias: 3
        } as never, a.admin)).rejects.toThrow('O WhatsApp informado não tem número');
        expect((await um('select count(*)::int as n from agenda_recorrencias')).n).toBe(antes);
      });

      it.each(['', '   '])('em branco ("%s"): vale o da ficha', async (valor) => {
        await criar(a, await comContatos(), { ...VAZIO, whatsappContato: valor });
        await rodadas();
        expect([...destinos].sort()).toEqual([ANTIGO.whatsapp, ANTIGO.email].sort());
      });

      it('consulta antiga com o pedido aberto: nada vai para o número da ficha, e a central mostra a falha', async () => {
        await antiga();
        await envelhecer();
        for (let i = 0; i < 6; i += 1) await rodadas();
        expect(saidas()).toEqual(['email:agendamento']);
        expect(destinos).not.toContain(ANTIGO.whatsapp);
        expect((await naTela(a)).whatsapp).toMatchObject(AVISO);
        expect(await pedidos()).toMatchObject([{ status: 'falhou', canais: ['whatsapp'] }]);
        expect(await payloadDaConsulta()).toMatchObject({ whatsappContato: '--' });
        expect(await payloadDaConsulta()).not.toHaveProperty('whatsappContatoConfirmado');
      });

      it.each(['reenvio', 'cancelamento'])('consulta antiga: o %s também não usa o número da ficha', async (acao) => {
        const id = await antiga();
        await owner.query('truncate outbox_eventos, mensagens_notificacao cascade');
        if (acao === 'reenvio') await reenviar(id);
        else { await cancelar(id); await rodadas(); }
        expect(saidas()).toEqual([acao === 'reenvio' ? 'email:agendamento' : 'email:cancelamento']);
        expect((await naTela(a))[acao === 'reenvio' ? 'whatsapp' : 'cancelamentoWhatsapp']).toMatchObject(AVISO);
        expect(await payloadDaConsulta()).not.toHaveProperty('whatsappContatoConfirmado');
      });

      it('aviso antigo já na fila com esse valor: o provedor não é chamado', async () => {
        await criar(a, await comContatos(), DIGITADO);
        const mensagem = (await mensagens()).find(({ canal }) => canal === 'whatsapp')!;
        await regravar(mensagem.id, { ...payloadDe(mensagem), destino: '--' });
        await rodadas();
        expect(saidas()).toEqual(['email:agendamento']);
        expect(destinos).toHaveLength(1);
      });
    });

    describe('R4-788-25: aviso gravado pela versão anterior, sem a origem', () => {
      const daVersaoAnterior = async () => {
        const paciente = await comContatos();
        const { id } = await criar(a, paciente, VAZIO);
        await semOrigem();
        return { paciente, id };
      };

      it.each([['removido', {}], ['trocado', NOVO]])('o reenvio reconhece a origem e aproveita a mensagem; contato %s antes da entrega: não sai', async (_nome, dados) => {
        const { paciente, id } = await daVersaoAnterior();
        const antes = (await mensagens()).map((mensagem) => mensagem.id);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        expect((await mensagens()).map((mensagem) => mensagem.id)).toEqual(antes);
        await contatos(paciente, dados);
        await rodadas();
        expect(destinos).toEqual([]);
        await contatos(paciente, NOVO);
        await reenviar(id);
        paraONovo();
      });

      it('com a origem reconhecida e a ficha com outro contato, um reenvio só já troca o aviso pendente', async () => {
        const { paciente, id } = await daVersaoAnterior();
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await contatos(paciente, NOVO);
        await reenviar(id);
        paraONovo();
      });

      it('com o pedido ainda aberto, a conferência também troca o aviso pendente', async () => {
        const paciente = await comContatos();
        const id = await comPedidoAberto(paciente, VAZIO);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await semOrigem();
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await contatos(paciente, NOVO);
        await envelhecer();
        await rodadas();
        paraONovo();
      });

      it.each([['no reenvio', false], ['no pedido aberto', true]])('o contato na mensagem está escrito de outro jeito: continua sendo o mesmo, e ela é aproveitada %s', async (_nome, comPedido) => {
        const paciente = await comContatos();
        const id = comPedido ? await comPedidoAberto(paciente, IGUAL) : (await criar(a, paciente, IGUAL)).id;
        if (comPedido) await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await semOrigem();
        for (const mensagem of await mensagens()) {
          const linha: { payload: Record<string, unknown>; conteudoCriptografado?: Buffer } = { payload: {} };
          aplicarConteudoMensagem(linha as never, { ...payloadDe(mensagem), destino: IGUAL[`${mensagem.canal}Contato`] } as never, cripto);
          await owner.query('update mensagens_notificacao set payload=$2, conteudo_criptografado=$3 where id=$1', [mensagem.id, JSON.stringify(linha.payload), linha.conteudoCriptografado]);
        }
        const antes = (await mensagens()).map((mensagem) => mensagem.id);
        if (comPedido) { await envelhecer(); await rodadas(); } else await reenviar(id);
        expect((await mensagens()).map((mensagem) => mensagem.id)).toEqual(antes);
        expect(saidas()).toEqual(OS_DOIS);
      });

      it('sem ninguém reconhecer a origem, o aviso antigo sai como antes; o que já saiu não se repete', async () => {
        const { paciente, id } = await daVersaoAnterior();
        await contatos(paciente, NOVO);
        await rodadas();
        expect([...destinos].sort()).toEqual([ANTIGO.whatsapp, ANTIGO.email]);
        await reenviar(id);
        expect(saidas()).toEqual(OS_DOIS);
      });
    });

    describe('R4-788-26: o lembrete de 24 horas já está na fila', () => {
      const UMA = { email: { email: ANTIGO.email }, whatsapp: { whatsapp: ANTIGO.whatsapp } };
      /** Consulta já avisada, com o lembrete gravado e ainda não entregue. */
      const comLembrete = async (dados: object, extra: Record<string, unknown> = VAZIO) => {
        const paciente = await comContatos(dados);
        const { id } = await criar(a, paciente, extra);
        await rodadas();
        destinos = [];
        const inicio = new Date((await um('select inicio_em from agenda_consultas where id=$1', [id])).inicio_em);
        const lembretes = new ServicoLembretesAgenda(executor, comunicacoes, cripto);
        await lembretes.processarLembretesConsulta(a.tenantId, new Date(inicio.getTime() - 86_400_000));
        const { lembrete } = await um(`select id as lembrete from mensagens_notificacao where payload->>'evento'='agenda.consulta.lembrete'`);
        expect(destinos).toEqual([]);
        return { paciente, id, lembrete: lembrete as string };
      };
      const situacao = (id: string) => um('select status, erro from mensagens_notificacao where id=$1', [id]);

      it.each(CANAIS)('%s: sem mudança na ficha, ele sai', async (canal) => {
        await comLembrete(UMA[canal]);
        await outbox.processarPendentes();
        expect(destinos).toEqual([ANTIGO[canal]]);
      });

      describe.each(CANAIS)('%s', (canal) => {
        const outro = canal === 'email' ? 'whatsapp' : 'email';
        it.each([
          ['a ficha perde o contato', {}, 'contato_alterado'],
          ['a ficha troca o contato', NOVO, 'contato_alterado'],
          ['o paciente recusa o canal', { ...ANTIGO, preferencias: { [canal]: false } }, 'preferencia_alterada'],
          ['o paciente passa a preferir o outro canal', { ...ANTIGO, preferencias: { canalPreferido: outro } }, 'preferencia_alterada']
        ])('%s antes da entrega: não sai', async (_nome, dados, erro) => {
          const { paciente, lembrete } = await comLembrete(UMA[canal]);
          await contatos(paciente, dados);
          await outbox.processarPendentes();
          expect(destinos).toEqual([]);
          expect(await situacao(lembrete)).toEqual({ status: 'cancelado', erro });
        });

        it('gravado pela versão anterior, sem a origem: a da consulta basta para segurá-lo', async () => {
          const { paciente } = await comLembrete(UMA[canal]);
          const { payload } = await um('select payload from agenda_consultas');
          await semOrigem();
          await owner.query('update agenda_consultas set payload=$1', [JSON.stringify(payload)]);
          await contatos(paciente, {});
          await outbox.processarPendentes();
          expect(destinos).toEqual([]);
        });

        it('consulta anterior à marca de origem: o lembrete sabe que o contato era o da ficha', async () => {
          const { paciente } = await comLembrete(UMA[canal]);
          await owner.query(`update agenda_consultas set payload = payload - 'emailContatoConfirmado' - 'whatsappContatoConfirmado'`);
          await contatos(paciente, {});
          await outbox.processarPendentes();
          expect(destinos).toEqual([]);
        });

        it('foi para o contato da ficha, diferente do digitado na consulta: depende da ficha, mesmo sem a origem', async () => {
          const { paciente } = await comLembrete(UMA[canal], { ...VAZIO, [`${canal}Contato`]: DIGITADO[`${canal}Contato`] });
          await semOrigem();
          await contatos(paciente, {});
          await outbox.processarPendentes();
          expect(destinos).toEqual([]);
        });

        it('foi para o contato digitado, porque a ficha não tinha: sai, a menos que o paciente recuse o canal', async () => {
          const digitado = { ...VAZIO, [`${canal}Contato`]: DIGITADO[`${canal}Contato`] };
          const primeiro = await comLembrete({}, digitado);
          await contatos(primeiro.paciente, NOVO);
          await outbox.processarPendentes();
          expect(destinos).toEqual([DIGITADO[`${canal}Contato`]]);
          await owner.query('truncate outbox_eventos, mensagens_notificacao, agenda_consultas cascade');
          const segundo = await comLembrete({}, digitado);
          await contatos(segundo.paciente, { preferencias: { [canal]: false } });
          await outbox.processarPendentes();
          expect(destinos).toEqual([]);
        });
      });

      describe('R4-788-29: a consulta muda sem mudar o início', () => {
        const SALA = 'https://sala.exemplo.test/antiga';
        const ONLINE = { ...VAZIO, modalidade: 'online', linkTeleconsulta: SALA };
        const mudarSemMoverInicio = async (id: string, dados: object) => {
          const { inicio_em: inicio, fim_em: fim } = await um('select inicio_em, fim_em from agenda_consultas where id=$1', [id]);
          await agenda.remarcarConsulta(a.tenantId, id, {
            inicioEm: new Date(inicio).toISOString(), fimEm: new Date(fim).toISOString(), modalidade: 'online', linkTeleconsulta: SALA, ...dados
          } as never, a.admin);
        };

        it.each(CANAIS)('%s: a sala, o fim ou a modalidade mudam, e o lembrete velho não sai', async (canal) => {
          for (const muda of [
            (id: string) => mudarSemMoverInicio(id, { linkTeleconsulta: 'https://sala.exemplo.test/nova' }),
            (id: string) => mudarSemMoverInicio(id, { duracaoMinutos: 30, fimEm: undefined }),
            (id: string) => owner.query(`update agenda_consultas set modalidade='presencial', link_teleconsulta=null where id=$1`, [id])
          ]) {
            const { id, lembrete } = await comLembrete(UMA[canal], ONLINE);
            await muda(id);
            await outbox.processarPendentes();
            expect(destinos).toEqual([]);
            expect(await situacao(lembrete)).toEqual({ status: 'cancelado', erro: 'consulta_alterada' });
            await owner.query('truncate outbox_eventos, mensagens_notificacao, agenda_consultas cascade');
          }
        });

        it.each(CANAIS)('%s: remarcada para o mesmo horário e a mesma sala, o lembrete continua certo e sai', async (canal) => {
          const { id } = await comLembrete(UMA[canal], ONLINE);
          await mudarSemMoverInicio(id, { observacoes: 'texto interno' });
          await outbox.processarPendentes();
          expect(destinos).toEqual([ANTIGO[canal]]);
        });
      });

      it.each([
        ['cancelada', (id: string) => cancelar(id)],
        ['remarcada', () => remarcar(a)],
        ['com a ficha em eliminação', async () => owner.query(`update pacientes set status_ciclo_vida='DELETION_PENDING' where id=(select paciente_id from agenda_consultas)`)]
      ])('consulta %s antes da entrega: o lembrete não sai', async (_nome, mudar) => {
        const { id, lembrete } = await comLembrete(UMA.email);
        await mudar(id);
        await outbox.processarPendentes();
        expect(enviados).not.toContain('email:undefined');
        expect((await situacao(lembrete)).status).toBe('cancelado');
      });
    });
  });

  it('R4-788-07: consulta passada remarcada para o futuro volta a aceitar o reenvio pela tela', async () => {
    const ontem = new Date(Date.now() - 86_400_000);
    const { id } = await criar(a, await ficha(a), { inicioEm: ontem.toISOString(), fimEm: new Date(ontem.getTime() + 3_600_000).toISOString() });
    const passada = { email: { status: 'ignorado', motivo: 'consulta_passada' }, whatsapp: { status: 'ignorado', motivo: 'consulta_passada' } };
    expect(await resumo(id)).toMatchObject(passada);
    // Enquanto o horário já passou, reenviar continua sem efeito.
    await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
    expect(await resumo(id)).toMatchObject(passada);
    expect(await avisos(a)).toEqual([]);

    const novo = await remarcar(a);
    await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
    expect(await resumo(id)).toMatchObject({ email: { status: 'pendente' }, whatsapp: { status: 'pendente' } });
    await rodadas();
    expect(saidas()).toEqual(OS_DOIS);
    expect(horarios).toEqual([novo, novo]);
  });

  describe('R4-788-02: ficha eliminada durante a criação', () => {
    const evento = { sincronizado: true, calendarId: 'primary', eventId: 'evento-criado', criadoAgora: true };
    const eliminar = () => owner.query(`update pacientes set status_ciclo_vida='DELETED' where tenant_id=$1 and status_ciclo_vida='ACTIVE'`, [a.tenantId]);
    /** Roda `acao` logo antes ou logo depois de um passo da agenda. */
    const junto = (passo: string, momento: 'antes' | 'depois', acao: () => Promise<unknown>) => {
      const alvo = agenda as unknown as Record<string, (...x: unknown[]) => Promise<unknown>>;
      const original = alvo[passo].bind(agenda);
      return jest.spyOn(alvo, passo).mockImplementation(async (...x) => {
        if (momento === 'antes') await acao();
        const resultado = await original(...x);
        if (momento === 'depois') await acao();
        return resultado;
      });
    };
    const apagarConsultas = () => owner.query('delete from agenda_consultas where tenant_id=$1', [a.tenantId]);

    it('antes da chamada ao Google: 404, sem criar evento', async () => {
      let chamou = false;
      depoisDoCommit = async () => { await eliminar(); };
      duranteGoogle = async () => { chamou = true; };
      await expect(criar(a, await ficha(a))).rejects.toThrow(NotFoundException);
      expect(chamou).toBe(false);
    });

    it('durante a chamada: 404 e o evento criado é removido', async () => {
      resultadoGoogle = evento;
      duranteGoogle = async () => { await eliminar(); };
      await expect(criar(a, await ficha(a))).rejects.toThrow(NotFoundException);
      expect(googleRemovidos).toEqual(['evento-criado']);
    });

    it.each([['ainda existe', false], ['já foi apagada', true]])('depois da última leitura da ficha, com a consulta que %s: 404 e o evento criado é removido', async (_nome, apagar) => {
      resultadoGoogle = evento;
      const espiao = junto('persistirResultadoIntegracoes', 'antes', async () => {
        await eliminar();
        if (apagar) await apagarConsultas();
      });
      try {
        await expect(criar(a, await ficha(a))).rejects.toThrow(NotFoundException);
      } finally {
        espiao.mockRestore();
      }
      expect(googleRemovidos).toEqual(['evento-criado']);
    });

    it.each([
      ['enquanto o evento do cancelamento concorrente é conferido', 'cancelarEventoVinculadoAposCancelamento', false],
      ['depois de os avisos nascerem', 'emitirAvisosPedidos', false],
      ['depois de os avisos nascerem, com a consulta apagada', 'emitirAvisosPedidos', true],
      ['depois de os avisos irem para a fila', 'publicarAvisosGravados', false]
    ])('%s: 404, sem o nome e o horário da criação', async (_nome, passo, apagar) => {
      const espiao = junto(passo, 'depois', async () => { await eliminar(); if (apagar) await apagarConsultas(); });
      try {
        await expect(criar(a, await ficha(a))).rejects.toThrow(new NotFoundException('Consulta nao encontrada.'));
        expect(espiao).toHaveBeenCalledTimes(1);
      } finally {
        espiao.mockRestore();
      }
      await rodadas();
      expect(enviados).toEqual([]);
    });

    it.each([
      ['durante a limpeza do evento criado, na criação', 'compensarEventoGoogleCriado', async () => criar(a, await ficha(a))],
      ['depois de gravar, ao tentar de novo as integrações', 'persistirResultadoIntegracoes', async () => {
        const [{ id }] = await consultas(a);
        return agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
      }],
      ['durante a chamada ao Google, ao tentar de novo as integrações', 'compensarEventoGoogleCriado', async () => {
        const [{ id }] = await consultas(a);
        return agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
      }, true],
      ['depois de publicar, no cancelamento', 'publicarAvisosGravados', async () => {
        const [{ id }] = await consultas(a);
        return agenda.cancelarConsulta(a.tenantId, id, {}, a.admin);
      }]
    ] as Array<[string, string, () => Promise<unknown>, boolean?]>)('%s: 404', async (_nome, passo, operacao, jaCriada = false) => {
      if (passo !== 'compensarEventoGoogleCriado' || jaCriada) await criar(a, await ficha(a));
      if (passo === 'compensarEventoGoogleCriado') {
        resultadoGoogle = evento;
        duranteGoogle = async () => { await owner.query(`update pacientes set status_ciclo_vida='DELETION_PENDING' where tenant_id=$1 and status_ciclo_vida='ACTIVE'`, [a.tenantId]); };
      }
      const espiao = junto(passo, 'depois', () => owner.query(`update pacientes set status_ciclo_vida='DELETED' where tenant_id=$1`, [a.tenantId]));
      try {
        await expect(operacao()).rejects.toThrow(NotFoundException);
        expect(espiao).toHaveBeenCalled();
      } finally {
        espiao.mockRestore();
      }
    });

    it('a resposta mostra a consulta como está no banco, não como foi criada', async () => {
      let novo = '';
      const espiao = junto('emitirAvisosPedidos', 'depois', async () => { novo = await remarcar(a); });
      try {
        expect(await criar(a, await ficha(a))).toMatchObject({ inicioEm: new Date(novo), status: 'reagendada', pacienteNome: 'Paciente sintetico', profissionalNome: 'Profissional sintetico' });
      } finally {
        espiao.mockRestore();
      }
    });

    it('ficha só em eliminação: responde a consulta, sem aviso', async () => {
      duranteGoogle = async () => { await owner.query(`update pacientes set status_ciclo_vida='DELETION_PENDING' where tenant_id=$1 and status_ciclo_vida='ACTIVE'`, [a.tenantId]); };
      const resposta = await criar(a, await ficha(a));
      expect(resposta.id).toBe((await consultas(a)).at(-1)?.id);
      expect(await avisos(a)).toEqual([]);
    });
  });

  it('consulta cancelada durante a chamada ao Google: o aviso de agendamento não sai', async () => {
    duranteGoogle = async () => { await owner.query(`update agenda_consultas set status='cancelada' where tenant_id=$1`, [a.tenantId]); };
    const resposta = await criar(a, await ficha(a));
    expect(await avisos(a)).toEqual([]);
    expect(resposta.notificacoes).toMatchObject({ email: { status: 'ignorado', motivo: 'consulta_encerrada' }, whatsapp: { status: 'ignorado', motivo: 'consulta_encerrada' } });
  });

  it('cancelar uma consulta que já passou continua avisando: a regra do horário é só do agendamento', async () => {
    const { id } = await criar(a, await ficha(a));
    await owner.query(`update agenda_consultas set inicio_em=now() - interval '2 hours', fim_em=now() - interval '1 hour' where id=$1`, [id]);
    await agenda.cancelarConsulta(a.tenantId, id, {}, a.admin);
    await rodadas();
    expect(saidas()).toEqual(['email:cancelamento', 'whatsapp:cancelamento']);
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

    it('R4-788-04: o pedido continua aberto só com o canal que faltou, e a consulta e o outro canal seguem', async () => {
      const resposta = await criar(a, await ficha(a));
      expect((await avisos(a)).map(({ canal }) => canal)).toEqual(['whatsapp']);
      expect(resposta.notificacoes).toMatchObject({ email: { status: 'falhou' }, whatsapp: { status: 'pendente' } });
      // A resposta e o banco não recebem o texto do erro do banco, que poderia citar o conteúdo da linha.
      expect(JSON.stringify([resposta, await pedidos()])).not.toContain('recusa sintetica');
      expect(await pedidos()).toEqual([{ status: 'pendente', tentativas: 0, erro: 'aviso_nao_conferido', canais: ['email'] }]);

      await liberar();
      await rodadas();
      await rodadas();
      expect(saidas()).toEqual(OS_DOIS);
      expect(await resumo(resposta.id)).toMatchObject({ email: { status: 'pendente' }, whatsapp: { status: 'pendente' } });
      expect(await pedidos()).toEqual([{ status: 'processado', tentativas: 1, erro: null, canais: [] }]);
    });

    it('R4-788-04: o canal que já saiu não é refeito, nem com a consulta remarcada antes de o outro conseguir', async () => {
      await criar(a, await ficha(a));
      await outbox.processarPendentes();
      expect(enviados).toEqual(['whatsapp:agendamento']);
      const novo = await remarcar(a);
      await liberar();
      await rodadas();
      expect(enviados).toEqual(['whatsapp:agendamento', 'email:agendamento']);
      expect(horarios[1]).toBe(novo);
    });

    it('R4-788-04: cinco falhas, contando a da criação, deixam o pedido em falha; pela central, só o canal que faltou volta', async () => {
      await criar(a, await ficha(a));
      for (let i = 0; i < 6; i += 1) await conferencia.processarPendentes();
      expect(await pedidos()).toEqual([{ status: 'falhou', tentativas: 4, erro: 'aviso_nao_conferido', canais: ['email'] }]);
      await liberar();
      const evento = (await um(`select id from outbox_eventos where tipo='agenda.avisos.conferir'`)).id;
      await operacoes.reprocessarFalhaComunicacao(a.tenantId, `outbox:${evento}`);
      await rodadas();
      expect(saidas()).toEqual(OS_DOIS);
      expect(await avisos(a)).toHaveLength(2);
    });

    it('o canal que faltou pode ser reenviado pela tela, e o pedido não o repete', async () => {
      const { id } = await criar(a, await ficha(a));
      await liberar();
      await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
      await rodadas();
      await rodadas();
      expect(saidas()).toEqual(OS_DOIS);
      expect(await avisos(a)).toHaveLength(2);
      expect(await conferencias()).toEqual(['processado']);
    });

    it('a rodada não grava o aviso que faltou se a consulta já foi cancelada', async () => {
      await criar(a, await ficha(a), { whatsappContato: undefined });
      await liberar();
      await owner.query(`update agenda_consultas set status='cancelada' where tenant_id=$1`, [a.tenantId]);
      await rodadas();
      expect(await avisos(a)).toEqual([]);
      expect(await conferencias()).toEqual(['processado']);
      expect((await consultas(a))[0].notificacoes).toMatchObject({ email: { status: 'ignorado', motivo: 'consulta_encerrada' } });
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
    await owner.query(`update canais_notificacao set ativo = false where tenant_id=$1 and tipo='email'`, [a.tenantId]);
    await criar(a, p, { whatsappContato: undefined });
    expect((await consultas(a))[0].notificacoes).toMatchObject({
      email: { status: 'ignorado', motivo: 'canal_ausente' }, whatsapp: { status: 'ignorado', motivo: 'contato_ausente' }
    });
    expect(await avisos(a)).toEqual([]);
    expect(await conferencias()).toEqual(['processado']);
  });

  it('com os avisos desligados no pedido, nada é gravado, nem ao reprocessar depois de uma queda', async () => {
    depoisDoCommit = cair;
    await expect(criar(a, await ficha(a), { enviarNotificacoes: false })).rejects.toThrow(ServidorCaiu);
    const [consulta] = await consultas(a);
    expect(await conferencias()).toEqual([]);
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

    /** A associação do contato troca a ficha da mensagem entre a primeira leitura da Central e a trava da linha. */
    const comTrocaDeFicha = (trocar: (vez: number) => Promise<unknown>) => {
      let vez = 0;
      const intercalado = { executar: (tenantId: string, operacao: (m: unknown) => Promise<unknown>) => executor.executar(tenantId, (m) => {
        let lida = false;
        return operacao(new Proxy(m, { get: (alvo, chave) => chave !== 'getRepository' ? Reflect.get(alvo, chave) : (entidade: never) => {
          const repositorio = alvo.getRepository(entidade) as unknown as Record<string, unknown>;
          if ((entidade as { name: string }).name !== 'MensagemNotificacaoOrm') return repositorio;
          return new Proxy(repositorio, { get: (r, k) => k === 'findOne' ? async (opcoes: unknown) => {
            const linha = await (r.findOne as (o: unknown) => Promise<unknown>).call(r, opcoes);
            if (!lida) { lida = true; await trocar(vez += 1); }
            return linha;
          } : typeof r[k as string] === 'function' ? (r[k as string] as (...x: unknown[]) => unknown).bind(r) : r[k as string] });
        } }));
      }) };
      return new ServicoOperacoes(intercalado as never, comunicacoes, {} as never, {} as never, {} as never, cripto);
    };
    const associar = (id: string, pacienteId: string | null) => owner.query('update mensagens_notificacao set paciente_id=$2 where id=$1', [id, pacienteId]);

    it.each([['de outra ficha', false], ['sem ficha', true]])('R4-788-03: mensagem %s associada no meio a uma ficha em eliminação: 409, sem voltar à fila', async (_nome, semFicha) => {
      const bloqueada = await ficha(a, 'DELETION_PENDING');
      const id = await falha(a, semFicha ? null : await ficha(a));
      const central = comTrocaDeFicha((vez) => vez === 1 ? associar(id, bloqueada) : Promise.resolve());
      await expect(central.reprocessarFalhaComunicacao(a.tenantId, `mensagem:${id}`)).rejects.toThrow(ConflictException);
      expect(await estado(id)).toEqual(intacta);
    });

    it('R4-788-03: associada no meio a uma ficha que aceita, a mensagem volta à fila; se não para de mudar, 409', async () => {
      const [uma, outra] = [await ficha(a), await ficha(a)];
      const id = await falha(a, uma);
      const sempre = comTrocaDeFicha((vez) => associar(id, vez % 2 ? outra : uma));
      await expect(sempre.reprocessarFalhaComunicacao(a.tenantId, `mensagem:${id}`)).rejects.toThrow(ConflictException);
      expect(await estado(id)).toEqual(intacta);
      await comTrocaDeFicha((vez) => vez === 1 ? associar(id, uma) : Promise.resolve()).reprocessarFalhaComunicacao(a.tenantId, `mensagem:${id}`);
      expect(await estado(id)).toMatchObject({ status: 'pendente', reenvio_explicito: true });
    });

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
