import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { DataSource, DataSourceOptions, EntityManager } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { ERRO_EVENTO_GOOGLE_INCERTO } from './escrita-google';
import { ProcessadorLimpezaAgenda } from './processador-limpeza-agenda';
import { ProcessadorRemocoesGoogle } from './processador-remocoes-google';
import { ServicoRemocoesGoogleBloqueadas } from './servico-remocoes-google-bloqueadas';
import { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import { identificadorEventoGoogleDaConsulta as idFixo, ServicoGoogleCalendar } from './servico-google-calendar';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;
const bytes = (v: string) => Buffer.from(v, 'utf8');
const resposta = (status: number, corpo?: unknown) => new Response(corpo === undefined ? null : JSON.stringify(corpo), { status });

interface Clinica { tenantId: string; profissionalId: string }

suite('CV-04 fatia 3b: apagar no Google os eventos da ficha eliminada (PostgreSQL descartável)', () => {
  const envAntes = { ...process.env };
  const fetchAntes = global.fetch;
  let container: StartedTestContainer, owner: DataSource, runtime: DataSource, processador: ProcessadorRemocoesGoogle, a: Clinica, b: Clinica;
  const agora = new Date('2027-02-01T12:00:00.000Z');
  const horas = (n: number, base = agora) => new Date(base.getTime() + n * 3_600_000);
  const um = async (sql: string, parametros: unknown[] = []) => (await owner.query(sql, parametros))[0];

  /** Google de mentira: `eventos` responde ao GET e ao DELETE por id; o resto é 404. */
  const eventos = new Map<string, { status?: string; marcador?: string; leitura?: number; exclusao?: number; conta?: string }>();
  const contas = new Set<string>();
  let chamadas: Array<{ metodo: string; url: string }>, tokenRecusado: boolean, aoExcluir: (() => Promise<void>) | undefined, itensListados: unknown[];
  const exclusoes = () => chamadas.filter(({ metodo }) => metodo === 'DELETE').map(({ url }) => url);

  beforeAll(async () => {
    for (const nome of ['DATABASE_URL', 'BANCO_HOST', 'BANCO_PORTA', 'BANCO_USUARIO', 'BANCO_SENHA', 'BANCO_NOME', 'BANCO_SSL', 'BANCO_EXECUTAR_MIGRACOES',
      'GOOGLE_CALENDAR_REFRESH_TOKEN', 'GOOGLE_CALENDAR_ID', 'GOOGLE_CALENDAR_TOKEN_URI']) delete process.env[nome];
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'cliente-sintetico';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'sintetico';
    container = await new GenericContainer('timescale/timescaledb-ha:pg15')
      .withEnvironment({ POSTGRES_USER: 'octaclin', POSTGRES_PASSWORD: 'octaclin_testcontainers', POSTGRES_DB: 'remocoes_google_sintetica' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections', 2)).start();
    const opcoes = {
      ...criarOpcoesTypeOrm(), type: 'postgres', host: container.getHost(), port: container.getMappedPort(5432),
      username: 'octaclin', password: 'octaclin_testcontainers', database: 'remocoes_google_sintetica', ssl: false,
      synchronize: false, logging: false, migrationsRun: false
    } as DataSourceOptions;
    owner = await new DataSource(opcoes).initialize();
    await owner.runMigrations();
    await owner.query(`create role remocoes_google_runtime with login password 'remocoes_google_sintetica' nosuperuser nocreatedb nocreaterole nobypassrls;
      grant usage on schema public to remocoes_google_runtime; grant select,insert,update,delete on all tables in schema public to remocoes_google_runtime;`);
    runtime = await new DataSource({ ...opcoes, username: 'remocoes_google_runtime', password: 'remocoes_google_sintetica' } as DataSourceOptions).initialize();
    processador = novoProcessador();
    a = await criarClinica();
    b = await criarClinica();
  }, 180_000);

  afterAll(async () => {
    global.fetch = fetchAntes;
    try { await runtime?.destroy(); } finally {
      try { await owner?.destroy(); } finally { await container?.stop(); process.env = envAntes; }
    }
  });

  const novoProcessador = (executor = new ExecutorTenant(runtime)) => {
    const google = new ServicoGoogleCalendar();
    return new ProcessadorRemocoesGoogle(runtime, executor,
      new ServicoConexaoGoogleCalendar(executor, new CriptografiaDadosSensiveis(), {} as never, google, runtime), google);
  };

  async function criarClinica(): Promise<Clinica> {
    const tenantId = (await um(`insert into tenants(nome,slug) values('Clinica sintetica',$1) returning id`, [randomUUID()])).id;
    const usuarioId = (await um(`insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,$3,'sintetica','Professional') returning id`,
      [tenantId, randomUUID(), bytes('email-sintetico')])).id;
    const profissionalId = (await um('insert into profissionais(tenant_id,usuario_id,nome_criptografado) values($1,$2,$3) returning id',
      [tenantId, usuarioId, bytes('Profissional sintetico')])).id;
    return { tenantId, profissionalId };
  }
  /** `primeira`: quando o profissional conectou pela primeira vez; `atual`: a conexão que vale hoje. */
  const conectar = (c: Clinica, primeira: Date, atual = primeira, desconectado: Date | null = null) => owner.query(
    `insert into profissionais_google_conexao(tenant_id,profissional_id,refresh_token_criptografado,calendar_id,conectado_em,desconectado_em,criado_em)
     values($1,$2,$3,'primary',$4,$5,$6)`,
    [c.tenantId, c.profissionalId, new CriptografiaDadosSensiveis().criptografar('token-sintetico'), atual, desconectado, primeira]);

  let minuto = 0;
  /** Consulta de ficha eliminada, com a tarefa gravada há um dia. */
  async function pendente(c: Clinica, extra: Record<string, unknown> = {}, tarefa: Record<string, unknown> = {}, status = 'DELETED'): Promise<string> {
    const pacienteId = (await um(`insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado,status_ciclo_vida) values($1,$2,$3,$4) returning id`,
      [c.tenantId, c.profissionalId, bytes('paciente-sintetico'), status])).id;
    const inicio = new Date(Date.UTC(2026, 5, 10, 13) + (minuto += 1) * 60_000);
    const inserir = async (tabela: string, linha: Record<string, unknown>) => {
      const colunas = Object.keys(linha);
      return (await um(`insert into ${tabela}(${colunas.join(',')}) values(${colunas.map((_, i) => `$${i + 1}`).join(',')}) returning id`, Object.values(linha))).id as string;
    };
    const id = await inserir('agenda_consultas', {
      tenant_id: c.tenantId, paciente_id: pacienteId, profissional_id: c.profissionalId, titulo: 'Consulta sintetica', inicio_em: inicio,
      fim_em: new Date(inicio.getTime() + 60_000), status: 'falta', criado_em: new Date('2026-06-01T00:00:00Z'), google_escrita_seq: 1, google_resumo_seq: 0, ...extra
    });
    await inserir('agenda_remocoes_google', { tenant_id: c.tenantId, consulta_id: id, criado_em: horas(-24), proxima_tentativa_em: horas(-24), ...tarefa });
    return id;
  }
  const vinculo = (evento = 'evt') => ({ google_calendar_id: 'primary', google_event_id: evento, google_event_html_link: 'https://calendar.google.test/evt', google_resumo_seq: 1, google_resumo: JSON.stringify({ sincronizado: true, htmlLink: 'https://calendar.google.test/evt' }) });
  const tarefa = (id: string) => um('select estado, tentativas, ultimo_erro, proxima_tentativa_em from agenda_remocoes_google where consulta_id=$1', [id]);
  const antes = new Date('2026-01-01T00:00:00Z');

  beforeEach(async () => {
    await owner.query('truncate agenda_remocoes_google, agenda_consultas, profissionais_google_conexao cascade');
    eventos.clear();
    contas.clear();
    chamadas = [];
    tokenRecusado = false;
    aoExcluir = undefined;
    itensListados = [];
    global.fetch = jest.fn(async (entrada: unknown, opcoes?: { method?: string; body?: unknown; headers?: Record<string, string> }) => {
      const url = String(entrada), metodo = opcoes?.method ?? 'GET';
      if (url.includes('oauth2') || url.includes('/token')) return tokenRecusado ? resposta(400, { error: 'invalid_grant', error_description: 'Conta de Ana' }) : resposta(200, { access_token: String(new URLSearchParams(String(opcoes?.body)).get('refresh_token')) });
      chamadas.push({ metodo, url });
      const id = decodeURIComponent(/\/events\/([^?]+)/.exec(url)?.[1] ?? '');
      if (!id) return resposta(200, { items: itensListados });
      const conta = String(opcoes?.headers?.Authorization).replace('Bearer ', '');
      contas.add(conta);
      const daConta = eventos.get(id), evento = daConta?.conta && daConta.conta !== conta ? undefined : daConta;
      if (metodo === 'DELETE') {
        await aoExcluir?.();
        if (!evento) return resposta(404);
        if (evento.exclusao) return resposta(evento.exclusao, { error: { message: 'Consulta de Ana <ana@exemplo.test>' } });
        eventos.set(id, { exclusao: 410, leitura: 410 });
        return resposta(204);
      }
      if (!evento) return resposta(404);
      return evento.leitura ? resposta(evento.leitura) : resposta(200, { id, status: evento.status ?? 'confirmed', extendedProperties: { private: { octaclinConsultaId: evento.marcador } } });
    }) as never;
  });

  it('apaga o evento vinculado sem avisar ninguém, limpa a consulta e tira a tarefa', async () => {
    await conectar(a, antes);
    const id = await pendente(a, { ...vinculo(), notificacoes: JSON.stringify({ googleCalendar: { htmlLink: 'x' }, email: { ok: true } }), payload: JSON.stringify({ googleCalendar: { htmlLink: 'x' }, googleCalendarSeq: 1 }) });
    eventos.set('evt', {});

    await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 1, adiados: 0, bloqueados: 0, completa: true });

    expect(exclusoes()).toEqual(['https://www.googleapis.com/calendar/v3/calendars/primary/events/evt?sendUpdates=none']);
    expect(await tarefa(id)).toBeUndefined();
    expect(await um(`select google_calendar_id c, google_event_id e, google_event_html_link l, google_resumo r, google_escrita_seq = google_resumo_seq as respondida, notificacoes n, payload p
      from agenda_consultas where id=$1`, [id])).toEqual({ c: null, e: null, l: null, r: { sincronizado: false, motivo: 'evento_google_cancelado' }, respondida: true, n: { email: { ok: true } }, p: {} });
    await processador.processar(horas(48));
    expect(exclusoes()).toHaveLength(1);
  });

  it('com o evento apagado, a limpeza da agenda leva a consulta', async () => {
    await conectar(a, antes);
    const id = await pendente(a, vinculo());
    eventos.set('evt', {});
    const limpeza = new ProcessadorLimpezaAgenda(runtime, new ExecutorTenant(runtime), new CriptografiaDadosSensiveis());
    await limpeza.limpar(agora);
    expect(await um('select id from agenda_consultas where id=$1', [id])).toBeDefined();
    await processador.processar(agora);
    process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA = 'true';
    try { await expect(limpeza.limpar(agora)).resolves.toMatchObject({ completa: true }); }
    finally { delete process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA; }
    expect(await um('select id from agenda_consultas where id=$1', [id])).toBeUndefined();
  });

  it('evento que já tinha saído (410) conta como apagado', async () => {
    await conectar(a, antes);
    const id = await pendente(a, vinculo());
    eventos.set('evt', { exclusao: 410 });
    await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 1 });
    expect(await tarefa(id)).toBeUndefined();
  });

  it('sem vínculo: acha pelo id fixo da consulta e só apaga com o marcador dela', async () => {
    await conectar(a, antes);
    const dela = await pendente(a), deOutra = await pendente(a), cancelado = await pendente(a);
    eventos.set(idFixo(dela), { marcador: dela });
    eventos.set(idFixo(deOutra), { marcador: randomUUID() });
    eventos.set(idFixo(cancelado), { marcador: cancelado, status: 'cancelled' });

    await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 2, adiados: 1 });

    expect(exclusoes()).toEqual([`https://www.googleapis.com/calendar/v3/calendars/primary/events/${idFixo(dela)}?sendUpdates=none`]);
    expect([await tarefa(dela), await tarefa(cancelado)]).toEqual([undefined, undefined]);
    expect(await tarefa(deOutra)).toMatchObject({ estado: 'pendente', ultimo_erro: 'falha_google_calendar' });
  });

  it('sem vínculo e fora do calendário: a ausência só vale com a lista desde a criação da consulta', async () => {
    await conectar(a, antes);
    const ausente = await pendente(a);
    await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 1 });
    expect(await tarefa(ausente)).toBeUndefined();
    const listagem = chamadas.find(({ url }) => !/\/events\/[^?]/.test(url))!;
    expect(new Date(new URL(listagem.url).searchParams.get('updatedMin')!).getTime()).toBeLessThanOrEqual(Date.parse('2026-06-01T00:00:00Z'));
    // Calendário sem acesso: o Google também responde 404 à lista.
    const semAcesso = await pendente(a);
    itensListados = [{ semId: true }];
    await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 0, adiados: 1 });
    expect(await tarefa(semAcesso)).toMatchObject({ estado: 'pendente' });
  });

  it('conta reconectada depois da consulta: não achar neste calendário não prova que não existe', async () => {
    await conectar(a, antes, new Date('2026-09-01T00:00:00Z'));
    const ausente = await pendente(a), achado = await pendente(a);
    eventos.set(idFixo(achado), { marcador: achado });
    await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 1, bloqueados: 1 });
    expect(await tarefa(ausente)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conexao_trocada' });
    expect(await tarefa(achado)).toBeUndefined();
    // A mesma conexão não reabre o bloqueio: só uma mais nova que ele.
    const feitas = chamadas.length;
    await expect(processador.processar(horas(48))).resolves.toMatchObject({ bloqueados: 0, adiados: 0 });
    expect(chamadas).toHaveLength(feitas);
  });

  it('R4-779-01: primeira conexão depois da consulta não prova a ausência, porque a agenda compartilhada pode ter sido usada antes', async () => {
    await conectar(a, new Date('2026-09-01T00:00:00Z'));
    const ausente = await pendente(a), achado = await pendente(a);
    eventos.set(idFixo(achado), { marcador: achado });
    await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 1, bloqueados: 1 });
    expect(await tarefa(achado)).toBeUndefined();
    expect(await tarefa(ausente)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conexao_trocada' });
  });

  it('conexão quase no mesmo instante da consulta também não prova: os relógios do servidor e do banco podem diferir', async () => {
    await conectar(a, new Date('2026-05-31T23:59:30Z'));
    const id = await pendente(a);
    await expect(processador.processar(agora)).resolves.toMatchObject({ bloqueados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conexao_trocada' });
  });

  it('R4-779-01: sem credencial, nada sai da fila, nem com escrita sem resposta de uma agenda compartilhada já retirada', async () => {
    const emVoo = await pendente(a, { google_escrita_seq: 1, google_resumo_seq: 0, google_resumo: null });
    const legada = await pendente(a, { google_escrita_seq: 0, google_resumo_seq: 0, google_resumo: null });
    const comVinculo = await pendente(a, vinculo());
    const incerta = await pendente(a, { google_resumo_seq: 1, google_resumo: JSON.stringify({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO }) });
    await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 0, bloqueados: 4 });
    for (const id of [emVoo, legada, comVinculo, incerta]) expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'sem_conexao' });
    expect(await um('select google_resumo r, google_escrita_seq::int n from agenda_consultas where id=$1', [emVoo])).toEqual({ r: null, n: 1 });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('agenda compartilhada em uso: apaga o que acha; o que não acha fica bloqueado', async () => {
    const achado = await pendente(a), comVinculo = await pendente(a, vinculo()), ausente = await pendente(a);
    eventos.set(idFixo(achado), { marcador: achado });
    eventos.set('evt', {});
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'sintetico';
    try { await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 2, bloqueados: 1 }); }
    finally { delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN; }
    expect([await tarefa(achado), await tarefa(comVinculo)]).toEqual([undefined, undefined]);
    expect(await tarefa(ausente)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'sem_conexao' });
  });

  it('R4-779-02: a conexão trocada durante a rodada não serve de prova sobre a conta anterior, nem com o mesmo calendário', async () => {
    await conectar(a, antes);
    const id = await pendente(a);
    const token = (texto: string) => new CriptografiaDadosSensiveis().criptografar(texto);
    // As duas contas usam o nome `primary`; só a antiga tem o evento.
    eventos.set(idFixo(id), { marcador: id, conta: 'token-sintetico' });
    let trocas = 0;
    const executor = new ExecutorTenant(runtime);
    const trocando = Object.assign(Object.create(executor), { executar: async (tenant: string, operacao: (g: EntityManager) => Promise<unknown>) => {
      let leuConexao = false;
      const resultado = await executor.executar(tenant, (g) => operacao(new Proxy(g, { get: (alvo, nome) => {
        if (nome !== 'getRepository') return Reflect.get(alvo, nome);
        return (tabela: { name?: string }) => { leuConexao ||= tabela.name === 'ProfissionalGoogleConexaoOrm'; return alvo.getRepository(tabela as never); };
      } })));
      if (leuConexao && (trocas += 1) === 1) {
        await owner.query('update profissionais_google_conexao set refresh_token_criptografado=$1, conectado_em=$2', [token('token-da-conta-nova'), new Date('2027-01-31T00:00:00Z')]);
      }
      return resultado;
    } });
    await novoProcessador(trocando).processar(agora);
    expect(trocas).toBeGreaterThan(0);
    // Ou apagou na conta antiga, ou a tarefa continua: nunca some com o evento lá.
    expect(eventos.get(idFixo(id))?.exclusao === 410 || Boolean(await tarefa(id))).toBe(true);
    expect(contas.size).toBe(1);
  });

  it('consulta sem profissional não usa a conexão de ninguém', async () => {
    await conectar(a, antes);
    const id = await pendente(a, { ...vinculo(), profissional_id: null });
    eventos.set('evt', {});
    await expect(processador.processar(agora)).resolves.toMatchObject({ bloqueados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'sem_conexao' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('servidor sem a configuração do Google, ou token que não decifra: tenta de novo mais tarde', async () => {
    await conectar(a, antes);
    const id = await pendente(a, vinculo());
    delete process.env.GOOGLE_CALENDAR_CLIENT_ID;
    try { await expect(processador.processar(agora)).resolves.toMatchObject({ adiados: 1, completa: true }); }
    finally { process.env.GOOGLE_CALENDAR_CLIENT_ID = 'cliente-sintetico'; }
    await owner.query('update profissionais_google_conexao set refresh_token_criptografado=$1', [bytes('ilegivel')]);
    await expect(processador.processar(horas(1))).resolves.toMatchObject({ adiados: 1, completa: true });
    expect(await tarefa(id)).toMatchObject({ estado: 'pendente', tentativas: 2, ultimo_erro: 'falha_google_calendar' });
  });

  it('desconectado: bloqueia sem chamar o Google; ao reconectar, volta sozinha e apaga', async () => {
    await conectar(a, antes, antes, new Date('2026-12-01T00:00:00Z'));
    const id = await pendente(a, vinculo()), semVinculo = await pendente(a);
    eventos.set('evt', {});
    await expect(processador.processar(agora)).resolves.toMatchObject({ bloqueados: 2 });
    expect(await tarefa(semVinculo)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'google_desconectado' });
    await processador.processar(horas(1));
    expect(global.fetch).not.toHaveBeenCalled();
    await owner.query(`update profissionais_google_conexao set desconectado_em=null, conectado_em=$1`, [horas(1.5)]);
    await processador.processar(horas(2));
    expect(await tarefa(id)).toBeUndefined();
    expect(exclusoes()).toHaveLength(1);
  });

  it('falha temporária espera cada vez mais; depois da oitava, fica bloqueada', async () => {
    await conectar(a, antes);
    const id = await pendente(a, vinculo());
    eventos.set('evt', { exclusao: 503 });
    let quando = agora;
    const esperas: number[] = [];
    for (let i = 1; i <= 7; i += 1) {
      await expect(processador.processar(quando)).resolves.toMatchObject({ adiados: 1 });
      const linha = await tarefa(id);
      expect(linha).toMatchObject({ estado: 'pendente', tentativas: i, ultimo_erro: 'falha_google_calendar' });
      esperas.push((linha.proxima_tentativa_em.getTime() - quando.getTime()) / 3_600_000);
      // Antes da hora, nada acontece.
      await processador.processar(new Date(linha.proxima_tentativa_em.getTime() - 1));
      expect(exclusoes()).toHaveLength(i);
      quando = linha.proxima_tentativa_em;
    }
    expect(esperas).toEqual([1, 4, 16, 24, 24, 24, 24]);
    await expect(processador.processar(quando)).resolves.toMatchObject({ bloqueados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', tentativas: 8 });
  });

  it('acesso revogado no Google é falha, sem apagar nem gravar o texto do provedor em lugar nenhum', async () => {
    const logs: string[] = [];
    const espioes = (['log', 'error', 'warn'] as const).map((nivel) => jest.spyOn(Logger.prototype, nivel).mockImplementation((...m: unknown[]) => { logs.push(m.join(' ')); }));
    try {
      await conectar(a, antes);
      const id = await pendente(a, vinculo()), outro = await pendente(a, vinculo('evt2'));
      eventos.set('evt2', { exclusao: 403 });
      await processador.processar(agora);
      tokenRecusado = true;
      await processador.processar(horas(30));
      const cru = JSON.stringify(await owner.query('select * from agenda_remocoes_google'));
      for (const texto of [cru, logs.join('\n')]) for (const vazou of ['Ana', 'exemplo.test', 'token-sintetico', 'evt']) expect(texto).not.toContain(vazou);
      expect(logs.length).toBeGreaterThan(0);
      for (const consulta of [id, outro]) expect(logs.join('\n')).not.toContain(consulta);
    } finally { espioes.forEach((e) => e.mockRestore()); }
  });

  it('espera 10 minutos depois da eliminação: uma criação em voo ainda pode chegar ao Google', async () => {
    await conectar(a, antes);
    const id = await pendente(a, {}, { criado_em: agora, proxima_tentativa_em: agora });
    await processador.processar(new Date(agora.getTime() + 9 * 60_000));
    expect(chamadas).toEqual([]);
    eventos.set(idFixo(id), { marcador: id });
    await expect(processador.processar(new Date(agora.getTime() + 10 * 60_000))).resolves.toMatchObject({ apagados: 1 });
  });

  it('ficha que não está eliminada nunca perde evento', async () => {
    await conectar(a, antes);
    const id = await pendente(a, vinculo(), {}, 'RETENTION_HELD');
    eventos.set('evt', {});
    await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 0, bloqueados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'ficha_nao_eliminada' });
    expect(chamadas).toEqual([]);
  });

  it('dois processos ao mesmo tempo apagam uma vez só', async () => {
    await conectar(a, antes);
    await pendente(a, vinculo());
    eventos.set('evt', {});
    const resultados = await Promise.all([novoProcessador().processar(agora), novoProcessador().processar(agora)]);
    expect(exclusoes()).toHaveLength(1);
    expect(resultados.reduce((soma, r) => soma + r.apagados, 0)).toBe(1);
  });

  it('tarefa que outro processo está reservando é pulada, sem esperar por ela', async () => {
    await conectar(a, antes);
    const id = await pendente(a, vinculo());
    eventos.set('evt', {});
    let rodada: Promise<unknown> | undefined;
    await owner.transaction(async (g: EntityManager) => {
      await g.query(`update agenda_remocoes_google set tentativas=1, proxima_tentativa_em=$2 where consulta_id=$1`, [id, horas(0.5)]);
      rodada = processador.processar(agora);
      await new Promise((r) => setTimeout(r, 400));
    });
    await expect(rodada).resolves.toMatchObject({ apagados: 0, completa: true });
    expect(exclusoes()).toEqual([]);
  });

  it.each([['sucesso', {}], ['falha', { exclusao: 503 }]] as const)(
    'R4-779-03: quem perdeu a reserva não grava nem conta a resposta atrasada (%s)', async (_nome, evento) => {
      await conectar(a, antes);
      const id = await pendente(a, vinculo());
      eventos.set('evt', evento);
      aoExcluir = async () => {
        aoExcluir = undefined;
        // Trinta minutos depois, com a conta desconectada, outra instância retoma a tarefa e a bloqueia.
        await owner.query('update profissionais_google_conexao set desconectado_em=$1', [agora]);
        await expect(novoProcessador().processar(horas(0.5))).resolves.toMatchObject({ bloqueados: 1 });
      };
      await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 0, adiados: 0, bloqueados: 0, completa: true });
      expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', tentativas: 2, ultimo_erro: 'google_desconectado' });
      expect(await um('select google_event_id e from agenda_consultas where id=$1', [id])).toEqual({ e: 'evt' });
    });

  it('R4-779-03: reabrir a tarefa zera as tentativas, mas não devolve a vez a uma resposta antiga', async () => {
    await conectar(a, antes);
    const id = await pendente(a, vinculo());
    eventos.set('evt', { exclusao: 503 });
    let chegou!: () => void, responder!: () => void;
    const chamou = new Promise<void>((r) => { chegou = r; }), resposta1 = new Promise<void>((r) => { responder = r; });
    aoExcluir = async () => { chegou(); await resposta1; };
    const primeira = processador.processar(agora);
    await chamou;
    aoExcluir = undefined;
    // Desconectou, outra instância bloqueou, reconectou: a tarefa recomeça, com o mesmo número de tentativa da primeira.
    await owner.query('update profissionais_google_conexao set desconectado_em=$1', [agora]);
    await novoProcessador().processar(horas(0.5));
    await owner.query('update profissionais_google_conexao set desconectado_em=null, conectado_em=$1', [horas(1)]);
    aoExcluir = async () => {
      aoExcluir = undefined;
      expect(await tarefa(id)).toMatchObject({ estado: 'pendente', tentativas: 1 });
      responder();
      await expect(primeira).resolves.toMatchObject({ apagados: 0, adiados: 0, bloqueados: 0 });
      expect(await tarefa(id)).toMatchObject({ estado: 'pendente', tentativas: 1, proxima_tentativa_em: horas(2.5) });
    };
    await expect(novoProcessador().processar(horas(2))).resolves.toMatchObject({ adiados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'pendente', tentativas: 1, proxima_tentativa_em: horas(3) });
  });

  it('queda depois do Google responder: a tarefa volta em 30 minutos e termina', async () => {
    await conectar(a, antes);
    const id = await pendente(a, vinculo());
    eventos.set('evt', {});
    await owner.query(`create function cair() returns trigger language plpgsql as $$ begin raise exception 'queda sintetica'; end; $$;
      create trigger cair before delete on agenda_remocoes_google for each row execute function cair()`);
    try { await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 0, completa: false }); }
    finally { await owner.query('drop trigger cair on agenda_remocoes_google; drop function cair()'); }
    expect(await um('select google_event_id e from agenda_consultas where id=$1', [id])).toEqual({ e: 'evt' });
    await processador.processar(new Date(agora.getTime() + 29 * 60_000));
    expect(exclusoes()).toHaveLength(1);
    await expect(processador.processar(new Date(agora.getTime() + 30 * 60_000))).resolves.toMatchObject({ apagados: 1 });
    expect(await tarefa(id)).toBeUndefined();
  });

  it('a chamada ao Google acontece sem transação aberta sobre a consulta', async () => {
    await conectar(a, antes);
    const id = await pendente(a, vinculo());
    eventos.set('evt', {});
    aoExcluir = async () => {
      await owner.transaction(async (g: EntityManager) => {
        await g.query('select 1 from agenda_consultas where id=$1 for update nowait', [id]);
        await g.query('select 1 from agenda_remocoes_google where consulta_id=$1 for update nowait', [id]);
      });
    };
    await expect(processador.processar(agora)).resolves.toMatchObject({ apagados: 1 });
  });

  it('cada clínica usa a própria conexão, e a falha de uma não para a outra', async () => {
    await conectar(a, antes);
    await conectar(b, antes);
    const daA = await pendente(a, vinculo('evt-a')), daB = await pendente(b, vinculo('evt-b'));
    eventos.set('evt-a', { exclusao: 500 });
    eventos.set('evt-b', {});
    await expect(processador.processar(agora)).resolves.toMatchObject({ clinicas: 2, apagados: 1, adiados: 1 });
    expect(await tarefa(daB)).toBeUndefined();
    expect(await tarefa(daA)).toMatchObject({ estado: 'pendente' });
  });

  describe('fatia 3c: eventos que o OctaClin não conseguiu apagar', () => {
    const bloqueada = (erro: string) => ({ estado: 'bloqueada', ultimo_erro: erro, tentativas: 1, atualizado_em: horas(-2) });
    const central = () => new ServicoRemocoesGoogleBloqueadas(new ExecutorTenant(runtime), new CriptografiaDadosSensiveis());
    const autor = { usuarioId: '' };
    const idTarefa = async (consultaId: string) => (await um('select id from agenda_remocoes_google where consulta_id=$1', [consultaId]))?.id as string;
    const trilha = (consultaId: string) => owner.query(`select tenant_id, usuario_id, recurso_tipo, metadados from user_action_logs where acao='operacoes.google_evento_eliminado.encerrar' and recurso_id=$1`, [consultaId]);

    beforeAll(async () => {
      autor.usuarioId = (await um('select usuario_id from profissionais where id=$1', [a.profissionalId])).usuario_id;
      await owner.query('update profissionais set nome_criptografado=$2 where id=$1', [a.profissionalId, new CriptografiaDadosSensiveis().criptografar('Dra. Sintetica')]);
    });

    it('lista só as bloqueadas da própria clínica, por profissional e data, sem nada do paciente nem do evento', async () => {
      const tarde = await pendente(a, { ...vinculo('evt-secreto'), titulo: 'Consulta de Ana', inicio_em: new Date('2026-07-02T15:00:00Z'), fim_em: new Date('2026-07-02T16:00:00Z') }, bloqueada('falha_google_calendar'));
      const cedo = await pendente(a, { inicio_em: new Date('2026-07-01T15:00:00Z'), fim_em: new Date('2026-07-01T16:00:00Z') }, bloqueada('conexao_trocada'));
      const semProfissional = await pendente(a, { profissional_id: null }, bloqueada('google_desconectado'));
      await pendente(a);
      await pendente(b, {}, bloqueada('google_desconectado'));

      const lista = await central().listar(a.tenantId);

      expect(lista).toMatchObject({ aguardando: 1, total: 3 });
      expect(lista.itens.filter(({ profissional }) => profissional)).toEqual([
        { id: await idTarefa(cedo), motivo: 'conexao_trocada', profissional: 'Dra. Sintetica', consultaInicioEm: '2026-07-01T15:00:00.000Z', consultaFimEm: '2026-07-01T16:00:00.000Z', bloqueadoEm: horas(-2).toISOString() },
        { id: await idTarefa(tarde), motivo: 'falha_google_calendar', profissional: 'Dra. Sintetica', consultaInicioEm: '2026-07-02T15:00:00.000Z', consultaFimEm: '2026-07-02T16:00:00.000Z', bloqueadoEm: horas(-2).toISOString() }
      ]);
      expect(lista.itens.find(({ profissional }) => !profissional)).toMatchObject({ id: await idTarefa(semProfissional), profissional: null, motivo: 'google_desconectado' });
      const cru = JSON.stringify(lista), pacientes = await owner.query('select paciente_id, id from agenda_consultas');
      for (const vazou of ['Ana', 'evt-secreto', 'calendar.google', ...pacientes.flatMap((c: { paciente_id: string; id: string }) => [c.paciente_id, c.id])]) expect(cru).not.toContain(vazou);
    });

    it('nome do profissional ilegível não derruba a lista', async () => {
      await pendente(b, {}, bloqueada('google_desconectado'));
      await expect(central().listar(b.tenantId)).resolves.toMatchObject({ total: 1, itens: [{ profissional: null }] });
    });

    it('mostra 50 por vez e informa o total', async () => {
      const id = await pendente(a, {}, bloqueada('google_desconectado'));
      await owner.query(`with novas as (insert into agenda_consultas(tenant_id,paciente_id,profissional_id,titulo,inicio_em,fim_em,status)
          select tenant_id,paciente_id,profissional_id,titulo,inicio_em + n * interval '1 day',fim_em + n * interval '1 day',status from agenda_consultas, generate_series(1,50) n where id=$1 returning id)
        insert into agenda_remocoes_google(tenant_id,consulta_id,estado,ultimo_erro) select $2, id, 'bloqueada', 'google_desconectado' from novas`, [id, a.tenantId]);
      const lista = await central().listar(a.tenantId);
      expect([lista.total, lista.itens.length]).toEqual([51, 50]);
    });

    it('"já conferi": tira da fila, limpa o vínculo, libera a consulta e registra quem confirmou, sem chamar o Google', async () => {
      const id = await pendente(a, vinculo(), bloqueada('falha_google_calendar'));
      await central().encerrar(a.tenantId, await idTarefa(id), autor.usuarioId);

      expect(await tarefa(id)).toBeUndefined();
      expect(await um('select google_event_id e, google_event_html_link l, google_resumo r from agenda_consultas where id=$1', [id]))
        .toEqual({ e: null, l: null, r: { sincronizado: false, motivo: 'evento_google_cancelado' } });
      expect(await trilha(id)).toEqual([{ tenant_id: a.tenantId, usuario_id: autor.usuarioId, recurso_tipo: 'agenda_consulta', metadados: { motivoTecnico: 'falha_google_calendar' } }]);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it.each([
      ['de outra clínica', () => b, {}, 'DELETED', 404],
      ['que voltou para a fila', () => a, { estado: 'pendente' }, 'DELETED', 409],
      ['de ficha não eliminada', () => a, {}, 'RETENTION_HELD', 409]
    ] as const)('não encerra tarefa %s', async (_, clinica, extra, status, esperado) => {
      const id = await pendente(clinica(), vinculo(), { ...bloqueada('google_desconectado'), ...extra }, status);
      await expect(central().encerrar(a.tenantId, await idTarefa(id), autor.usuarioId)).rejects.toMatchObject({ status: esperado });
      expect(await tarefa(id)).toBeDefined();
      expect(await um('select google_event_id e from agenda_consultas where id=$1', [id])).toEqual({ e: 'evt' });
      expect(await trilha(id)).toEqual([]);
    });

    it('trava a consulta antes da tarefa, a mesma ordem da rotina e da eliminação', async () => {
      const id = await pendente(a, vinculo(), bloqueada('google_desconectado'));
      const tarefaId = await idTarefa(id);
      let encerramento: Promise<void> | undefined;
      await owner.transaction(async (g: EntityManager) => {
        await g.query('select 1 from agenda_consultas where id=$1 for update', [id]);
        encerramento = central().encerrar(a.tenantId, tarefaId, autor.usuarioId);
        encerramento.catch(() => undefined);
        await new Promise((r) => setTimeout(r, 300));
        await g.query('select 1 from agenda_remocoes_google where id=$1 for update nowait', [tarefaId]);
      });
      await expect(encerramento).resolves.toBeUndefined();
      expect(await tarefa(id)).toBeUndefined();
    });

    it('sem a trilha gravada, nada é encerrado; e o segundo clique responde 404', async () => {
      const id = await pendente(a, vinculo(), bloqueada('google_desconectado'));
      const tarefaId = await idTarefa(id);
      await expect(central().encerrar(a.tenantId, tarefaId, randomUUID())).rejects.toThrow();
      expect(await tarefa(id)).toBeDefined();
      const dois = await Promise.allSettled([1, 2].map(() => central().encerrar(a.tenantId, tarefaId, autor.usuarioId)));
      expect(dois.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(dois.find(({ status }) => status === 'rejected')).toMatchObject({ reason: { status: 404 } });
      expect(await trilha(id)).toHaveLength(1);
    });
  });
});
