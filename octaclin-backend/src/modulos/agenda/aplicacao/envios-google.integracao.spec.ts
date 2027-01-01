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
import { ServicoOperacoes } from '../../operacoes/aplicacao/servico-operacoes';
import { ServicoPacientes } from '../../pacientes/aplicacao/servico-pacientes';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { conteudoEventoGoogle } from './conteudo-evento-google';
import { EnviosGoogle } from './envios-google';
import { eliminarAgendaDaFicha } from './limpar-agenda-ficha';
import { ProcessadorEnviosGoogle } from './processador-envios-google';
import { ProcessadorLimpezaAgenda } from './processador-limpeza-agenda';
import { ServicoAgenda } from './servico-agenda';
import { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import {
  alocarSeqEscritaGoogle, ERRO_EVENTO_GOOGLE_DESATUALIZADO, ERRO_EVENTO_GOOGLE_PENDENTE, iniciarEscritaGoogle, marcarInicioDaConferencia, observarEventoDoResultado, observarEventoGoogle,
  registrarResultadoGoogle, resumoGoogleDaConsulta, SQL_GRAVAR_DESTINO_GOOGLE, tirarDestinoGoogle
} from './escrita-google';
import { ERRO_OUTRA_CONTA_GOOGLE, identificadorEventoGoogleDaConsulta as idFixo, marcaDestinoGoogle, type ResultadoGoogleCalendar, ServicoGoogleCalendar } from './servico-google-calendar';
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

  /** Google de mentira, com estado. O evento guarda o corpo recebido e muda de versão a cada escrita. `token-outro` é de outra conta. */
  const eventos = new Map<string, Evento>();
  const daOutra = (id: string) => `outra:${id}`;
  let chamadas: Array<{ metodo: string; url: string }>, tokens: string[];
  let tokenRecusado: boolean, agendaFora: boolean | string, alcancaCompartilhada: boolean;
  /** O que o Google responde a quem pergunta qual é a agenda que está em `agendaFora`. */
  let recusaDaAgenda: readonly [number, unknown?];
  /** Antes de o Google devolver o acesso à conta. */
  let aoAutenticar: () => Promise<void>;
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
      await aoAutenticar();
      if (tokenRecusado) return resposta(400, { error: 'invalid_grant', error_description: 'Conta de Ana' });
      return resposta(200, { access_token: token });
    }
    chamadas.push({ metodo, url });
    const token = opcoes?.headers?.Authorization?.replace('Bearer ', '');
    const pedida = decodeURIComponent(/\/calendars\/([^/?]+)/.exec(url)![1]);
    const daConta = { 'token-outro': 'outra@exemplo.test', 'token-compartilhado': 'servidor@exemplo.test' }[token!] ?? 'profissional@exemplo.test';
    const agendaReal = pedida === 'primary' ? daConta : pedida;
    // Uma agenda com id próprio só existe para a conta que tem acesso a ela.
    if (pedida !== 'primary' && token !== 'token-compartilhado' && !alcancaCompartilhada) return resposta(404);
    if (!url.includes('/events')) return agendaFora === true || agendaFora === agendaReal ? resposta(...recusaDaAgenda) : resposta(200, { id: agendaReal });
    const prefixo = { 'profissional@exemplo.test': '', 'outra@exemplo.test': 'outra:' }[agendaReal] ?? `${agendaReal}:`;
    const chaveDe = (evento: string) => prefixo + evento;
    const id = decodeURIComponent(/\/events\/([^?]+)/.exec(url)?.[1] ?? '');
    if (metodo === 'GET') {
      if (!id) return resposta(200, { items: [...eventos].filter(([chave]) => chave.slice(0, chave.lastIndexOf(':') + 1) === prefixo).map(([, evento]) => evento).map(({ corpo, versao }) => ({ ...corpo, etag: `"${versao}"` })), nextSyncToken: 'sintetico' });
      const lido = eventos.get(chaveDe(id));
      return lido ? resposta(200, { ...lido.corpo, etag: `"${lido.versao}"` }) : resposta(404);
    }
    const recusa = await aoReceber(metodo as Metodo);
    if (recusa) return recusa;
    const corpo = opcoes?.body ? JSON.parse(String(opcoes.body)) : {};
    const chave = chaveDe(id || corpo.id), atual = eventos.get(chave);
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
      sincronizacao: new ServicoSincronizacaoGoogleCalendar(runtime, executor, conexoes, calendario, servico),
      central: new ServicoOperacoes(executor, {} as never, calendario, conexoes, {} as never, cripto)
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
    [chamadas, tokens, tokenRecusado, agendaFora, alcancaCompartilhada, recusaDaAgenda] = [[], [], false, false, false, [503]];
    aoAutenticar = async () => undefined;
    aoReceber = async () => undefined;
    aoResponder = async () => undefined;
    global.fetch = jest.fn(google) as never;
  });
  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN;
    delete process.env.GOOGLE_CALENDAR_ID;
  });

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
  const AGENDA_COMPARTILHADA = 'compartilhada@exemplo.test';
  const configurarCompartilhada = () => {
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'token-compartilhado';
    process.env.GOOGLE_CALENDAR_ID = AGENDA_COMPARTILHADA;
  };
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
  const SEM_PERMISSAO = [403, { error: { errors: [{ reason: 'requiredAccessLevel' }], message: 'Conta de Ana' } }] as const;
  /** Toda escrita que chega a esta agenda recebe a resposta dada. */
  const recusarEm = (agendaReal: string, [status, corpo]: readonly [number, unknown?] = SEM_PERMISSAO) => {
    aoReceber = async () => (chamadas.at(-1)!.url.includes(`/calendars/${encodeURIComponent(agendaReal)}/`) ? resposta(status, corpo) : undefined);
  };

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
    expect((await consulta(id)).resumo).toEqual({ sincronizado: false, motivo: 'evento_google_ausente' });
  });

  it('cancelada logo depois de uma criação sem resposta: o evento ainda pode estar chegando, e a ausência não encerra o pedido', async () => {
    await conectar();
    aoReceber = async () => { throw new Error('rede'); };
    const { id } = await criar();
    aoReceber = async () => undefined;
    await cancelar(id);
    expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', tentativas: 1, erro: 'falha_google_calendar' })]);
    expect(await consulta(id)).toMatchObject({ resumo: expect.objectContaining({ envioIncertoDesde: expect.any(String) }) });
  });

  describe('a conta do Google muda durante a criação (R4-798-12)', () => {
    const umaVez = (acao: () => Promise<unknown>) => { let feito = false; return async () => { if (!feito) { feito = true; await acao(); } }; };

    it('antes de o evento sair: a criação vai só para a conta nova', async () => {
      await conectar();
      const { id, inicio } = await semEnviar(() => criar());
      aoAutenticar = umaVez(() => conectar(a, 'token-outro'));
      await rodada();
      expect(escritas()).toEqual(['POST']);
      expect([...eventos.keys()]).toEqual([daOutra(idFixo(id))]);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ respondida: true, resumo: sincronizado, destinos: [marcaDestinoGoogle(id, 'outra@exemplo.test')] });
    });

    it('desconectada antes de o evento sair: nada é criado, e o pedido espera a reconexão', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      aoAutenticar = umaVez(desconectar);
      await rodada();
      expect(escritas()).toEqual([]);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'google_desconectado' })]);
    });

    it('depois de o evento sair: a conta usada fica registrada, e o pedido pede a conta certa', async () => {
      await conectar();
      const { id, inicio } = await semEnviar(() => criar());
      aoReceber = umaVez(() => conectar(a, 'token-outro')) as never;
      await rodada();
      expect(escritas()).toEqual(['POST']);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
      expect(await consulta(id)).toMatchObject({ evento: idFixo(id), destinos: [marcaDestinoGoogle(id, 'profissional@exemplo.test')] });
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
      // Na conta de hoje, bloqueado não chama o Google.
      chamadas = [];
      await rodada();
      expect(chamadas).toEqual([]);
      await conectar();
      await rodada();
      expect(escritas()).toEqual([]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ respondida: true, resumo: sincronizado });
    });

    it('a mesma conta reconectada depois de o evento sair: confere o evento e termina sem outro aviso', async () => {
      await conectar();
      const { id, inicio } = await semEnviar(() => criar());
      aoReceber = umaVez(() => conectar(a, 'token-renovado')) as never;
      await rodada();
      expect(escritas()).toEqual(['POST']);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado });
    });

    it('desconectada depois de o evento sair: ele foi entregue, e o pedido termina', async () => {
      await conectar();
      const { id, inicio } = await semEnviar(() => criar());
      aoReceber = umaVez(desconectar) as never;
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado });
    });

    it.each([
      ['desconectada', desconectar, 'google_desconectado'],
      ['trocada por outra', () => conectar(a, 'token-outro'), 'conexao_trocada'],
      ['desconectada, e a agenda compartilhada assume', async () => { configurarCompartilhada(); await desconectar(); }, 'conexao_trocada']
    ] as Array<[string, () => Promise<unknown>, string]>)('conta %s antes de a atualização sair: nada novo vai por ela, e reconectada ela recebe (R4-798-17)', async (_nome, mudar, erro) => {
      await conectar();
      const { id, inicio } = await criar();
      const novo = await semEnviar(() => remarcar(id));
      aoAutenticar = umaVez(mudar);
      await rodada();
      await rodada();
      expect(escritas()).toEqual(['POST']);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro })]);
      expect(await consulta(id)).toMatchObject({ resumo: { sincronizado: false } });
      await conectar();
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      expect(await pedidos()).toEqual([]);
    });

    it.each([
      ['desconectada', desconectar],
      ['trocada por outra', () => conectar(a, 'token-outro')]
    ] as Array<[string, () => Promise<unknown>]>)('conta %s antes de a exclusão sair: o evento é apagado mesmo assim (R4-798-17)', async (_nome, mudar) => {
      await conectar();
      const { id } = await criar();
      await semEnviar(() => cancelar(id));
      aoAutenticar = umaVez(mudar);
      await rodada();
      expect(ativos()).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });

    it('remarcada com a conta pessoal, e o evento na agenda compartilhada: pede a conta certa, e ela recebe', async () => {
      configurarCompartilhada();
      const { id } = await criar();
      await conectar();
      const novo = await remarcar(id);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
      await desconectar();
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      expect(await pedidos()).toEqual([]);
    });

    it('agenda compartilhada que não existe mais: é falha comum, porque não há outra conta a conectar', async () => {
      configurarCompartilhada();
      const { id } = await criar();
      process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'token-sem-acesso';
      await remarcar(id);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', erro: 'falha_google_calendar' })]);
      await cancelar(id);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', erro: 'falha_google_calendar' })]);
    });

    it('a consulta começa antes de a divergência ser conferida: a consulta mostra a dúvida, e o evento continua vinculado (R4-798-18)', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      await owner.query(`update agenda_consultas set inicio_em=now() + interval '1 second' where id=$1`, [id]);
      aoReceber = umaVez(async () => { await conectar(a, 'token-outro'); await esperar(1_200); }) as never;
      await rodada();
      expect(escritas()).toEqual(['POST']);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({
        evento: idFixo(id), respondida: true, destinos: [marcaDestinoGoogle(id, 'profissional@exemplo.test')],
        resumo: { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_OUTRA_CONTA_GOOGLE }
      });
      // Cancelada depois, a conta do evento ainda consegue apagá-lo.
      await cancelar(id);
      await conectar();
      await rodada();
      expect(ativos()).toEqual([]);
    });

    it('a Central sincroniza na conta nova enquanto a criação antiga espera resposta: vale o resultado mais novo, e a agenda antiga continua na lista (R4-798-23)', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      const naNova = marcaDestinoGoogle(id, 'outra@exemplo.test');
      aoResponder = umaVez(async () => {
        await conectar(a, 'token-outro');
        eventos.set(daOutra(idFixo(id)), { versao: 1, corpo: { ...eventos.get(idFixo(id))!.corpo } });
        await new ExecutorTenant(runtime).executar(a.tenantId, async (g) => {
          const lida = await g.getRepository(AgendaConsultaOrm).findOneByOrFail({ id });
          const escrita = iniciarEscritaGoogle(lida, conteudoEventoGoogle, await alocarSeqEscritaGoogle(g, a.tenantId, id));
          await registrarResultadoGoogle(g, a.tenantId, lida, { sincronizado: true, calendarId: 'primary', eventId: idFixo(id), destinoComEvento: naNova }, escrita);
        });
      }) as never;
      await expect(envios.enviarUm(a.tenantId)).resolves.toBe('repetir');
      const depois = await consulta(id);
      expect(depois).toMatchObject({ evento: idFixo(id), resumo: sincronizado });
      expect([...depois.destinos].sort()).toEqual([naNova, marcaDestinoGoogle(id, 'profissional@exemplo.test')].sort());
      await rodada();
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado });
    });

    it('evento já criado: apagar segue na conta em que ele está', async () => {
      await conectar();
      const { id } = await criar();
      await semEnviar(() => cancelar(id));
      aoAutenticar = umaVez(() => conectar(a, 'token-outro'));
      await rodada();
      expect(ativos()).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });

    it('remarcada com outra conta conectada: bloqueia com motivo, e a conta do evento retoma', async () => {
      await conectar();
      const { id } = await criar();
      await conectar(a, 'token-outro');
      const novo = await remarcar(id);
      expect(escritas()).toEqual(['POST']);
      expect(await pedidos()).toEqual([expect.objectContaining({ estado: 'bloqueado', erro: 'conexao_trocada' })]);
      await conectar();
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      expect(await pedidos()).toEqual([]);
    });

    it('evento sumido da própria conta, ou agenda que o Google não identifica: continua falha comum', async () => {
      await conectar();
      const { id } = await criar();
      eventos.clear();
      await remarcar(id);
      expect(await pedidos()).toEqual([expect.objectContaining({ estado: 'pendente', erro: 'falha_google_calendar' })]);
      await conectar(a, 'token-outro');
      agendaFora = true;
      await remarcar(id);
      expect(await pedidos()).toEqual([expect.objectContaining({ estado: 'pendente', erro: 'falha_google_calendar' })]);
    });
  });

  describe('cancelamento com mais de uma agenda possível (R4-798-01)', () => {
    const naPrimeira = (id: string) => marcaDestinoGoogle(id, 'profissional@exemplo.test');
    /** A criação chega (ou não) à primeira conta, a resposta se perde, a janela dela passa e o profissional conecta outra conta. */
    const criarSemRespostaETrocar = async (chegou = true) => {
      await conectar();
      const perder = async () => { throw new Error('rede'); };
      if (chegou) aoResponder = perder; else aoReceber = perder;
      const { id } = await criar();
      aoReceber = async () => undefined;
      aoResponder = async () => undefined;
      await owner.query(`update agenda_consultas set google_resumo = google_resumo || jsonb_build_object('envioIncertoEm', $2::text, 'envioIncertoDesde', $2::text) where id=$1`,
        [id, new Date(Date.now() - 3_600_000).toISOString()]);
      await conectar(a, 'token-outro');
      return id;
    };
    const incerta = expect.objectContaining({ sincronizado: false, envioIncertoDesde: expect.any(String) });

    it('a conta de hoje não é a do envio: o pedido fica bloqueado, a incerteza continua, e voltar à conta anterior apaga o evento', async () => {
      const id = await criarSemRespostaETrocar();
      await cancelar(id);
      expect(eventos.get(idFixo(id))!.corpo.status).toBe('confirmed');
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
      expect(await consulta(id)).toMatchObject({ resumo: incerta, destinos: [naPrimeira(id)] });
      const antes = tokens.length;
      await rodada();
      expect(tokens).toHaveLength(antes);
      await conectar();
      await rodada();
      expect(ativos()).toEqual([]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado, respondida: false, destinos: [] });
    });

    it.each([['chegou', true], ['não chegou', false]])('o envio %s à primeira conta, e o evento foi criado na segunda: só termina com as duas resolvidas', async (_nome, chegou) => {
      const id = await criarSemRespostaETrocar(chegou);
      await passar(1);
      await rodada();
      expect(eventos.get(daOutra(idFixo(id)))!.corpo.status).toBe('confirmed');
      await cancelar(id);
      expect(eventos.get(daOutra(idFixo(id)))!.corpo.status).toBe('cancelled');
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
      expect(await consulta(id)).toMatchObject({ destinos: [naPrimeira(id)] });
      await conectar();
      await rodada();
      expect(ativos()).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });

    describe('uma cópia na conta pessoal, sem resposta, e a vinculada na agenda compartilhada (R4-798-16)', () => {
      const naCompartilhada = (id: string) => marcaDestinoGoogle(id, AGENDA_COMPARTILHADA);
      const criarNasDuas = async (chegou = true) => {
        configurarCompartilhada();
        await conectar();
        const perder = async () => { throw new Error('rede'); };
        if (chegou) aoResponder = perder; else aoReceber = perder;
        const { id } = await criar();
        aoReceber = async () => undefined;
        aoResponder = async () => undefined;
        await desconectar();
        await passar(1);
        await rodada();
        expect(ativos()).toHaveLength(chegou ? 2 : 1);
        expect(await consulta(id)).toMatchObject({ resumo: sincronizado, destinos: [naPrimeira(id), naCompartilhada(id)] });
        return id;
      };

      it('apagada a compartilhada, a conta pessoal reconectada confere e apaga a dela', async () => {
        const id = await criarNasDuas();
        await cancelar(id);
        expect(ativos()).toHaveLength(1);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
        expect(await consulta(id)).toMatchObject({ destinos: [naPrimeira(id)] });
        await conectar();
        await rodada();
        expect(ativos()).toEqual([]);
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ resumo: sincronizado, destinos: [] });
      });

      it('a conta pessoal volta antes do cancelamento: apaga a dela e pede a outra', async () => {
        const id = await criarNasDuas();
        await conectar();
        await cancelar(id);
        expect(eventos.get(idFixo(id))!.corpo.status).toBe('cancelled');
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
        expect(await consulta(id)).toMatchObject({ destinos: [naCompartilhada(id)] });
        await desconectar();
        await rodada();
        expect(ativos()).toEqual([]);
        expect(await pedidos()).toEqual([]);
      });

      it('a conta pessoal alcança as duas agendas: apaga as duas sem pedir outra conexão', async () => {
        const id = await criarNasDuas();
        alcancaCompartilhada = true;
        await conectar();
        await cancelar(id);
        expect(ativos()).toEqual([]);
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ destinos: [] });
      });

      it('apagada a compartilhada, que a conta pessoal lê mas não altera: ela confere e apaga a dela (R4-798-21)', async () => {
        const id = await criarNasDuas();
        await cancelar(id);
        alcancaCompartilhada = true;
        recusarEm(AGENDA_COMPARTILHADA);
        await conectar();
        await rodada();
        expect(ativos()).toEqual([]);
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ resumo: sincronizado, destinos: [] });
      });

      it('faltam as duas, e a conta pessoal não pode alterar a compartilhada: apaga a dela e pede a outra conta (R4-798-21)', async () => {
        const id = await criarNasDuas();
        alcancaCompartilhada = true;
        recusarEm(AGENDA_COMPARTILHADA);
        await conectar();
        await cancelar(id);
        expect(eventos.get(idFixo(id))!.corpo.status).toBe('cancelled');
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
        expect(await consulta(id)).toMatchObject({ destinos: [naCompartilhada(id)], resumo: { sincronizado: false, erro: ERRO_OUTRA_CONTA_GOOGLE } });
        aoReceber = async () => undefined;
        await desconectar();
        await rodada();
        expect(ativos()).toEqual([]);
        expect(await pedidos()).toEqual([]);
      });

      it.each([
        ['o Google fora do ar', [503]],
        ['o limite de uso do Google', [403, { error: { errors: [{ reason: 'rateLimitExceeded' }] } }]],
        ['uma recusa sem motivo legível', [403]]
      ] as Array<[string, [number, unknown?]]>)('%s na compartilhada não segura a cópia pessoal nem vira troca de conta (R4-798-21)', async (_nome, recusa) => {
        const id = await criarNasDuas();
        alcancaCompartilhada = true;
        recusarEm(AGENDA_COMPARTILHADA, recusa);
        await conectar();
        await cancelar(id);
        expect(eventos.get(idFixo(id))!.corpo.status).toBe('cancelled');
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', erro: 'falha_google_calendar' })]);
        aoReceber = async () => undefined;
        await passar(5);
        await rodada();
        expect(ativos()).toEqual([]);
        expect(await pedidos()).toEqual([]);
      });

      it('sem permissão na compartilhada e falha passageira na pessoal: tenta de novo, em vez de pedir outra conta (R4-798-21)', async () => {
        const id = await criarNasDuas();
        alcancaCompartilhada = true;
        aoReceber = async () => (chamadas.at(-1)!.url.includes(encodeURIComponent(AGENDA_COMPARTILHADA)) ? resposta(...SEM_PERMISSAO) : resposta(503));
        await conectar();
        await cancelar(id);
        expect(ativos()).toHaveLength(2);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', tentativas: 1, erro: 'falha_google_calendar' })]);
      });

      it('sem permissão na compartilhada e nada na pessoal: cada conta só precisa ser conectada uma vez (R4-798-21)', async () => {
        const id = await criarNasDuas(false);
        alcancaCompartilhada = true;
        recusarEm(AGENDA_COMPARTILHADA);
        await conectar();
        await cancelar(id);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
        aoReceber = async () => undefined;
        await desconectar();
        await rodada();
        expect(ativos()).toEqual([]);
        expect(await pedidos()).toEqual([]);
      });

      it('esta conta não pode nem dizer qual é a agenda configurada: pede a outra conta, sem repetir (R4-798-25)', async () => {
        await conectar();
        const { id } = await criar();
        [agendaFora, recusaDaAgenda] = [true, SEM_PERMISSAO];
        await cancelar(id);
        expect(escritas()).toEqual(['POST']);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
        expect(await consulta(id)).toMatchObject({ resumo: { sincronizado: false, erro: ERRO_OUTRA_CONTA_GOOGLE } });
        agendaFora = false;
        await conectar(a, 'token-renovado');
        await rodada();
        expect(ativos()).toEqual([]);
        expect(await pedidos()).toEqual([]);
      });

      it('recusada a pergunta sobre a agenda pessoal, a compartilhada que ela alcança é apagada mesmo assim (R4-798-25)', async () => {
        const id = await criarNasDuas();
        alcancaCompartilhada = true;
        [agendaFora, recusaDaAgenda] = ['profissional@exemplo.test', SEM_PERMISSAO];
        await conectar();
        await cancelar(id);
        expect(ativos()).toHaveLength(1);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
        expect(await consulta(id)).toMatchObject({ destinos: [naPrimeira(id)] });
      });

      it.each([
        ['o limite de uso do Google', [403, { error: { errors: [{ reason: 'rateLimitExceeded' }] } }]],
        ['uma recusa sem motivo legível', [403]],
        ['a agenda que não existe', [404]]
      ] as Array<[string, [number, unknown?]]>)('%s ao perguntar qual é a agenda configurada continua sendo falha passageira (R4-798-25)', async (_nome, recusa) => {
        await conectar();
        const { id } = await criar();
        [agendaFora, recusaDaAgenda] = [true, recusa];
        await cancelar(id);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', tentativas: 1, erro: 'falha_google_calendar' })]);
        agendaFora = false;
        await passar(1);
        await rodada();
        expect(ativos()).toEqual([]);
      });

      it('a cópia pessoal é vista ativa depois de provada ausente: a prova antiga não volta a valer (R4-798-21)', async () => {
        const id = await criarNasDuas(false);
        alcancaCompartilhada = true;
        recusarEm(AGENDA_COMPARTILHADA);
        await conectar();
        await cancelar(id);
        await new ExecutorTenant(runtime).executar(a.tenantId, (g) => observarEventoGoogle(g, a.tenantId, id, naPrimeira(id)));
        // Agora a conta pessoal não responde, e a compartilhada é vista ativa outra vez.
        agendaFora = 'profissional@exemplo.test';
        await conectar(a, 'token-renovado');
        await rodada();
        agendaFora = false;
        aoReceber = async () => undefined;
        await desconectar();
        await passar(5);
        await rodada();
        expect(ativos()).toEqual([]);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
        expect(await consulta(id)).toMatchObject({ destinos: [naPrimeira(id)] });
      });

      it('o evento da compartilhada é visto ativo, e a prova de outra conferência já em curso não a tira da lista (R4-798-21)', async () => {
        const id = await criarNasDuas();
        const { visto } = await um('select google_visto_ativo::text as visto from agenda_consultas where id=$1', [id]);
        alcancaCompartilhada = true;
        recusarEm(AGENDA_COMPARTILHADA);
        await conectar();
        await cancelar(id);
        await new ExecutorTenant(runtime).executar(a.tenantId, (g) => tirarDestinoGoogle(g, a.tenantId, id, naCompartilhada(id), visto));
        expect(await consulta(id)).toMatchObject({ destinos: [naCompartilhada(id)] });
      });

      it('a agenda recusada já está registrada como vista quando a seguinte é conferida (R4-798-21)', async () => {
        const id = await criarNasDuas();
        const { visto } = await um('select coalesce(google_visto_ativo, 0)::text as visto from agenda_consultas where id=$1', [id]);
        alcancaCompartilhada = true;
        let naPessoal = 0;
        aoReceber = async () => {
          if (chamadas.at(-1)!.url.includes(encodeURIComponent(AGENDA_COMPARTILHADA))) return resposta(...SEM_PERMISSAO);
          // Outra conferência, começada antes, não achou o evento na compartilhada e termina agora.
          naPessoal += 1;
          await new ExecutorTenant(runtime).executar(a.tenantId, (g) => tirarDestinoGoogle(g, a.tenantId, id, naCompartilhada(id), visto));
          return undefined;
        };
        await conectar();
        await cancelar(id);
        expect(naPessoal).toBe(1);
        expect(ativos()).toHaveLength(1);
        expect(await consulta(id)).toMatchObject({ destinos: [naCompartilhada(id)] });
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
      });

      describe('ausência provada na pessoal, e depois a conta dela falha com a compartilhada vista ativa (R4-798-21)', () => {
        const provarEFalhar = async (antes: (id: string) => Promise<void> = async () => undefined) => {
          const id = await criarNasDuas(false);
          alcancaCompartilhada = true;
          recusarEm(AGENDA_COMPARTILHADA);
          await conectar();
          await cancelar(id);
          const ausentes = async () => (await um(`select e.sem_evento_em as em, e.sem_evento_visto = c.google_visto_ativo as vale
            from agenda_envios_google e join agenda_consultas c on c.id = e.consulta_id where c.id=$1`, [id]));
          expect(await ausentes()).toEqual({ em: [naPrimeira(id)], vale: true });
          await antes(id);
          agendaFora = 'profissional@exemplo.test';
          await conectar(a, 'token-renovado');
          await rodada();
          expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', erro: 'falha_google_calendar' })]);
          agendaFora = false;
          return { id, ausentes };
        };

        it('a prova continua valendo: apagada a compartilhada, o pedido termina', async () => {
          const { id, ausentes } = await provarEFalhar();
          expect(await ausentes()).toEqual({ em: [naPrimeira(id)], vale: true });
          aoReceber = async () => undefined;
          await desconectar();
          await passar(5);
          await rodada();
          expect(ativos()).toEqual([]);
          expect(await pedidos()).toEqual([]);
        });

        it('se alguém viu a pessoal ativa nesse meio tempo, a prova não vale mais', async () => {
          const { ausentes } = await provarEFalhar(async (id) => {
            await new ExecutorTenant(runtime).executar(a.tenantId, (g) => observarEventoGoogle(g, a.tenantId, id, naPrimeira(id)));
          });
          expect(await ausentes()).toMatchObject({ vale: false });
        });

        it('a pessoal é vista ativa enquanto a compartilhada é registrada: o registro espera, e a prova não vale mais', async () => {
          let vendo: Promise<void> | undefined;
          const { ausentes } = await provarEFalhar(async (id) => {
            aoReceber = async () => {
              let pronto!: () => void;
              const observada = new Promise<void>((r) => { pronto = r; });
              vendo ??= new ExecutorTenant(runtime).executar(a.tenantId, async (g) => {
                await observarEventoGoogle(g, a.tenantId, id, naPrimeira(id));
                pronto();
                // A transação só termina quando o registro da conferência está parado na trava da consulta.
                for (let i = 0; i < 200; i += 1) {
                  const [{ parados }] = await owner.query(`select count(*)::int as parados from pg_stat_activity
                    where datname = current_database() and wait_event_type = 'Lock' and query like '%google_visto_ativo%'`);
                  if (parados) return;
                  await esperar(20);
                }
                throw new Error('o registro da conferência não esperou');
              });
              await observada;
              return resposta(...SEM_PERMISSAO);
            };
          });
          await vendo;
          expect(await ausentes()).toMatchObject({ vale: false });
        });
      });

      it('outra tentativa provou a pessoal ausente enquanto esta a vê ativa: a prova não fica (R4-798-21)', async () => {
        const id = await criarNasDuas();
        alcancaCompartilhada = true;
        aoReceber = async () => {
          if (!chamadas.at(-1)!.url.includes(encodeURIComponent(AGENDA_COMPARTILHADA))) {
            await owner.query(`update agenda_envios_google e set sem_evento_em = array[$2], sem_evento_visto = coalesce(c.google_visto_ativo, 0)
              from agenda_consultas c where c.id = e.consulta_id and c.id = $1`, [id, naPrimeira(id)]);
          }
          return resposta(...SEM_PERMISSAO);
        };
        await conectar();
        await cancelar(id);
        expect(await um('select sem_evento_em as em from agenda_envios_google where consulta_id=$1', [id])).toEqual({ em: [] });
        expect(await consulta(id)).toMatchObject({ destinos: [naPrimeira(id), naCompartilhada(id)] });
      });

      it('a cópia pessoal nunca chegou: a conta dela prova a ausência, e o pedido termina', async () => {
        const id = await criarNasDuas(false);
        await cancelar(id);
        await conectar();
        await rodada();
        expect(await pedidos()).toEqual([]);
        expect(ativos()).toEqual([]);
      });

      it('conta que não recebeu nenhum envio: nada é apagado nem conferido nela', async () => {
        const id = await criarNasDuas();
        await cancelar(id);
        // Outro evento com o mesmo id, numa conta que não está na lista.
        eventos.set(daOutra(idFixo(id)), { ...eventos.get(idFixo(id))! });
        chamadas = [];
        await conectar(a, 'token-outro');
        await rodada();
        expect(escritas().length).toBeLessThanOrEqual(1);
        expect(eventos.get(daOutra(idFixo(id)))!.corpo.status).toBe('confirmed');
        expect(eventos.get(idFixo(id))!.corpo.status).toBe('confirmed');
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
      });

      it('evento de outra consulta com o id desta: não é apagado, e a conta continua na lista', async () => {
        const id = await criarNasDuas();
        await cancelar(id);
        const alheio = eventos.get(idFixo(id))!;
        alheio.corpo.extendedProperties = { private: { octaclinConsultaId: randomUUID() } };
        await conectar();
        await rodada();
        expect(alheio.corpo.status).toBe('confirmed');
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', erro: 'falha_google_calendar' })]);
        expect(await consulta(id)).toMatchObject({ destinos: [naPrimeira(id)] });
      });

      it('o Google não identifica a agenda configurada: tenta de novo, em vez de pedir outra conta', async () => {
        const id = await criarNasDuas();
        await cancelar(id);
        await conectar();
        agendaFora = true;
        await rodada();
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', erro: 'falha_google_calendar' })]);
      });

      it('o Google falha só ao identificar a agenda do vínculo, que a conta alcança: tenta de novo e termina', async () => {
        const id = await criarNasDuas();
        await owner.query('update agenda_consultas set google_destinos = array[$2] where id=$1', [id, naCompartilhada(id)]);
        eventos.delete(`${AGENDA_COMPARTILHADA}:${idFixo(id)}`);
        alcancaCompartilhada = true;
        agendaFora = AGENDA_COMPARTILHADA;
        await conectar();
        await cancelar(id);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', erro: 'falha_google_calendar' })]);
        agendaFora = false;
        await passar(1);
        await rodada();
        expect(await pedidos()).toEqual([]);
      });

      it('agenda compartilhada fora do alcance, e o vínculo na conta pessoal: tenta de novo, porque não se sabe o que há nela', async () => {
        await conectar();
        const { id } = await criar();
        configurarCompartilhada();
        process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'token-outro';
        await desconectar();
        await cancelar(id);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', erro: 'falha_google_calendar' })]);
        expect(ativos()).toHaveLength(1);
      });
    });

    describe('duas criações sem resposta, em contas diferentes, e nenhuma chegou (R4-798-08)', () => {
      const naSegunda = (id: string) => marcaDestinoGoogle(id, 'outra@exemplo.test');
      const janelaPassou = (id: string) => owner.query(`update agenda_consultas set google_resumo = google_resumo || jsonb_build_object('envioIncertoEm', $2::text, 'envioIncertoDesde', $2::text) where id=$1`,
        [id, new Date(Date.now() - 3_600_000).toISOString()]);
      const criarNasDuas = async () => {
        const id = await criarSemRespostaETrocar(false);
        aoReceber = async () => { throw new Error('rede'); };
        await passar(1);
        await rodada();
        aoReceber = async () => undefined;
        expect(await consulta(id)).toMatchObject({ resumo: incerta, destinos: [naPrimeira(id), naSegunda(id)] });
        await janelaPassou(id);
        await cancelar(id);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
        return id;
      };

      it('conferidas uma de cada vez, o pedido termina', async () => {
        const id = await criarNasDuas();
        await conectar();
        await rodada();
        expect(await pedidos()).toEqual([]);
        expect(escritas()).toEqual(['POST', 'POST']);
        // A eliminação da ficha continua conferindo as duas, com a espera dela.
        expect(await consulta(id)).toMatchObject({ destinos: [naPrimeira(id), naSegunda(id)], resumo: { sincronizado: false, motivo: 'evento_google_ausente' } });
      });

      it('conferir a mesma conta outra vez não vale pela que falta', async () => {
        await criarNasDuas();
        await conectar(a, 'token-outro');
        await rodada();
        expect(await pedidos()).toEqual([expect.objectContaining({ estado: 'bloqueado', erro: 'conexao_trocada' })]);
      });

      it('tentar de novo pela tela não perde o que já foi conferido', async () => {
        const id = await criarNasDuas();
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        expect(await pedidos()).toEqual([expect.objectContaining({ estado: 'bloqueado', erro: 'conexao_trocada' })]);
        await conectar();
        await rodada();
        expect(await pedidos()).toEqual([]);
      });

      it.each([
        ['o evento é visto ativo', { sincronizado: false, motivo: 'falha_google_calendar', destinoComEvento: null }],
        ['uma criação mais antiga termina sem resposta', { sincronizado: false, motivo: 'falha_google_calendar', envioIncerto: true, envioIniciadoEm: new Date().toISOString() }]
      ] as Array<[string, ResultadoGoogleCalendar]>)('%s depois da primeira conferência: ela não vale mais', async (_nome, resultado) => {
        const id = await criarNasDuas();
        await new ExecutorTenant(runtime).executar(a.tenantId, (g) => observarEventoDoResultado(g, a.tenantId, id, resultado));
        // A observação sem agenda identificada deixaria a lista incompleta; aqui só importa a prova guardada.
        await owner.query(`update agenda_consultas set google_destinos = array_remove(google_destinos, 'desconhecida') where id=$1`, [id]);
        await conectar();
        await rodada();
        expect(await pedidos()).toEqual([expect.objectContaining({ estado: 'bloqueado', erro: 'conexao_trocada' })]);
        await conectar(a, 'token-outro');
        await rodada();
        expect(await pedidos()).toEqual([]);
      });
    });

    it('agenda do envio nunca identificada: "não achei" na conta de hoje não encerra, e o pedido termina bloqueado para conferência', async () => {
      agendaFora = true;
      const id = await criarSemRespostaETrocar();
      agendaFora = false;
      await cancelar(id);
      expect(await consulta(id)).toMatchObject({ resumo: incerta, destinos: ['desconhecida'] });
      for (const espera of [1, 5, 30, 120, 360, 1440]) {
        expect(await pedidos()).toEqual([expect.objectContaining({ estado: 'pendente', espera })]);
        await passar(espera);
        await rodada();
      }
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conta_desconhecida' })]);
    });

    it('agenda nunca identificada e evento vinculado: o evento é apagado, e o pedido espera conferência sem repetir', async () => {
      await conectar();
      agendaFora = true;
      const { id } = await criar();
      agendaFora = false;
      await cancelar(id);
      expect(ativos()).toEqual([]);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conta_desconhecida' })]);
      await rodada();
      expect(escritas()).toEqual(['POST', 'DELETE']);
    });

    it('agenda nunca identificada e o Google fora do ar na exclusão: tenta de novo, em vez de pedir conferência', async () => {
      await conectar();
      agendaFora = true;
      const { id } = await criar();
      agendaFora = false;
      aoReceber = fora;
      await cancelar(id);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', tentativas: 1, erro: 'falha_google_calendar' })]);
    });

    it('sem conseguir identificar a agenda: nada é apagado, e a tentativa seguinte confere, apaga e termina', async () => {
      await conectar();
      const { id } = await criar();
      agendaFora = true;
      await cancelar(id);
      expect(escritas()).toEqual(['POST']);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', tentativas: 1 })]);
      agendaFora = false;
      await passar(1);
      await rodada();
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado, destinos: [] });
    });

    it('a Central escreve enquanto a ausência é conferida: confere outra vez antes de terminar', async () => {
      await conectar();
      aoReceber = async () => { throw new Error('rede'); };
      const { id } = await criar();
      await owner.query(`update agenda_consultas set google_resumo = google_resumo || jsonb_build_object('envioIncertoEm', $2::text, 'envioIncertoDesde', $2::text) where id=$1`,
        [id, new Date(Date.now() - 3_600_000).toISOString()]);
      let acessos = 0;
      aoAutenticar = async () => {
        if ((acessos += 1) > 1) return;
        await owner.query('update agenda_consultas set google_escrita_seq = google_escrita_seq + 1, google_destinos_seq = google_escrita_seq + 1 where id=$1', [id]);
      };
      await cancelar(id);
      expect(acessos).toBe(2);
      expect(await pedidos()).toEqual([]);
    });

    it.each([['sem evento lá', false], ['com um evento de mesmo id lá', true]])('evento vinculado e outra conta conectada, %s: nenhum DELETE vai para ela (R4-798-20)', async (_nome, comEvento) => {
      await conectar();
      const { id } = await criar();
      const la = { versao: 1, corpo: { ...eventos.get(idFixo(id))!.corpo } };
      if (comEvento) eventos.set(daOutra(idFixo(id)), la);
      await conectar(a, 'token-outro');
      await cancelar(id);
      expect(escritas()).toEqual(['POST']);
      expect(la.corpo.status).toBe('confirmed');
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
      await conectar();
      await rodada();
      expect(eventos.get(idFixo(id))!.corpo.status).toBe('cancelled');
      expect(await pedidos()).toEqual([]);
    });

    describe('o cancelamento espera outra conta, e a exclusão é confirmada por fora (R4-798-24)', () => {
      /** A conta conectada agora tem um evento igual, com o mesmo id e o marcador da consulta: não é dos que o OctaClin enviou. */
      const copiaAlheia = (id: string) => {
        const la = { versao: 1, corpo: { ...eventos.get(idFixo(id))!.corpo, status: 'confirmed' } };
        eventos.set(daOutra(idFixo(id)), la);
        return la;
      };
      const naSincronizacao = async (id: string, destino = marcaDestinoGoogle(id, 'profissional@exemplo.test')) =>
        new ExecutorTenant(runtime).executar(a.tenantId, async (g) => tirarDestinoGoogle(g, a.tenantId, id, destino, await marcarInicioDaConferencia(g)));

      it.each([
        ['sem nenhuma conta conectada', false, async () => undefined],
        ['com a mesma conta em que esperava', true, async () => undefined],
        ['depois de conectar uma terceira conta', true, () => conectar(a, 'token-outro-renovado')]
      ] as Array<[string, boolean, () => Promise<unknown>]>)('%s: termina sem chamar o Google', async (_nome, comOutra, depois) => {
        await conectar();
        const { id } = await criar();
        const la = copiaAlheia(id);
        await semEnviar(() => cancelar(id));
        if (comOutra) await conectar(a, 'token-outro'); else await desconectar();
        await rodada();
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: comOutra ? 'conexao_trocada' : 'google_desconectado' })]);
        expect((await consulta(id)).resumo).toMatchObject({ sincronizado: false });
        await naSincronizacao(id);
        await depois();
        [chamadas, tokens] = [[], []];
        await rodada();
        expect([chamadas, tokens]).toEqual([[], []]);
        expect(la.corpo.status).toBe('confirmed');
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ evento: idFixo(id), resumo: sincronizado, respondida: true, destinos: [] });
      });

      it('falta só a agenda que a sincronização resolveu, e a outra já foi provada ausente: também termina', async () => {
        configurarCompartilhada();
        const { id } = await criar();
        const [pessoal, compartilhada] = ['profissional@exemplo.test', AGENDA_COMPARTILHADA].map((nome) => marcaDestinoGoogle(id, nome));
        await owner.query('update agenda_consultas set google_destinos = $2 where id = $1', [id, [pessoal, compartilhada]]);
        await conectar();
        await cancelar(id);
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
        expect(await consulta(id)).toMatchObject({ destinos: [pessoal, compartilhada] });
        await rodada();
        expect(await pedidos()).toHaveLength(1);
        await naSincronizacao(id, compartilhada);
        [chamadas, tokens] = [[], []];
        await rodada();
        expect([chamadas, tokens]).toEqual([[], []]);
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ resumo: { sincronizado: false, motivo: 'evento_google_ausente' }, respondida: true, destinos: [pessoal] });
      });

      it('o evento da agenda provada ausente é visto ativo de novo: o pedido não termina sem conferir', async () => {
        configurarCompartilhada();
        const { id } = await criar();
        const [pessoal, compartilhada] = ['profissional@exemplo.test', AGENDA_COMPARTILHADA].map((nome) => marcaDestinoGoogle(id, nome));
        await owner.query('update agenda_consultas set google_destinos = $2 where id = $1', [id, [pessoal, compartilhada]]);
        await conectar();
        await cancelar(id);
        await naSincronizacao(id, compartilhada);
        await new ExecutorTenant(runtime).executar(a.tenantId, (g) => observarEventoGoogle(g, a.tenantId, id, pessoal));
        await rodada();
        expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado' })]);
      });

      it('a criação ficou sem resposta, e a sincronização viu o evento excluído: a dúvida termina com o cancelamento', async () => {
        await conectar();
        aoResponder = async () => { throw new Error('rede'); };
        const { id } = await criar();
        aoResponder = async () => undefined;
        const la = copiaAlheia(id);
        await conectar(a, 'token-outro');
        await cancelar(id);
        expect(await consulta(id)).toMatchObject({ evento: null, resumo: expect.objectContaining({ envioIncertoDesde: expect.any(String) }) });
        await naSincronizacao(id);
        await passar(60 * 24);
        [chamadas, tokens] = [[], []];
        await rodada();
        expect([chamadas, tokens]).toEqual([[], []]);
        expect(la.corpo.status).toBe('confirmed');
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ evento: null, resumo: { sincronizado: false, motivo: 'evento_google_ausente' } });
      });
    });

    it('sem saber em que agendas o evento está: só apaga o que tem o marcador da consulta (R4-798-20)', async () => {
      await conectar();
      const { id } = await criar();
      await owner.query('update agenda_consultas set google_destinos = null where id=$1', [id]);
      const alheio = { versao: 1, corpo: { ...eventos.get(idFixo(id))!.corpo, extendedProperties: { private: { octaclinConsultaId: randomUUID() } } } };
      eventos.set(daOutra(idFixo(id)), alheio);
      await conectar(a, 'token-outro');
      await cancelar(id);
      expect(escritas()).toEqual(['POST']);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', erro: 'falha_google_calendar' })]);
    });

    it('o evento muda entre a conferência e a exclusão: aquela versão não é apagada, e a tentativa seguinte confere de novo (R4-798-20)', async () => {
      await conectar();
      const { id } = await criar();
      let mudou = false;
      aoReceber = async () => { if (!mudou) { mudou = true; eventos.get(idFixo(id))!.versao += 1; } };
      await cancelar(id);
      expect(ativos()).toHaveLength(1);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', tentativas: 1 })]);
      await passar(1);
      await rodada();
      expect(ativos()).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });

    it('remarcada com uma conta que lê a agenda do evento, mas não a altera: pede a conta certa (R4-798-21)', async () => {
      configurarCompartilhada();
      const { id } = await criar();
      alcancaCompartilhada = true;
      recusarEm(AGENDA_COMPARTILHADA);
      await conectar();
      const novo = await remarcar(id);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'bloqueado', erro: 'conexao_trocada' })]);
      aoReceber = async () => undefined;
      await desconectar();
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
    });

    it('visto ativo enquanto a ausência era conferida: a ausência não vale', async () => {
      await conectar();
      aoReceber = async () => { throw new Error('rede'); };
      const { id } = await criar();
      await owner.query(`update agenda_consultas set google_resumo = google_resumo || jsonb_build_object('envioIncertoEm', $2::text, 'envioIncertoDesde', $2::text) where id=$1`,
        [id, new Date(Date.now() - 3_600_000).toISOString()]);
      aoAutenticar = async () => { await owner.query(`update agenda_consultas set google_visto_ativo = nextval('google_observacoes_seq') where id=$1`, [id]); };
      await cancelar(id);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente', tentativas: 1 })]);
      aoAutenticar = async () => undefined;
      await passar(1);
      await rodada();
      expect(await pedidos()).toEqual([]);
    });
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

  describe('reserva vencida com o envio parado (R4-798-03)', () => {
    /** O primeiro envio para no acesso à conta, a reserva vence e outro envio conclui o pedido. */
    const pararEAssumir = async () => {
      let liberar!: () => void, chegou!: () => void;
      const parado = new Promise<void>((r) => { liberar = r; }), noAcesso = new Promise<void>((r) => { chegou = r; });
      aoAutenticar = async () => { aoAutenticar = async () => undefined; chegou(); await parado; };
      const antigo = envios.enviarUm(a.tenantId);
      await noAcesso;
      await passar(15);
      await rodada();
      return async () => { liberar(); return antigo; };
    };

    it.each(['PATCH', 'DELETE'] as const)('%s: quem perdeu a reserva não chama o Google', async (metodo) => {
      await conectar();
      const { id } = await criar();
      await semEnviar(() => (metodo === 'PATCH' ? remarcar(id) : cancelar(id)) as Promise<unknown>);
      const retomar = await pararEAssumir();
      expect(escritas()).toEqual(['POST', metodo]);
      // Alguém mexe no evento depois: sem a conferência da reserva, o envio antigo escreveria por cima.
      const gravado = eventos.get(idFixo(id))!;
      gravado.versao += 1;
      gravado.corpo.status = 'confirmed';
      gravado.corpo.summary = 'trocado no Google';
      await expect(retomar()).resolves.toBe('sem_reserva');
      expect(escritas()).toEqual(['POST', metodo]);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado, respondida: true });
      expect(await pedidos()).toEqual([]);
    });

    it('quem perdeu a reserva não a renova para quem a tem agora, nem envia no lugar dele', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      const parar = async () => {
        let liberar!: () => void, chegou!: () => void;
        const parado = new Promise<void>((r) => { liberar = r; }), noAcesso = new Promise<void>((r) => { chegou = r; });
        aoAutenticar = async () => { chegou(); await parado; };
        const envio = envios.enviarUm(a.tenantId);
        await noAcesso;
        return { envio, liberar };
      };
      const antigo = await parar();
      await passar(15);
      const novo = await parar();
      await passar(5);
      antigo.liberar();
      await expect(antigo.envio).resolves.toBe('sem_reserva');
      expect(escritas()).toEqual([]);
      expect(await pedidos()).toEqual([expect.objectContaining({ id, reservado: true, espera: 10 })]);
      novo.liberar();
      await expect(novo.envio).resolves.toBe('enviado');
      expect(escritas()).toEqual(['POST']);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado, respondida: true });
    });

    it('versão recusada e repetida na mesma chamada: é uma escrita só, com um número e a resposta dela', async () => {
      await conectar();
      const { id } = await criar();
      aoReceber = async () => { aoReceber = async () => undefined; return resposta(412); };
      await remarcar(id);
      expect(escritas()).toEqual(['POST', 'PATCH', 'PATCH']);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado, respondida: true });
    });

    it('abandonada depois de uma recusa, com uma escrita da Central em curso: a da Central continua sem resposta', async () => {
      await conectar();
      const { id } = await criar();
      aoReceber = async () => {
        aoReceber = async () => undefined;
        await owner.query('update agenda_consultas set google_escrita_seq = google_escrita_seq + 1, google_destinos_seq = google_escrita_seq + 1 where id=$1', [id]);
        await semEnviar(() => remarcar(id));
        return resposta(412);
      };
      await remarcar(id);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado, respondida: false });
    });

    it('POST: quem perdeu a reserva não chama o Google', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      const retomar = await pararEAssumir();
      await expect(retomar()).resolves.toBe('sem_reserva');
      expect(escritas()).toEqual(['POST']);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado, respondida: true });
    });

    it('a reserva recomeça na última conferência: a chamada que sai tem o prazo inteiro', async () => {
      await conectar();
      await semEnviar(() => criar());
      aoAutenticar = async () => { await passar(14); };
      let espera: number | undefined;
      aoReceber = async () => { espera = (await pedidos())[0].espera; };
      await rodada();
      expect(espera).toBe(15);
    });

    it('atualização aceita pelo Google com a resposta perdida: a tentativa seguinte vê o evento em dia e não avisa de novo', async () => {
      await conectar();
      const { id } = await criar();
      aoResponder = async () => { throw new Error('rede'); };
      const novo = await remarcar(id);
      aoResponder = async () => undefined;
      await passar(1);
      await rodada();
      expect(escritas()).toEqual(['POST', 'PATCH']);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado });
    });
  });

  describe('o mesmo conteúdo pedido de novo durante o envio (R4-798-05)', () => {
    it('a criação em trânsito atende o pedido novo: nenhum PATCH', async () => {
      await conectar();
      let feito = false;
      aoResponder = async () => {
        if (feito) return;
        feito = true;
        await agenda.reprocessarIntegracoes(a.tenantId, (await um('select id from agenda_consultas')).id, a.admin);
      };
      const { id, inicio } = await criar();
      expect(escritas()).toEqual(['POST']);
      // Nem a leitura: o resultado já respondeu.
      expect(chamadas.filter(({ metodo, url }) => metodo === 'GET' && url.includes('/events/'))).toEqual([]);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
      expect(await pedidos()).toEqual([]);
    });

    it('com outra conta conectada no meio, o pedido novo continua na fila', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      aoResponder = async () => {
        aoResponder = async () => undefined;
        await conectar(a, 'token-outro');
        await semEnviar(() => agenda.reprocessarIntegracoes(a.tenantId, id, a.admin));
      };
      await expect(envios.enviarUm(a.tenantId)).resolves.toBe('repetir');
      expect(await pedidos()).toEqual([expect.objectContaining({ id, pedido: 2, estado: 'pendente' })]);
    });

    it('atualização aceita na conta do evento, com outra conectada no meio: atende o pedido novo (R4-798-12)', async () => {
      await conectar();
      const { id } = await criar();
      const novo = await semEnviar(() => remarcar(id));
      aoResponder = async () => {
        aoResponder = async () => undefined;
        await conectar(a, 'token-outro');
        await semEnviar(() => agenda.reprocessarIntegracoes(a.tenantId, id, a.admin));
      };
      await rodada();
      expect(escritas()).toEqual(['POST', 'PATCH']);
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      expect(await pedidos()).toEqual([]);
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

    /** O relógio é o de verdade: trocar o horário mudaria também o conteúdo do evento, e seria outra a razão de não enviar. */
    const comecaEmUmSegundo = (id: string) => owner.query(`update agenda_consultas set inicio_em=now() + interval '1 second' where id=$1`, [id]);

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

    it.each([['a criação', false], ['a atualização', true]])('o horário chega durante o acesso à conta: %s não sai (R4-798-02)', async (_nome, comEvento) => {
      await conectar();
      const { id } = await (comEvento ? criar() : semEnviar(() => criar()));
      if (comEvento) await semEnviar(() => remarcar(id));
      await comecaEmUmSegundo(id);
      chamadas = [];
      aoAutenticar = () => esperar(1_200);
      await rodada();
      expect(tokens.length).toBeGreaterThan(0);
      expect(escritas()).toEqual([]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ respondida: true });
    });

    it.each([['a criação', false], ['a atualização', true]])('o horário chega enquanto a última conferência espera a trava do pedido: %s não sai (R4-798-09)', async (_nome, comEvento) => {
      await conectar();
      const { id } = await (comEvento ? criar() : semEnviar(() => criar()));
      if (comEvento) await semEnviar(() => remarcar(id));
      const numero = () => um('select google_escrita_seq as seq from agenda_consultas where id=$1', [id]);
      const antes = await numero();
      await comecaEmUmSegundo(id);
      chamadas = [];
      let solto!: Promise<unknown>;
      aoAutenticar = async () => {
        const q = owner.createQueryRunner();
        await q.connect();
        await q.startTransaction();
        await q.query('select 1 from agenda_envios_google where consulta_id=$1 for update', [id]);
        solto = esperar(1_300).then(() => q.commitTransaction()).finally(() => q.release());
      };
      await rodada();
      await solto;
      expect(escritas()).toEqual([]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ respondida: true });
      // A desistência é na própria trava: a tentativa não gasta número de escrita. O da criação é o do aviso de que ela não saiu (R4-798-22).
      expect(await numero()).toEqual(comEvento ? antes : { seq: String(Number(antes.seq) + 1) });
      // Nenhuma agenda entra na lista por uma criação que não saiu.
      if (!comEvento) expect(await consulta(id)).toMatchObject({ destinos: [] });
    });

    it('o horário chega enquanto a última conferência termina de gravar: a criação não sai, e o número fica respondido (R4-798-09)', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      class ExecutorLento extends ExecutorTenant {
        override async executar<T>(tenantId: string, operacao: (g: EntityManager) => Promise<T>): Promise<T> {
          const feito = await super.executar(tenantId, operacao);
          if (feito === 'vigente') await esperar(1_200);
          return feito;
        }
      }
      await comecaEmUmSegundo(id);
      chamadas = [];
      await montar(new ExecutorLento(runtime)).rotina.processarTenant(a.tenantId);
      expect(tokens).toHaveLength(1);
      expect(escritas()).toEqual([]);
      expect(await pedidos()).toEqual([]);
      // R4-798-14: nada saiu, então a agenda preparada também não fica na lista, e eliminar a ficha não gera remoção.
      expect(await consulta(id)).toMatchObject({
        evento: null, respondida: true, destinos: [], resumo: { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_PENDENTE }
      });
      await eliminar(await pacienteDe(id));
      expect(await um('select count(*)::int as n from agenda_remocoes_google')).toEqual({ n: 0 });
    });

    it.each([
      ['outra escrita prepara a mesma agenda', (id: string, g: EntityManager) => g.query(SQL_GRAVAR_DESTINO_GOOGLE, [id, a.tenantId, marcaDestinoGoogle(id, 'profissional@exemplo.test')])],
      ['o evento é visto ativo nela', (id: string, g: EntityManager) => observarEventoGoogle(g, a.tenantId, id, marcaDestinoGoogle(id, 'profissional@exemplo.test'))]
    ])('o horário chega depois do commit e, no meio, %s: a agenda continua na lista (R4-798-14)', async (_nome, noMeio) => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      class ExecutorLento extends ExecutorTenant {
        override async executar<T>(tenantId: string, operacao: (g: EntityManager) => Promise<T>): Promise<T> {
          const feito = await super.executar(tenantId, operacao);
          if (feito === 'vigente') {
            await super.executar(tenantId, (g) => noMeio(id, g));
            await esperar(1_200);
          }
          return feito;
        }
      }
      await comecaEmUmSegundo(id);
      await montar(new ExecutorLento(runtime)).rotina.processarTenant(a.tenantId);
      expect(escritas()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ destinos: [marcaDestinoGoogle(id, 'profissional@exemplo.test')] });
    });

    it('o horário chega depois do commit, e a agenda já estava na lista: ela continua (R4-798-14)', async () => {
      await conectar();
      aoReceber = async () => { throw new Error('rede'); };
      const { id } = await criar();
      aoReceber = async () => undefined;
      await passar(1);
      class ExecutorLento extends ExecutorTenant {
        override async executar<T>(tenantId: string, operacao: (g: EntityManager) => Promise<T>): Promise<T> {
          const feito = await super.executar(tenantId, operacao);
          if (feito === 'vigente') await esperar(1_200);
          return feito;
        }
      }
      await comecaEmUmSegundo(id);
      await montar(new ExecutorLento(runtime)).rotina.processarTenant(a.tenantId);
      expect(escritas()).toEqual(['POST']);
      expect(await consulta(id)).toMatchObject({ destinos: [marcaDestinoGoogle(id, 'profissional@exemplo.test')] });
    });

    it('o horário chega entre uma tentativa e outra da atualização recusada por versão: ela não se repete (R4-798-02)', async () => {
      await conectar();
      const { id } = await criar();
      await semEnviar(() => remarcar(id));
      await comecaEmUmSegundo(id);
      chamadas = [];
      aoReceber = async () => { await esperar(1_200); return resposta(412); };
      await rodada();
      expect(escritas()).toEqual(['PATCH']);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ respondida: true });
    });

    it('cancelamento ainda sai, mesmo que o horário chegue durante o envio', async () => {
      await conectar();
      const { id } = await criar();
      await semEnviar(() => cancelar(id));
      await comecaEmUmSegundo(id);
      aoAutenticar = () => esperar(1_200);
      await rodada();
      expect(ativos()).toEqual([]);
    });

    it('cancelamento ainda sai', async () => {
      await conectar();
      const { id } = await criar();
      await comecou(id);
      await cancelar(id);
      expect(ativos()).toEqual([]);
      expect(await pedidos()).toEqual([]);
    });

    describe('o que não foi confirmado até o início fica registrado (R4-798-22)', () => {
      const desatualizado = expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO });

      it('a atualização barrada pela conta desconectada, com o horário chegando no meio: a consulta deixa de constar como sincronizada', async () => {
        await conectar();
        const { id, inicio } = await criar();
        await semEnviar(() => remarcar(id));
        await comecaEmUmSegundo(id);
        aoAutenticar = async () => { await desconectar(); await esperar(1_200); };
        await rodada();
        expect(escritas()).toEqual(['POST']);
        expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ evento: idFixo(id), resumo: desatualizado, respondida: true, destinos: [marcaDestinoGoogle(id, 'profissional@exemplo.test')] });
        // O cancelamento continua alcançando o evento.
        aoAutenticar = async () => undefined;
        await conectar();
        await cancelar(id);
        expect(ativos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ resumo: sincronizado });
      });

      it('a atualização que nunca foi tentada', async () => {
        await conectar();
        const { id } = await criar();
        await semEnviar(() => remarcar(id));
        await comecou(id);
        await rodada();
        expect(await consulta(id)).toMatchObject({ resumo: desatualizado, respondida: true });
      });

      it('a criação que nunca foi tentada', async () => {
        await conectar();
        const { id } = await semEnviar(() => criar());
        await comecou(id);
        await rodada();
        expect(await consulta(id)).toMatchObject({ evento: null, resumo: { sincronizado: false, erro: ERRO_EVENTO_GOOGLE_PENDENTE }, respondida: true, destinos: [] });
      });

      it('confirmada por fora depois do pedido: continua sincronizada', async () => {
        await conectar();
        const { id } = await criar();
        await semEnviar(() => remarcar(id));
        await sincronizarPorFora(id);
        await comecou(id);
        await rodada();
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ resumo: sincronizado });
      });

      it.each([['com a conta conectada', false], ['com a conta desconectada', true]])('remarcada outra vez depois da confirmação por fora, %s: volta a faltar', async (_nome, semConta) => {
        await conectar();
        const { id } = await criar();
        await semEnviar(() => remarcar(id));
        await sincronizarPorFora(id);
        if (semConta) await desconectar();
        await semEnviar(() => remarcar(id));
        await comecou(id);
        await rodada();
        expect(await consulta(id)).toMatchObject({ resumo: desatualizado });
      });

      it('a falha que a consulta já mostrava continua sendo a dela', async () => {
        await conectar();
        tokenRecusado = true;
        const { id } = await criar();
        const { resumo } = await consulta(id);
        expect(resumo).toMatchObject({ sincronizado: false });
        await comecou(id);
        await rodada();
        expect(await pedidos()).toEqual([]);
        expect((await consulta(id)).resumo).toEqual(resumo);
      });

      it('pedir de novo depois do início não muda o que já estava confirmado', async () => {
        await conectar();
        const { id } = await criar();
        await comecaEmUmSegundo(id);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        await esperar(1_200);
        chamadas = [];
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        expect(chamadas).toEqual([]);
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ resumo: sincronizado });
      });

      it.each([['com a conta conectada', false], ['com a conta desconectada', true]])('pedir de novo depois do início, %s, não apaga o que faltava antes dele', async (_nome, semConta) => {
        await conectar();
        const { id } = await criar();
        await semEnviar(() => remarcar(id));
        await comecou(id);
        if (semConta) await desconectar();
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ resumo: desatualizado });
      });

      it('a criação não saiu, e pedir de novo depois do início não apaga que ela era esperada', async () => {
        await conectar();
        const { id } = await semEnviar(() => criar());
        await comecou(id);
        await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
        expect(chamadas).toEqual([]);
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ evento: null, resumo: { sincronizado: false, erro: ERRO_EVENTO_GOOGLE_PENDENTE } });
      });

      it('marcada no passado e, ainda na fila, passada para o futuro: o envio passa a ser esperado', async () => {
        await conectar();
        const inicio = Date.now() - 86_400_000 * 2;
        const quando = { inicioEm: new Date(inicio).toISOString(), fimEm: new Date(inicio + 3_600_000).toISOString() };
        const { id } = await semEnviar(async () => agenda.criarConsulta(a.tenantId, { pacienteId: await ficha(), ...quando } as never, a.admin));
        await owner.query(`update agenda_consultas set inicio_em=now() + interval '1 second', fim_em=now() + interval '1 hour' where id=$1`, [id]);
        await semEnviar(() => agenda.reprocessarIntegracoes(a.tenantId, id, a.admin));
        await esperar(1_200);
        await rodada();
        expect(chamadas).toEqual([]);
        expect(await pedidos()).toEqual([]);
        expect(await consulta(id)).toMatchObject({ evento: null, resumo: { sincronizado: false, erro: ERRO_EVENTO_GOOGLE_PENDENTE } });
      });

      it('marcada depois de já ter acontecido: nenhum envio era esperado, e nada é registrado', async () => {
        await conectar();
        const inicio = Date.now() - 86_400_000 * 2;
        const quando = { inicioEm: new Date(inicio).toISOString(), fimEm: new Date(inicio + 3_600_000).toISOString() };
        const { id } = await agenda.criarConsulta(a.tenantId, { pacienteId: await ficha(), ...quando } as never, a.admin);
        expect(chamadas).toEqual([]);
        expect(await pedidos()).toEqual([]);
        expect((await consulta(id)).resumo).toBeNull();
      });

      describe('o que conta é o conteúdo que o Google confirmou (R4-798-26)', () => {
        const ontem = () => {
          const inicio = Date.now() - 86_400_000 - (dia += 1) * 7_200_000;
          return { inicioEm: new Date(inicio).toISOString(), fimEm: new Date(inicio + 3_600_000).toISOString() };
        };
        const remarcarParaOntem = (id: string) => agenda.remarcarConsulta(a.tenantId, id, ontem() as never, a.admin);
        /** Confirmado por uma versão que não guardava o conteúdo. */
        const semConteudoGuardado = (id: string) => owner.query(`update agenda_consultas set google_resumo = google_resumo - 'conteudo' where id=$1`, [id]);

        it.each([['', false], [', confirmada por uma versão anterior', true]])('remarcada para um horário que já passou%s: o evento ficou com o horário antigo, e a consulta diz isso', async (_nome, anterior) => {
          await conectar();
          const { id, inicio } = await criar();
          if (anterior) await semConteudoGuardado(id);
          await remarcarParaOntem(id);
          expect(escritas()).toEqual(['POST']);
          expect(ativos()).toEqual([{ id: idFixo(id), inicio }]);
          expect(await pedidos()).toEqual([]);
          expect(await consulta(id)).toMatchObject({ evento: idFixo(id), resumo: desatualizado, respondida: true });
        });

        it.each([['', false], [', confirmada por uma versão anterior', true]])('reenviada antes do início, sem mudança%s, e a fila só roda depois: continua sincronizada', async (_nome, anterior) => {
          await conectar();
          const { id } = await criar();
          await comecaEmUmSegundo(id);
          await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
          const { resumo } = await consulta(id);
          expect(resumo).toEqual(sincronizado);
          if (anterior) await semConteudoGuardado(id);
          await semEnviar(() => agenda.reprocessarIntegracoes(a.tenantId, id, a.admin));
          await esperar(1_200);
          chamadas = [];
          await rodada();
          expect(chamadas).toEqual([]);
          expect(await pedidos()).toEqual([]);
          expect(await consulta(id)).toMatchObject({ resumo: sincronizado, respondida: true });
        });

        it('remarcada e devolvida ao horário confirmado: o evento nunca deixou de estar certo', async () => {
          await conectar();
          const quando = { inicioEm: new Date(Date.now() + 2_500).toISOString(), fimEm: new Date(Date.now() + 3_602_500).toISOString() };
          const { id } = await agenda.criarConsulta(a.tenantId, { pacienteId: await ficha(), ...quando } as never, a.admin);
          await semEnviar(() => remarcar(id));
          await semEnviar(() => agenda.remarcarConsulta(a.tenantId, id, quando as never, a.admin));
          await esperar(2_600);
          await rodada();
          expect(escritas()).toEqual(['POST']);
          expect(await pedidos()).toEqual([]);
          expect(await consulta(id)).toMatchObject({ resumo: sincronizado });
        });

        it('o conteúdo muda enquanto a Central confirma o anterior: o que fica guardado é o que ela enviou', async () => {
          await conectar();
          const { id } = await criar();
          const { central } = montar();
          aoReceber = async () => { await owner.query(`update agenda_consultas set payload = payload || '{"emailContato":"outro@exemplo.test"}' where id=$1`, [id]); };
          eventos.get(idFixo(id))!.corpo.summary = 'Alterado no Google';
          await central.reprocessarFalhaComunicacao(a.tenantId, `google_calendar:${id}`);
          expect(escritas()).toEqual(['POST', 'PATCH']);
          expect(await consulta(id)).toMatchObject({ resumo: sincronizado });
          await semEnviar(() => agenda.reprocessarIntegracoes(a.tenantId, id, a.admin));
          await comecou(id);
          await rodada();
          expect(await consulta(id)).toMatchObject({ resumo: desatualizado });
        });

        it('o conteúdo guardado não sai pela API, nem vai para a cópia que a versão anterior lê', async () => {
          await conectar();
          const { id } = await criar();
          const { conteudo } = (await consulta(id)).resumo;
          expect(conteudo).toMatch(/^[0-9a-f]{64}$/);
          expect(JSON.stringify(await um('select notificacoes, payload from agenda_consultas where id=$1', [id]))).not.toContain(conteudo);
          const lista = await agenda.listarConsultas(a.tenantId, a.admin);
          expect(JSON.stringify(lista)).toContain(id);
          expect(JSON.stringify(lista)).not.toContain(conteudo);
        });
      });

      describe('a primeira criação sai pela Central, e a consulta começa antes da resposta (R4-798-27)', () => {
        const estadoAgora = async (id: string) =>
          resumoGoogleDaConsulta(await new ExecutorTenant(runtime).executar(a.tenantId, (g) => g.getRepository(AgendaConsultaOrm).findOneByOrFail({ id })));
        /** A fila dispensa o pedido com a criação da Central ainda sem resposta. */
        const criarPelaCentral = async (responder: () => Promise<void> = async () => undefined) => {
          await conectar();
          const { id } = await semEnviar(() => criar());
          await comecaEmUmSegundo(id);
          let durante: unknown;
          aoResponder = async () => {
            aoResponder = async () => undefined;
            await esperar(1_200);
            await rodada();
            expect(await pedidos()).toEqual([]);
            durante = await estadoAgora(id);
            await responder();
          };
          await montar().central.reprocessarFalhaComunicacao(a.tenantId, `google_calendar:${id}`);
          expect(escritas()).toEqual(['POST']);
          expect(durante).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_PENDENTE });
          return id;
        };

        it('enquanto isso a consulta mostra que o envio não saiu, e a confirmação que chega depois vale', async () => {
          const id = await criarPelaCentral();
          expect(ativos()).toHaveLength(1);
          expect(await consulta(id)).toMatchObject({ evento: idFixo(id), resumo: sincronizado, respondida: true });
          expect(await estadoAgora(id)).toMatchObject({ sincronizado: true });
        });

        it('se a resposta se perde, fica a dúvida sobre ela', async () => {
          const id = await criarPelaCentral(async () => { throw new Error('rede'); });
          expect(await consulta(id)).toMatchObject({ evento: null, resumo: expect.objectContaining({ envioIncertoDesde: expect.any(String) }), respondida: true });
        });
      });

      it('a consulta mostrava que nada havia no Google: passa a mostrar que o envio não saiu', async () => {
        await conectar();
        const { id } = await semEnviar(() => criar());
        await owner.query('update agenda_consultas set google_escrita_seq=1, google_resumo_seq=1, google_resumo=$2 where id=$1',
          [id, JSON.stringify({ sincronizado: false, motivo: 'evento_google_ausente' })]);
        await comecou(id);
        await rodada();
        expect((await consulta(id)).resumo).toMatchObject({ sincronizado: false, erro: ERRO_EVENTO_GOOGLE_PENDENTE });
      });

      it('evento excluído no Google: continua sendo esse o motivo', async () => {
        await conectar();
        const { id } = await semEnviar(() => criar());
        const excluido = { sincronizado: false, motivo: 'evento_google_cancelado' };
        await owner.query('update agenda_consultas set google_escrita_seq=1, google_resumo_seq=1, google_resumo=$2 where id=$1', [id, JSON.stringify(excluido)]);
        await comecou(id);
        await rodada();
        expect((await consulta(id)).resumo).toEqual(excluido);
      });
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
      // R4-798-04: nada saiu, então não há envio sem resposta, nem agora nem depois que a ficha volta e o evento é criado.
      expect(await consulta(id)).toMatchObject({ respondida: true, destinos: [] });
      jest.restoreAllMocks();
      await estadoDaFicha(id, 'ACTIVE');
      await passar(1);
      await rodada();
      expect(ativos()).toHaveLength(1);
      expect(await consulta(id)).toMatchObject({ respondida: true });
    });

    it('a conta falha enquanto a ficha entra em eliminação: também não fica envio sem resposta (R4-798-04)', async () => {
      await conectar();
      const { id } = await semEnviar(() => criar());
      aoAutenticar = async () => { await estadoDaFicha(id, 'DELETION_PENDING'); throw new Error('rede'); };
      await rodada();
      expect(await consulta(id)).toMatchObject({ respondida: true, destinos: [] });
    });

    it('a atualização recusada por versão é abandonada com a ficha em eliminação: a recusa é resposta (R4-798-04)', async () => {
      await conectar();
      const { id } = await criar();
      aoReceber = async () => { await estadoDaFicha(id, 'DELETION_PENDING'); return resposta(412); };
      const novo = await remarcar(id);
      expect(escritas()).toEqual(['POST', 'PATCH']);
      // R4-798-07: a recusa responde a escrita, mas o sucesso do horário anterior não passa a valer para ela.
      expect(await consulta(id)).toMatchObject({ respondida: true, resumo: expect.objectContaining({ sincronizado: false, erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO }) });
      expect(await pedidos()).toEqual([expect.objectContaining({ id, estado: 'pendente' })]);
      aoReceber = async () => undefined;
      await estadoDaFicha(id, 'ACTIVE');
      await passar(1);
      await rodada();
      expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
      expect(await pedidos()).toEqual([]);
      expect(await consulta(id)).toMatchObject({ respondida: true, resumo: sincronizado });
    });

    it('recusada por versão e abandonada: uma falha que já estava na consulta continua sendo a dela, também no formato antigo', async () => {
      await conectar();
      const { id } = await criar();
      const falha = { sincronizado: false, motivo: 'falha_google_calendar', erro: 'Falha anterior' };
      await owner.query(`update agenda_consultas set google_escrita_seq=0, google_resumo_seq=0, google_destinos_seq=0, google_resumo=null,
        notificacoes=jsonb_build_object('googleCalendar', $2::jsonb) where id=$1`, [id, JSON.stringify(falha)]);
      aoReceber = async () => { await estadoDaFicha(id, 'DELETION_PENDING'); return resposta(412); };
      await remarcar(id);
      expect(await consulta(id)).toMatchObject({ respondida: true, resumo: falha });
    });

    it('abandonada com outra escrita em curso: o resumo e a resposta ficam para a outra', async () => {
      await conectar();
      const { id } = await criar();
      aoReceber = async () => {
        await owner.query('update agenda_consultas set google_escrita_seq = google_escrita_seq + 1, google_destinos_seq = google_escrita_seq + 1 where id=$1', [id]);
        await estadoDaFicha(id, 'DELETION_PENDING');
        return resposta(412);
      };
      await remarcar(id);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado, respondida: false });
    });

    it('abandonada depois de outro caminho já ter respondido: o resumo gravado continua', async () => {
      await conectar();
      const { id } = await criar();
      aoReceber = async () => {
        await owner.query('update agenda_consultas set google_resumo_seq = google_escrita_seq where id=$1', [id]);
        await estadoDaFicha(id, 'DELETION_PENDING');
        return resposta(412);
      };
      await remarcar(id);
      expect(await consulta(id)).toMatchObject({ resumo: sincronizado, respondida: true });
    });

    it('ficha eliminada por uma versão que conserva o pedido: limpar a agenda e registrar o envio não travam um ao outro (R4-798-15)', async () => {
      await conectar();
      const { id } = await criar();
      aoResponder = async () => { await estadoDaFicha(id, 'DELETED'); };
      let solto!: Promise<unknown>;
      const registrar = EnviosGoogle.prototype['registrar' as never] as (...x: unknown[]) => Promise<unknown>;
      const espiao = jest.spyOn(EnviosGoogle.prototype as never, 'registrar').mockImplementation((async function (this: unknown, ...x: unknown[]) {
        const q = owner.createQueryRunner();
        await q.connect();
        await q.startTransaction();
        await q.query('select 1 from agenda_consultas where id=$1 for no key update', [id]);
        solto = esperar(500).then(() => q.query('delete from agenda_envios_google where consulta_id=$1', [id]))
          .then(() => q.commitTransaction(), async (erro: unknown) => { await q.rollbackTransaction(); throw erro; }).finally(() => q.release());
        solto.catch(() => undefined);
        return registrar.apply(this, x);
      }) as never);
      await semEnviar(() => remarcar(id));
      await expect(envios.enviarUm(a.tenantId)).resolves.toBe('sem_reserva');
      espiao.mockRestore();
      await expect(solto).resolves.toBeUndefined();
      // O que o Google mostrou continua registrado para a fila de remoção.
      expect(await um('select google_visto_ativo is not null as visto from agenda_consultas where id=$1', [id])).toEqual({ visto: true });
    });

    it('cancelar enquanto um envio abandonado é registrado: nenhum espera o outro para sempre', async () => {
      await conectar();
      const { id } = await criar();
      aoReceber = async () => { await estadoDaFicha(id, 'DELETION_PENDING'); return resposta(412); };
      // O cancelamento já travou a consulta e ainda vai renovar o pedido.
      let solto!: Promise<unknown>;
      const registrar = EnviosGoogle.prototype['registrar' as never] as (...x: unknown[]) => Promise<unknown>;
      const espiao = jest.spyOn(EnviosGoogle.prototype as never, 'registrar').mockImplementation((async function (this: unknown, ...x: unknown[]) {
        const q = owner.createQueryRunner();
        await q.connect();
        await q.startTransaction();
        await q.query('select 1 from agenda_consultas where id=$1 for update', [id]);
        solto = esperar(500).then(() => q.query('update agenda_envios_google set pedido=pedido+1 where consulta_id=$1', [id]))
          .then(() => q.commitTransaction(), async (erro: unknown) => { await q.rollbackTransaction(); throw erro; }).finally(() => q.release());
        solto.catch(() => undefined);
        return registrar.apply(this, x);
      }) as never);
      await semEnviar(() => remarcar(id));
      await expect(envios.enviarUm(a.tenantId)).resolves.toBe('repetir');
      espiao.mockRestore();
      await expect(solto).resolves.toBeUndefined();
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

  /** A Central, ou uma versão anterior, escreve no Google o estado de agora sem conhecer a fila. */
  const sincronizarPorFora = async (id: string) => {
    const { inicio, fim } = await um('select inicio_em as inicio, fim_em as fim from agenda_consultas where id=$1', [id]);
    const evento = eventos.get(idFixo(id))!;
    evento.versao += 1;
    evento.corpo = { ...evento.corpo, start: { ...evento.corpo.start, dateTime: inicio.toISOString() }, end: { ...(evento.corpo.end as object), dateTime: fim.toISOString() } };
    await owner.query(`update agenda_consultas set google_escrita_seq=google_escrita_seq+1, google_resumo_seq=google_escrita_seq+1, google_destinos_seq=google_escrita_seq+1,
      google_resumo='{"sincronizado":true}' where id=$1`, [id]);
  };

  it('pedido cuja consulta já foi sincronizada por fora: confere que o evento está em dia e sai sem outro aviso', async () => {
    await conectar();
    const { id } = await criar();
    const novo = await semEnviar(() => remarcar(id));
    await sincronizarPorFora(id);
    chamadas = [];
    await rodada();
    expect(escritas()).toEqual([]);
    expect(ativos()).toEqual([{ id: idFixo(id), inicio: novo }]);
    expect(await pedidos()).toEqual([]);
    expect(await consulta(id)).toMatchObject({ respondida: true, resumo: sincronizado });
  });

  it('remarcada com o Google desconectado depois de sincronizada por fora: a reconexão envia o horário de agora (R4-798-07)', async () => {
    await conectar();
    const { id } = await criar();
    await semEnviar(() => remarcar(id));
    await sincronizarPorFora(id);
    await desconectar();
    const ultimo = await semEnviar(() => remarcar(id));
    await conectar();
    await rodada();
    expect(ativos()).toEqual([{ id: idFixo(id), inicio: ultimo }]);
    expect(await pedidos()).toEqual([]);
  });

  it('cancelada e já apagada por fora: o pedido sai sem chamar o Google', async () => {
    await conectar();
    const { id } = await criar();
    await semEnviar(() => cancelar(id));
    eventos.get(idFixo(id))!.corpo.status = 'cancelled';
    await sincronizarPorFora(id);
    await owner.query(`update agenda_consultas set google_destinos='{}' where id=$1`, [id]);
    chamadas = [];
    await rodada();
    expect(chamadas).toEqual([]);
    expect(await pedidos()).toEqual([]);
  });

  it.each(['start', 'end'])('evento com os mesmos instantes e outro fuso em %s: reprocessar corrige o fuso (R4-798-10)', async (campo) => {
    await conectar();
    const { id } = await criar();
    const evento = eventos.get(idFixo(id))!;
    const { timezone } = await um('select timezone from agenda_consultas where id=$1', [id]);
    evento.corpo[campo] = { ...(evento.corpo[campo] as object), timeZone: 'America/Manaus' };
    expect(timezone).not.toBe('America/Manaus');
    await agenda.reprocessarIntegracoes(a.tenantId, id, a.admin);
    expect(escritas()).toEqual(['POST', 'PATCH']);
    expect(eventos.get(idFixo(id))!.corpo[campo]).toMatchObject({ timeZone: timezone });
  });

  it('remarcada depois que outra versão sincronizou: o pedido renovado é enviado', async () => {
    await conectar();
    const { id } = await criar();
    await semEnviar(() => remarcar(id));
    await sincronizarPorFora(id);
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
      expect(Object.keys(linha).sort()).toEqual(['atualizado_em', 'conexao_vista', 'consulta_id', 'criado_em', 'estado', 'id', 'pedido',
        'proxima_tentativa_em', 'reserva', 'resumo_visto', 'sem_evento_em', 'sem_evento_visto', 'tenant_id', 'tentativas', 'ultimo_erro']);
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
