import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { DataSource, DataSourceOptions, EntityManager } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { EnviosGoogleAgenda1720000001100 } from '../../../infraestrutura/banco-dados/migracoes/1720000001100-EnviosGoogleAgenda';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ServicoPacientes } from '../../pacientes/aplicacao/servico-pacientes';
import { EnviosGoogle } from './envios-google';
import { eliminarAgendaDaFicha } from './limpar-agenda-ficha';
import { ProcessadorEnviosGoogle } from './processador-envios-google';
import { ProcessadorLimpezaAgenda } from './processador-limpeza-agenda';
import { ServicoAgenda } from './servico-agenda';
import { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import { identificadorEventoGoogleDaConsulta as idFixo, marcaDestinoGoogle, ServicoGoogleCalendar } from './servico-google-calendar';
import { ServicoSincronizacaoGoogleCalendar } from './servico-sincronizacao-google-calendar';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;
const cripto = new CriptografiaDadosSensiveis();
const resposta = (status: number, corpo?: unknown) => new Response(corpo === undefined ? null : JSON.stringify(corpo), { status });
const esperar = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

interface Clinica { tenantId: string; profissionalId: string; admin: UsuarioAutenticado }
interface Evento { versao: number; corpo: { id: string; status: string; summary: string; start: { dateTime: string }; [campo: string]: unknown } }
type Metodo = 'POST' | 'PATCH' | 'DELETE';

suite('CV-04 fatia 4b: envio ao Google por fila (PostgreSQL descartável)', () => {
  const envAntes = { ...process.env };
  const fetchAntes = global.fetch;
  let container: StartedTestContainer, owner: DataSource, runtime: DataSource, a: Clinica, b: Clinica;
  let agenda: ServicoAgenda, rotina: ProcessadorEnviosGoogle, envios: EnviosGoogle;
  const um = async (sql: string, parametros: unknown[] = []) => (await owner.query(sql, parametros))[0];

  /** Google de mentira, com estado: uma conta só. O evento guarda o corpo recebido e muda de versão a cada escrita. */
  const eventos = new Map<string, Evento>();
  let chamadas: Array<{ metodo: string; url: string }>, tokens: string[];
  let tokenRecusado: boolean, contaFora: string | undefined;
  /** Antes de o Google aplicar a escrita. Devolver uma resposta a impede; lançar perde a conexão. */
  let aoReceber: (metodo: Metodo) => Promise<Response | void>;
  /** Depois de aplicada, antes de a resposta chegar. */
  let aoResponder: (metodo: Metodo) => Promise<void>;
  const escritas = () => chamadas.filter(({ metodo }) => metodo !== 'GET').map(({ metodo }) => metodo);
  const ativos = () => [...eventos.values()].filter(({ corpo }) => corpo.status !== 'cancelled').map(({ corpo }) => ({ id: corpo.id, inicio: new Date(corpo.start.dateTime).toISOString() }));

  async function google(entrada: unknown, opcoes?: { method?: string; body?: unknown; headers?: Record<string, string> }): Promise<Response> {
    const url = String(entrada), metodo = opcoes?.method ?? 'GET';
    if (url.includes('oauth2') || url.includes('/token')) {
      const token = String(new URLSearchParams(String(opcoes?.body)).get('refresh_token'));
      tokens.push(token);
      if (tokenRecusado) return resposta(400, { error: 'invalid_grant', error_description: 'Conta de Ana' });
      return contaFora === token ? resposta(503) : resposta(200, { access_token: token });
    }
    chamadas.push({ metodo, url });
    if (!url.includes('/events')) return resposta(200, { id: 'profissional@exemplo.test' });
    const id = decodeURIComponent(/\/events\/([^?]+)/.exec(url)?.[1] ?? '');
    if (metodo === 'GET') {
      if (!id) return resposta(200, { items: [...eventos.values()].map(({ corpo, versao }) => ({ ...corpo, etag: `"${versao}"` })), nextSyncToken: 'sintetico' });
      const lido = eventos.get(id);
      return lido ? resposta(200, { ...lido.corpo, etag: `"${lido.versao}"` }) : resposta(404);
    }
    const recusa = await aoReceber(metodo as Metodo);
    if (recusa) return recusa;
    const corpo = opcoes?.body ? JSON.parse(String(opcoes.body)) : {};
    const chave = id || corpo.id, atual = eventos.get(chave);
    if (metodo === 'POST') {
      if (atual) return resposta(409);
      eventos.set(chave, { versao: 1, corpo: { status: 'confirmed', ...corpo } });
    } else {
      if (!atual) return resposta(404);
      if (metodo === 'DELETE' && atual.corpo.status === 'cancelled') return resposta(410);
      const condicao = opcoes?.headers?.['If-Match'];
      if (condicao && condicao !== `"${atual.versao}"`) return resposta(412);
      eventos.set(chave, { versao: atual.versao + 1, corpo: { ...atual.corpo, ...corpo, ...(metodo === 'DELETE' ? { status: 'cancelled' } : {}) } });
    }
    await aoResponder(metodo as Metodo);
    const gravado = eventos.get(chave)!;
    return metodo === 'DELETE' ? resposta(204) : resposta(200, { ...gravado.corpo, etag: `"${gravado.versao}"`, htmlLink: 'https://calendar.google.test/evento' });
  }

  const montar = (executor = new ExecutorTenant(runtime)) => {
    const calendario = new ServicoGoogleCalendar();
    const conexoes = new ServicoConexaoGoogleCalendar(executor, cripto, {} as never, calendario, runtime);
    const servico = new ServicoAgenda(executor, cripto, calendario, { listarCanais: async () => [], listarTemplates: async () => [] } as never, conexoes,
      { reconciliarConsultaNaTransacao: async () => undefined } as never);
    return {
      agenda: servico, rotina: new ProcessadorEnviosGoogle(runtime, executor, calendario, conexoes), envios: new EnviosGoogle(executor, calendario, conexoes),
      sincronizacao: new ServicoSincronizacaoGoogleCalendar(runtime, executor, conexoes, calendario, servico)
    };
  };

  beforeAll(async () => {
    for (const nome of ['DATABASE_URL', 'BANCO_HOST', 'BANCO_PORTA', 'BANCO_USUARIO', 'BANCO_SENHA', 'BANCO_NOME', 'BANCO_SSL', 'BANCO_EXECUTAR_MIGRACOES',
      'GOOGLE_CALENDAR_REFRESH_TOKEN', 'GOOGLE_CALENDAR_ID', 'GOOGLE_CALENDAR_TOKEN_URI']) delete process.env[nome];
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'cliente-sintetico';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'sintetico';
    container = await new GenericContainer('timescale/timescaledb-ha:pg15')
      .withEnvironment({ POSTGRES_USER: 'octaclin', POSTGRES_PASSWORD: 'octaclin_testcontainers', POSTGRES_DB: 'envios_google_sintetica' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections', 2)).start();
    const opcoes = {
      ...criarOpcoesTypeOrm(), type: 'postgres', host: container.getHost(), port: container.getMappedPort(5432),
      username: 'octaclin', password: 'octaclin_testcontainers', database: 'envios_google_sintetica', ssl: false,
      synchronize: false, logging: false, migrationsRun: false
    } as DataSourceOptions;
    owner = await new DataSource(opcoes).initialize();
    await owner.runMigrations();
    await owner.query(`create role envios_google_runtime with login password 'envios_google_sintetica' nosuperuser nocreatedb nocreaterole nobypassrls;
      grant usage on schema public to envios_google_runtime; grant select,insert,update,delete on all tables in schema public to envios_google_runtime;
      grant usage on all sequences in schema public to envios_google_runtime;`);
    runtime = await new DataSource({ ...opcoes, username: 'envios_google_runtime', password: 'envios_google_sintetica' } as DataSourceOptions).initialize();
    ({ agenda, rotina, envios } = montar());
    a = await criarClinica();
    b = await criarClinica();
  }, 180_000);

  afterAll(async () => {
    global.fetch = fetchAntes;
    try { await runtime?.destroy(); } finally {
      try { await owner?.destroy(); } finally { await container?.stop(); process.env = envAntes; }
    }
  });

  beforeEach(async () => {
    await owner.query('truncate agenda_envios_google, agenda_remocoes_google, agenda_consultas, profissionais_google_conexao cascade');
    eventos.clear();
    [chamadas, tokens, tokenRecusado, contaFora] = [[], [], false, undefined];
    aoReceber = async () => undefined;
    aoResponder = async () => undefined;
    global.fetch = jest.fn(google) as never;
  });
  afterEach(() => jest.restoreAllMocks());

  async function criarClinica(): Promise<Clinica> {
    const tenantId = (await um(`insert into tenants(nome,slug) values('Clinica sintetica',$1) returning id`, [randomUUID()])).id;
    const usuarioId = (await um(`insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,$3,'sintetica','SuperAdmin') returning id`,
      [tenantId, randomUUID(), cripto.criptografar('admin@exemplo.test')])).id;
    const profissionalId = (await um('insert into profissionais(tenant_id,usuario_id,nome_criptografado) values($1,$2,$3) returning id',
      [tenantId, usuarioId, cripto.criptografar('Profissional sintetico')])).id;
    return { tenantId, profissionalId, admin: { tenantId, usuarioId, papel: 'SuperAdmin', emailHash: 'sintetico', permissoes: [] } };
  }
  const conectar = (c = a, token = 'token-sintetico') => owner.query(
    `insert into profissionais_google_conexao(tenant_id,profissional_id,refresh_token_criptografado,calendar_id,conectado_em) values($1,$2,$3,'primary',now())
     on conflict (tenant_id, profissional_id) do update set refresh_token_criptografado=excluded.refresh_token_criptografado, desconectado_em=null, conectado_em=now()`,
    [c.tenantId, c.profissionalId, cripto.criptografar(token)]);
  const desconectar = () => owner.query('update profissionais_google_conexao set desconectado_em=now()');

  let dia = 0;
  const horario = () => {
    const inicio = new Date(Date.UTC(2031, 0, 1, 13) + (dia += 1) * 86_400_000);
    return { inicioEm: inicio.toISOString(), fimEm: new Date(inicio.getTime() + 3_600_000).toISOString() };
  };
  const ficha = async (c = a) => (await um(`insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado) values($1,$2,$3) returning id`,
    [c.tenantId, c.profissionalId, cripto.criptografar('Paciente sintetico')])).id as string;
  const criar = async (c = a, quem = agenda) => {
    const quando = horario();
    const { id } = await quem.criarConsulta(c.tenantId, { pacienteId: await ficha(c), ...quando, emailContato: 'paciente@exemplo.test' } as never, c.admin);
    return { id, inicio: quando.inicioEm };
  };
  const remarcar = async (id: string, quem = agenda) => {
    const quando = horario();
    await quem.remarcarConsulta(a.tenantId, id, quando as never, a.admin);
    return quando.inicioEm;
  };
  const cancelar = (id: string, quem = agenda) => quem.cancelarConsulta(a.tenantId, id, {}, a.admin);
  const estadoDaFicha = (id: string, estado: string) => owner.query('update pacientes set status_ciclo_vida=$2 where id=(select paciente_id from agenda_consultas where id=$1)', [id, estado]);
  /** O servidor cai depois do commit da consulta: a tentativa na hora não acontece. */
  const semEnviar = async <T>(acao: () => Promise<T>): Promise<T> => {
    const espiao = jest.spyOn(EnviosGoogle.prototype, 'enviarAgora').mockResolvedValue();
    try { return await acao(); } finally { espiao.mockRestore(); }
  };
  const rodada = (c = a) => rotina.processarTenant(c.tenantId);
  /** O relógio da fila é o do banco: para o tempo passar, os horários recuam. */
  const passar = (minutos: number) => owner.query(`update agenda_envios_google set proxima_tentativa_em = proxima_tentativa_em - $1 * interval '1 minute'`, [minutos]);
  const pedidos = () => owner.query(`select consulta_id as id, pedido::int, estado, tentativas, ultimo_erro as erro, reserva is not null as reservado,
    round(extract(epoch from proxima_tentativa_em - clock_timestamp()) / 60)::int as espera from agenda_envios_google order by criado_em`);
  const consulta = (id: string) => um(`select status, google_event_id as evento, google_resumo as resumo, google_escritas_respondidas and google_escrita_seq = google_resumo_seq as respondida,
    google_destinos as destinos from agenda_consultas where id=$1`, [id]);
  const eliminar = (pacienteId: string, executor = new ExecutorTenant(runtime)) =>
    new ServicoPacientes(executor, cripto, {} as never).solicitarEliminacaoDadosLgpd(a.tenantId, pacienteId, a.admin);
  const pacienteDe = async (id: string) => (await um('select paciente_id as p from agenda_consultas where id=$1', [id])).p as string;
  const sincronizado = expect.objectContaining({ sincronizado: true });
  const fora = async () => resposta(503);

  describe('caminho comum', () => {
    it('criar, remarcar e cancelar: um evento, no estado de agora, e nada na fila', async () => {
      await conectar();
      const { id, inicio } = await criar();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
      const novo = await remarcar(id);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      await cancelar(id);
      expect(ativos()).toEqual([]);
      expect(escritas()).toEqual(['POST', 'PATCH', 'DELETE']);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ status: 'cancelada', evento: idFixo(id), resumo: sincronizado, respondida: true, destinos: [] });
      await rodada();
      expect(escritas()).toHaveLength(3);
    });

    it('sem conexão própria, a agenda compartilhada do servidor recebe o evento', async () => {
      process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'token-compartilhado';
      process.env.GOOGLE_CALENDAR_ID = 'primary';
      try { await criar(); } finally {
        delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN;
        delete process.env.GOOGLE_CALENDAR_ID;
      }
      expect(tokens[0]).toBe('token-compartilhado');
      expect(ativos()).toHaveLength(1);
      expect(await pedidos()).toEqual([]);
    });

    it('o pedido nasce na transação da consulta: se ele falha, a consulta não existe', async () => {
      await conectar();
      await owner.query('alter table agenda_envios_google add constraint ck_sintetica check (pedido > 1)');
      try { await expect(criar()).rejects.toThrow(/ck_sintetica/); } finally { await owner.query('alter table agenda_envios_google drop constraint ck_sintetica'); }
      expect(await um('select count(*)::int as n from agenda_consultas')).toEqual({ n: 0 });
      expect(chamadas).toEqual([]);
    });
  });

  describe('servidor cai depois de gravar a consulta', () => {
    it('a rotina cria o evento, uma vez', async () => {
      await conectar();
      const { id, inicio } = await semEnviar(() => criar());
      expect(await pedidos()).toEqual([{ id, pedido: 1, estado: 'pendente', tentativas: 0, erro: null, reservado: false, espera: 0 }]);
      await rodada();
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
      expect(escritas()).toEqual(['POST']);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ evento: idFixo(id), resumo: sincronizado, respondida: true });
    });

    it('a tentativa na hora falha por dentro: a consulta marcada continua valendo, e a rotina envia', async () => {
      await conectar();
      const quebrado = jest.spyOn(EnviosGoogle.prototype, 'enviarUm').mockRejectedValue(new Error('banco'));
      const { id, inicio } = await criar();
      quebrado.mockRestore();
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
    });

    it('três remarcações antes do envio: um evento, no último horário', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      let ultimo = '';
      for (let i = 0; i < 3; i += 1) ultimo = await semEnviar(() => remarcar(id));
      expect(await pedidos()).toEqual([expect.objectContaining({ id, pedido: 4 })]);
      await rodada();
      expect(escritas()).toEqual(['POST']);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: ultimo }]);
    });

    it('criada e cancelada antes do envio: o Google não é chamado, e a consulta fica sem evento possível', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      await semEnviar(() => cancelar(id));
      await rodada();
      expect(chamadas).toEqual([]);
      expect(tokens).toEqual([]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ evento: null, resumo: { sincronizado: false, motivo: 'evento_google_ausente' }, respondida: true, destinos: [] });
    });

    it('depois da criação aceita e antes de gravar: a rotina encontra o mesmo evento e não cria outro', async () => {
      await conectar();
      const { id, inicio } = await semEnviar(() => criar());
      const registrar = jest.spyOn(EnviosGoogle.prototype as never, 'registrar').mockRejectedValue(new Error('caiu') as never);
      await expect(envios.enviarUm(a.tenantId)).rejects.toThrow('caiu');
      registrar.mockRestore();
      // Enquanto a reserva vale, ninguém mais tenta.
      await rodada();
      expect(escritas()).toEqual(['POST']);
      await passar(15);
      await rodada();
      expect(escritas()).toEqual(['POST', 'POST']);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
      expect(await consulta(id)).toMatchObject({ evento: idFixo(id), resumo: sincronizado });
      expect(await pedidos()).toEqual([]);
    });

    it('cancelada depois de uma criação sem resposta: a rotina confere e apaga o evento', async () => {
      await conectar();
      aoResponder = async () => { throw new Error('rede'); };
      const { id } = await criar();
      expect(await consulta(id)).toMatchObject({ evento: null, resumo: expect.objectContaining({ motivo: 'falha_google_calendar', envioIncertoDesde: expect.any(String) }) });
      aoResponder = async () => undefined;
      await cancelar(id);
      expect(ativos()).toEqual([]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ status: 'cancelada', evento: idFixo(id), resumo: sincronizado });
    });
  });

  it('cancelada depois de uma criação que não chegou ao Google: a conferência prova a ausência, e o pedido sai', async () => {
    await conectar();
    aoReceber = async () => { throw new Error('rede'); };
    const { id } = await criar();
    aoReceber = async () => undefined;
    const antes = new Date(Date.now() - 3_600_000).toISOString();
    await owner.query(`update agenda_consultas set google_resumo = google_resumo || jsonb_build_object('envioIncertoEm', $2::text, 'envioIncertoDesde', $2::text) where id=$1`, [id, antes]);
    await cancelar(id);
    expect(escritas()).toEqual(['POST']);
    expect(chamadas.length).toBeGreaterThan(1);
    expect(await pedidos()).toEqual([]);
  });

  describe('a consulta muda durante o envio', () => {
    it.each(['antes', 'depois'] as const)('remarcada %s de o Google aplicar a criação: um evento, no horário novo', async (momento) => {
      await conectar();
      let novo = '';
      const gancho = async (metodo: Metodo) => {
        if (metodo !== 'POST' || novo) return;
        novo = 'em curso';
        const { id } = await um('select id from agenda_consultas');
        novo = await remarcar(id);
      };
      if (momento === 'antes') aoReceber = gancho; else aoResponder = gancho;
      const { id } = await criar();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      expect(escritas()).toEqual(['POST', 'PATCH']);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado });
    });

    it.each(['antes', 'depois'] as const)('cancelada %s de o Google aplicar a criação: nenhum evento no fim', async (momento) => {
      await conectar();
      let feito = false;
      const gancho = async (metodo: Metodo) => {
        if (metodo !== 'POST' || feito) return;
        feito = true;
        await cancelar((await um('select id from agenda_consultas')).id);
      };
      if (momento === 'antes') aoReceber = gancho; else aoResponder = gancho;
      const { id } = await criar();
      expect(ativos()).toEqual([]);
      expect(escritas()).toEqual(['POST', 'DELETE']);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ status: 'cancelada', destinos: [] });
    });

    it('cancelada pelo próprio Google durante a atualização: o pedido não fica preso', async () => {
      await conectar();
      const { id } = await criar();
      aoResponder = async (metodo) => {
        if (metodo === 'PATCH') await agenda.cancelarConsultaComoSistema(a.tenantId, id, {}, a.profissionalId, idFixo(id));
      };
      await remarcar(id);
      expect(await consulta(id)).toMatchObject({ status: 'cancelada' });
      expect(await pedidos()).toEqual([]);
      expect(ativos()).toEqual([]);
    });

    it('mudança que não para de chegar: a requisição desiste depois de três envios, e a rotina termina', async () => {
      await conectar();
      const { id } = await criar();
      chamadas = [];
      let ultimo = '', dentro = false, vezes = 0;
      aoResponder = async () => {
        if (dentro || (vezes += 1) > 4) return;
        dentro = true;
        try { ultimo = await remarcar(id); } finally { dentro = false; }
      };
      await remarcar(id);
      expect(escritas()).toHaveLength(3);
      expect(await pedidos()).toHaveLength(1);
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: ultimo }]);
      expect(await pedidos()).toEqual([]);
    });
  });

  describe('dois envios ao mesmo tempo', () => {
    it.each(['a requisição e a rotina', 'duas rotinas'])('%s: uma chamada só', async (quem) => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      aoReceber = async () => { await esperar(150); };
      const primeiro = quem === 'duas rotinas' ? rodada() : envios.enviarAgora(a.tenantId, id);
      await Promise.all([primeiro, rodada()]);
      expect(escritas()).toEqual(['POST']);
      expect(await pedidos()).toEqual([]);
    });

    it('a tentativa na hora envia a própria consulta, e não a mais antiga da fila', async () => {
      await conectar();
      const antiga = await semEnviar(() => criar());
      const nova = await criar();
      expect(ativos()).toEqual([{ id: idFixo(nova.id), inicio: nova.inicio }]);
      expect(await pedidos()).toEqual([expect.objectContaining({ id: antiga.id })]);
    });

    it('pedido em uso por outra transação não prende os seguintes', async () => {
      await conectar();
      const presa = await semEnviar(() => criar());
      const livre = await semEnviar(() => criar());
      await owner.transaction(async (g) => {
        await g.query('select 1 from agenda_envios_google where consulta_id=$1 for update', [presa.id]);
        await rodada();
        expect(ativos()).toEqual([{ id: idFixo(livre.id), inicio: livre.inicio }]);
      });
    });

    it('a reabertura não espera por pedido em uso: a eliminação da ficha, que trava vários, não entra em impasse com ela', async () => {
      await conectar();
      const presa = await semEnviar(() => criar());
      const livre = await semEnviar(() => criar());
      await owner.query(`update agenda_envios_google set estado='bloqueado'`);
      await owner.transaction(async (g) => {
        await g.query('select 1 from agenda_envios_google where consulta_id=$1 for update', [presa.id]);
        await rodada();
        expect(ativos()).toEqual([{ id: idFixo(livre.id), inicio: livre.inicio }]);
      });
      await rodada();
      expect(ativos()).toHaveLength(2);
    });

    it('uma remarcação durante o envio não abre outro envio ao lado dele', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      let juntos = 0, maximo = 0, novo = '';
      aoReceber = async () => {
        maximo = Math.max(maximo, (juntos += 1));
        if (!novo) { novo = await remarcar(id); await rodada(); }
        juntos -= 1;
      };
      await rodada();
      expect(maximo).toBe(1);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      expect(await pedidos()).toEqual([]);
    });

    it('quem perdeu a reserva grava o que o Google respondeu, mas não mexe no pedido de quem a tem', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      aoResponder = async () => { await owner.query(`update agenda_envios_google set reserva=gen_random_uuid(), proxima_tentativa_em=now() + interval '15 minutes'`); };
      await expect(envios.enviarUm(a.tenantId)).resolves.toBe('sem_reserva');
      expect(await consulta(id)).toMatchObject({ evento: idFixo(id) });
      expect(await pedidos()).toEqual([expect.objectContaining({ id, reservado: true, tentativas: 1 })]);
    });
  });

  describe('falhas do Google', () => {
    it('espera cada vez mais entre as tentativas; depois da última, bloqueia e para', async () => {
      await conectar();
      aoReceber = fora;
      const { id } = await criar();
      for (const [indice, espera] of [1, 5, 30, 120, 360, 1440].entries()) {
        expect(await pedidos()).toEqual([{ id, pedido: 1, estado: 'pendente', tentativas: indice + 1, erro: 'falha_google_calendar', reservado: false, espera }]);
        await rodada();
        expect(escritas()).toHaveLength(indice + 1);
        await passar(espera);
        await rodada();
      }
      expect(await pedidos()).toEqual([expect.objectContaining({ estado: 'bloqueado', tentativas: 7, erro: 'falha_google_calendar' })]);
      expect(await consulta(id)).toMatchObject({ resumo: expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar' }) });
      await passar(10_000);
      await rodada();
      expect(escritas()).toHaveLength(7);

      // Tentar de novo pela tela recomeça.
      aoReceber = async () => undefined;
      await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
      expect(ativos()).toHaveLength(1);
      expect(await pedidos()).toEqual([]);
    });

    it('uma mudança da consulta recomeça as tentativas do pedido bloqueado', async () => {
      await conectar();
      aoReceber = fora;
      const { id } = await criar();
      await owner.query(`update agenda_envios_google set estado='bloqueado', tentativas=7`);
      await remarcar(id);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, pedido: 2, estado: 'pendente', tentativas: 1, espera: 1 })]);
    });

    it('acesso revogado bloqueia na hora; a rotina não insiste; reconectar envia', async () => {
      await conectar();
      tokenRecusado = true;
      const { id, inicio } = await criar();
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'google_revogado' })]);
      await rodada();
      expect(tokens).toHaveLength(1);
      tokenRecusado = false;
      await conectar(a, 'token-novo');
      await rodada();
      expect(tokens.at(-1)).toBe('token-novo');
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
      expect(await pedidos()).toEqual([]);
    });

    it('acesso revogado que volta a falhar com a credencial nova bloqueia de novo, sem repetir a cada rodada', async () => {
      await conectar();
      tokenRecusado = true;
      await criar();
      await conectar(a, 'token-novo');
      for (let i = 0; i < 3; i += 1) await rodada();
      expect(tokens).toEqual(['token-sintetico', 'token-novo']);
      expect(await pedidos()).toEqual([expect.objectContaining({ estado: 'bloqueado', erro: 'google_revogado' })]);
    });

    it('reaberto com credencial nova, o pedido recomeça as tentativas', async () => {
      await conectar();
      aoReceber = fora;
      const { id } = await criar();
      await owner.query(`update agenda_envios_google set estado='bloqueado', tentativas=7`);
      await conectar(a, 'token-novo');
      await rodada();
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', tentativas: 1, espera: 1 })]);
    });

    it('uma consulta com falha não segura as outras da clínica', async () => {
      await conectar();
      const [ruim, boa] = [await semEnviar(() => criar()), await semEnviar(() => criar())];
      let primeira = true;
      aoReceber = async () => { if (primeira) { primeira = false; return resposta(503); } };
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(boa.id), inicio: boa.inicio }]);
      expect(await pedidos()).toEqual([expect.objectContaining({ id: ruim.id, tentativas: 1 })]);
    });
  });

  describe('conexão com o Google (decisão 4)', () => {
    it('conectar não envia as consultas marcadas antes', async () => {
      const { id } = await criar();
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ resumo: { sincronizado: false, motivo: 'configuracao_ausente' }, respondida: true });
      await conectar();
      await rodada();
      expect(chamadas).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });

    it('desconectar com pedido na fila bloqueia; reconectar retoma só o que estava nela, com o estado de agora', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      await desconectar();
      await rodada();
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'google_desconectado' })]);
      const novo = await remarcar(id);
      await criar();
      await rodada();
      expect(tokens).toEqual([]);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, pedido: 2, estado: 'bloqueado' })]);
      await conectar(a, 'token-novo');
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      expect(await pedidos()).toEqual([]);
    });

    it('cancelada enquanto o pedido espera a reconexão, sem nada enviado: sai da fila sem chamar o Google', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      await desconectar();
      await rodada();
      await cancelar(id);
      await rodada();
      expect(await pedidos()).toEqual([]);
      expect(tokens).toEqual([]);
      expect(await consulta(id)).toMatchObject({ resumo: { sincronizado: false, motivo: 'evento_google_ausente' }, respondida: true, destinos: [] });
    });
  });

  describe('consulta que já começou (decisão 2)', () => {
    const comecou = (id: string) => owner.query(`update agenda_consultas set inicio_em=now() - interval '1 minute' where id=$1`, [id]);

    it.each([['criação', false], ['atualização', true]])('%s na fila sai sem chamar o Google', async (_nome, comEvento) => {
      await conectar();
      const { id } = await (comEvento ? criar() : semEnviar(() => criar()));
      if (comEvento) await semEnviar(() => remarcar(id));
      await comecou(id);
      chamadas = [];
      await rodada();
      expect(chamadas).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });

    it('cancelamento ainda sai', async () => {
      await conectar();
      const { id } = await criar();
      await comecou(id);
      await cancelar(id);
      expect(ativos()).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });

    it('pedido bloqueado também sai quando a consulta começa', async () => {
      await conectar();
      tokenRecusado = true;
      const { id } = await criar();
      await comecou(id);
      await rodada();
      expect(tokens).toHaveLength(1);
      expect(await pedidos()).toEqual([]);
    });
  });

  describe('ficha em eliminação', () => {
    it('criação e atualização esperam sem gastar tentativa; a ficha volta a ativa e o envio sai', async () => {
      await conectar();
      const { id, inicio } = await semEnviar(() => criar());
      await estadoDaFicha(id, 'DELETION_PENDING');
      await rodada();
      expect(chamadas).toEqual([]);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, tentativas: 0, reservado: false })]);
      await estadoDaFicha(id, 'ACTIVE');
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
    });

    it('entra em eliminação durante o acesso à conta: nada é criado, e a tentativa não conta', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      const ler = ServicoGoogleCalendar.prototype['lerDestino' as never] as (...x: unknown[]) => Promise<unknown>;
      jest.spyOn(ServicoGoogleCalendar.prototype as never, 'lerDestino').mockImplementation((async function (this: unknown, ...x: unknown[]) {
        await estadoDaFicha(id, 'DELETION_PENDING');
        return ler.apply(this, x);
      }) as never);
      await rodada();
      expect(escritas()).toEqual([]);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', tentativas: 0, erro: null })]);
    });

    it('entra em eliminação depois da reserva: nem o acesso à conta é pedido, e nenhum envio fica sem resposta', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      const decidir = EnviosGoogle.prototype['decidir' as never] as (...x: unknown[]) => Promise<unknown>;
      jest.spyOn(EnviosGoogle.prototype as never, 'decidir').mockImplementation((async function (this: unknown, ...x: unknown[]) {
        await estadoDaFicha(id, 'DELETION_PENDING');
        return decidir.apply(this, x);
      }) as never);
      await rodada();
      expect(tokens).toEqual([]);
      expect(await um('select google_escritas_respondidas as r from agenda_consultas where id=$1', [id])).toEqual({ r: true });
      expect(await pedidos()).toEqual([expect.objectContaining({ id, tentativas: 0 })]);
    });

    it('consulta que começou durante a espera deixa a fila', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      await estadoDaFicha(id, 'DELETION_PENDING');
      await owner.query(`update agenda_consultas set inicio_em=now() - interval '1 minute' where id=$1`, [id]);
      await rodada();
      expect(tokens).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });

    it('cancelamento sai, sem avisar os convidados', async () => {
      await conectar();
      const { id } = await criar();
      await estadoDaFicha(id, 'DELETION_PENDING');
      await cancelar(id);
      expect(ativos()).toEqual([]);
      expect(chamadas.find(({ metodo }) => metodo === 'DELETE')!.url).toContain('sendUpdates=none');
    });

    it('com a ficha ativa, o cancelamento avisa os convidados', async () => {
      await conectar();
      await cancelar((await criar()).id);
      expect(chamadas.find(({ metodo }) => metodo === 'DELETE')!.url).toContain('sendUpdates=all');
    });
  });

  describe('ficha eliminada', () => {
    const remocoes = async () => (await owner.query('select consulta_id as id from agenda_remocoes_google')).map((l: { id: string }) => l.id);

    it('pedido ainda na fila: sai com a ficha, e nada vai ao Google', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      await expect(eliminar(await pacienteDe(id))).resolves.toMatchObject({ status: 'DELETED' });
      expect(await pedidos()).toEqual([]);
      await rodada();
      expect(chamadas).toEqual([]);
      expect(await remocoes()).toEqual([]);
    });

    it('só os pedidos da própria ficha saem', async () => {
      await conectar();
      const [dela, outra] = [await semEnviar(() => criar()), await semEnviar(() => criar())];
      await eliminar(await pacienteDe(dela.id));
      expect(await pedidos()).toEqual([expect.objectContaining({ id: outra.id })]);
    });

    it.each(['antes', 'depois'] as const)('eliminada %s de o Google aplicar a criação: o evento fica com tarefa de remoção, e o envio não repete', async (momento) => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      const gancho = async () => { await eliminar(await pacienteDe(id)); };
      if (momento === 'antes') aoReceber = gancho; else aoResponder = gancho;
      await rodada();
      expect(ativos()).toHaveLength(1);
      expect(await remocoes()).toEqual([id]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ evento: null, destinos: [marcaDestinoGoogle(id, 'profissional@exemplo.test')] });
      await rodada();
      expect(escritas()).toEqual(['POST']);
    });

    it('a decisão de enviar espera a eliminação em curso e desiste', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      const p = await pacienteDe(id);
      let terminou = false;
      const executor = new ExecutorTenant(runtime);
      // A reserva já foi feita; a decisão chega com a eliminação aberta.
      const decidir = EnviosGoogle.prototype['decidir' as never] as (...x: unknown[]) => Promise<unknown>;
      let liberar!: () => void, chegou!: () => void;
      const aberta = new Promise<void>((r) => { liberar = r; }), reservou = new Promise<void>((r) => { chegou = r; });
      jest.spyOn(EnviosGoogle.prototype as never, 'decidir').mockImplementation((async function (this: unknown, ...x: unknown[]) {
        chegou();
        await aberta;
        return decidir.apply(this, x);
      }) as never);
      const envio = envios.enviarUm(a.tenantId).finally(() => { terminou = true; });
      await reservou;
      await executor.executar(a.tenantId, async (g: EntityManager) => {
        await g.query('select 1 from pacientes where id=$1 for update', [p]);
        await g.query(`update pacientes set status_ciclo_vida='DELETED' where id=$1`, [p]);
        await eliminarAgendaDaFicha(g, cripto, a.tenantId, p);
        liberar();
        await esperar(300);
        expect(terminou).toBe(false);
      });
      await expect(envio).resolves.toBe('sem_reserva');
      expect(chamadas).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });

    it('ficha eliminada por uma versão anterior, que não conhece a fila: o pedido sai sem chamar o Google', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      await estadoDaFicha(id, 'DELETED');
      await rodada();
      expect(chamadas).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });
  });

  describe('evento que a sincronização adota', () => {
    it.each(['adotado antes do envio', 'adotado durante o envio'])('%s: um evento só, no horário de agora', async (ordem) => {
      await conectar();
      aoResponder = async () => { throw new Error('rede'); };
      const { id } = await criar();
      aoResponder = async () => undefined;
      const novo = await semEnviar(() => remarcar(id));
      const adotar = () => montar().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
      if (ordem === 'adotado antes do envio') await adotar();
      else { let feito = false; aoReceber = async () => { if (!feito) { feito = true; await adotar(); } }; }
      await rodada();
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      expect(await consulta(id)).toMatchObject({ evento: idFixo(id), resumo: sincronizado });
      expect(await pedidos()).toEqual([]);
    });

    it('evento excluído no Google não é recriado, e o pedido sai', async () => {
      await conectar();
      aoResponder = async () => { throw new Error('rede'); };
      const { id } = await criar();
      aoResponder = async () => undefined;
      eventos.get(idFixo(id))!.corpo.status = 'cancelled';
      await remarcar(id);
      expect(ativos()).toEqual([]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ evento: null, resumo: { sincronizado: false, motivo: 'evento_google_cancelado' } });
      const feitas = escritas().length;
      await remarcar(id);
      expect(escritas()).toHaveLength(feitas);
      expect(await pedidos()).toEqual([]);
    });
  });

  it('volta de versão: o pedido antigo cuja consulta já foi sincronizada depois dele sai sem chamar o Google', async () => {
    await conectar();
    const { id } = await criar();
    await semEnviar(() => remarcar(id));
    // A versão anterior remarcou de novo e sincronizou, sem conhecer a fila.
    await owner.query(`update agenda_consultas set google_escrita_seq=google_escrita_seq+1, google_resumo_seq=google_escrita_seq+1, google_resumo='{"sincronizado":true}' where id=$1`, [id]);
    chamadas = [];
    await rodada();
    expect(chamadas).toEqual([]);
    expect(await pedidos()).toEqual([]);
  });

  it('remarcada depois que outra versão sincronizou: o pedido renovado é enviado', async () => {
    await conectar();
    const { id } = await criar();
    await semEnviar(() => remarcar(id));
    await owner.query(`update agenda_consultas set google_escrita_seq=google_escrita_seq+1, google_resumo_seq=google_escrita_seq+1, google_resumo='{"sincronizado":true}' where id=$1`, [id]);
    const ultimo = await semEnviar(() => remarcar(id));
    await rodada();
    expect(ativos()).toEqual([{ id: idFixo(id), inicio: ultimo }]);
  });

  describe('a tabela', () => {
    it('não cruza clínica: nem a rotina de uma, nem o papel da aplicação', async () => {
      await conectar(a);
      await conectar(b);
      const { id } = await semEnviar(() => criar(a));
      await rodada(b);
      expect(chamadas).toEqual([]);
      const executor = new ExecutorTenant(runtime);
      await executor.executar(b.tenantId, async (g) => {
        expect(await g.query('select id from agenda_envios_google')).toEqual([]);
        expect((await g.query('update agenda_envios_google set tentativas=9 returning id'))[1]).toBe(0);
        expect((await g.query('delete from agenda_envios_google returning id'))[1]).toBe(0);
      });
      const inserir = (tenantId: string) => executor.executar(b.tenantId, (g) => g.query('insert into agenda_envios_google(tenant_id,consulta_id) values($1,$2)', [tenantId, id]));
      await expect(inserir(a.tenantId)).rejects.toThrow(/row-level security/);
      await expect(inserir(b.tenantId)).rejects.toThrow(/foreign key/);
      expect(await pedidos()).toHaveLength(1);
      await rodada(a);
      expect(ativos()).toHaveLength(1);
    });

    it('não guarda dado do paciente nem texto do Google, e o log não identifica ninguém', async () => {
      await conectar();
      const logs: unknown[] = [];
      for (const nivel of ['log', 'warn', 'error'] as const) jest.spyOn(Logger.prototype, nivel).mockImplementation((...x: unknown[]) => { logs.push(x); });
      tokenRecusado = true;
      const { id } = await criar();
      tokenRecusado = false;
      aoReceber = async () => resposta(500, { error: { message: 'Consulta de Ana <ana@exemplo.test>' } });
      await conectar(a, 'token-novo');
      await rodada();
      jest.spyOn(EnviosGoogle.prototype, 'enviarUm').mockRejectedValue(new Error(`Falha: Ana ${id}`));
      await rotina.processarPendentes();
      const linha = await um('select * from agenda_envios_google');
      expect(Object.keys(linha).sort()).toEqual(['atualizado_em', 'conexao_vista', 'consulta_id', 'criado_em', 'escrita_seq_vista', 'estado', 'id', 'pedido',
        'proxima_tentativa_em', 'reserva', 'tenant_id', 'tentativas', 'ultimo_erro']);
      expect(linha.ultimo_erro).toBe('falha_google_calendar');
      expect(JSON.stringify(logs)).not.toMatch(new RegExp(`Ana|${id}|${a.tenantId}|exemplo`));
      await expect(owner.query(`update agenda_envios_google set ultimo_erro='Falha: Ana'`)).rejects.toThrow(/check constraint/);
    });

    it('segura a consulta: a limpeza de doze meses não a apaga enquanto houver pedido', async () => {
      const { id } = await criar();
      await owner.query(`update agenda_consultas set status='cancelada', inicio_em='2025-01-01T13:00:00Z', fim_em='2025-01-01T14:00:00Z', criado_em='2024-12-01T00:00:00Z' where id=$1`, [id]);
      await owner.query(`update pacientes set status_ciclo_vida='ARCHIVED', arquivado_em='2025-02-01T00:00:00Z' where id=$1`, [await pacienteDe(id)]);
      await owner.query('insert into agenda_envios_google(tenant_id,consulta_id) values($1,$2)', [a.tenantId, id]);
      await expect(owner.query('delete from agenda_consultas where id=$1', [id])).rejects.toThrow(/foreign key/);
      process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA = 'true';
      const limpeza = new ProcessadorLimpezaAgenda(runtime, new ExecutorTenant(runtime), cripto);
      const restam = async () => (await um('select count(*)::int as n from agenda_consultas where id=$1', [id])).n;
      try {
        expect(await limpeza.limpar(new Date())).toMatchObject({ fichasComErro: 0, consultasMantidas: 1, completa: true });
        expect(await restam()).toBe(1);
        await rodada();
        expect(await pedidos()).toEqual([]);
        await limpeza.limpar(new Date());
        expect(await restam()).toBe(0);
      } finally { delete process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA; }
    });

    it('a migration só volta atrás em transação e com a fila vazia', async () => {
      const voltar = async () => {
        const q = owner.createQueryRunner();
        await q.connect();
        await q.startTransaction();
        try { await new EnviosGoogleAgenda1720000001100().down(q); return (await q.query(`select to_regclass('agenda_envios_google') as t`))[0].t; }
        finally { await q.rollbackTransaction(); await q.release(); }
      };
      expect(await voltar()).toBeNull();
      const semTransacao = owner.createQueryRunner();
      try { await expect(new EnviosGoogleAgenda1720000001100().down(semTransacao)).rejects.toThrow('execute em transacao'); } finally { await semTransacao.release(); }
      await conectar();
      await semEnviar(() => criar());
      for (const estado of ['pendente', 'bloqueado']) {
        await owner.query('update agenda_envios_google set estado=$1', [estado]);
        await expect(voltar()).rejects.toThrow('ha envios ao Google na fila');
      }
    });
  });
});
