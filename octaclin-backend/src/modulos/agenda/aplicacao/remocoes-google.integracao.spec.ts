import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { DataSource, DataSourceOptions, EntityManager } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { alocarSeqEscritaGoogle, decidirEscritaGoogle, ERRO_EVENTO_GOOGLE_INCERTO, iniciarCancelamentoGoogle, iniciarEscritaGoogle, registrarResultadoGoogle, SQL_SEM_EVENTO_NO_GOOGLE, tirarDestinoGoogle } from './escrita-google';
import { ProcessadorLimpezaAgenda } from './processador-limpeza-agenda';
import { ProcessadorRemocoesGoogle } from './processador-remocoes-google';
import { ServicoAgenda } from './servico-agenda';
import { ServicoRemocoesGoogleBloqueadas } from './servico-remocoes-google-bloqueadas';
import { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import { identificadorEventoGoogleDaConsulta as idFixo, marcaDestinoGoogle, ServicoGoogleCalendar } from './servico-google-calendar';
import { ServicoSincronizacaoGoogleCalendar } from './servico-sincronizacao-google-calendar';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;
const bytes = (v: string) => Buffer.from(v, 'utf8');
const resposta = (status: number, corpo?: unknown) => new Response(corpo === undefined ? null : JSON.stringify(corpo), { status });

interface Clinica { tenantId: string; profissionalId: string }

suite('CV-04 fatia 3b: apagar no Google os eventos da ficha eliminada (PostgreSQL descartável)', () => {
  const envAntes = { ...process.env };
  const fetchAntes = global.fetch;
  let container: StartedTestContainer, owner: DataSource, runtime: DataSource, processador: ProcessadorRemocoesGoogle, a: Clinica, b: Clinica;
  const horas = (n: number) => new Date(Date.now() + n * 3_600_000);
  /** O relógio da rotina é o do banco: para o tempo passar, as datas das tarefas recuam. */
  const passar = (n: number) => owner.query(`update agenda_remocoes_google set criado_em = criado_em - $1 * interval '1 hour',
    atualizado_em = atualizado_em - $1 * interval '1 hour', proxima_tentativa_em = proxima_tentativa_em - $1 * interval '1 hour'`, [n]);
  const um = async (sql: string, parametros: unknown[] = []) => (await owner.query(sql, parametros))[0];

  /** Google de mentira: `eventos` responde ao GET e ao DELETE por id; o resto é 404. */
  const eventos = new Map<string, { status?: string; marcador?: string; versao?: string | null; leitura?: number; exclusao?: number; motivo?: string; calendario?: string; corpo?: unknown }>();
  const contas = new Set<string>();
  /** Id real do calendário `primary` de cada token. Dois tokens podem ser da mesma conta. */
  const calendarios = new Map<string, string | undefined>();
  /** Agendas com id próprio que a conta do profissional também alcança. A conta da clínica alcança todas. */
  const compartilhadasComEle = new Set<string>();
  /** O motivo que o Google dá a quem não pode saber qual é a agenda. */
  let motivoDaAgenda: string | undefined;
  let chamadas: Array<{ metodo: string; url: string; versao?: string }>, tokenRecusado: boolean, aoExcluir: (() => Promise<void>) | undefined, aoCriar: (() => Promise<void>) | undefined, aoListar: (() => Promise<void>) | undefined, aoAtualizar: (() => Promise<Response | void>) | undefined, itensListados: unknown[], segundaPagina: (() => Response | Promise<Response>) | undefined, tokenIntermediario: string | undefined;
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
  /** Consulta de ficha eliminada, com a tarefa gravada há dois dias e o envio feito para a agenda `destinos` (nulo: não se sabe). */
  async function pendente(c: Clinica, extra: Record<string, unknown> = {}, tarefa: Record<string, unknown> = {}, status = 'DELETED',
    destinos: string[] | null = ['profissional@exemplo.test']): Promise<string> {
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
    await inserir('agenda_remocoes_google', { tenant_id: c.tenantId, consulta_id: id, criado_em: horas(-48), proxima_tentativa_em: horas(-48), ...tarefa });
    if (destinos) await owner.query('update agenda_consultas set google_destinos=$2, google_destinos_seq=coalesce(google_destinos_seq, google_escrita_seq), google_vinculo_registrado=true where id=$1',
      [id, destinos.map((d) => (d === 'desconhecida' ? d : marcaDestinoGoogle(id, d)))]);
    return id;
  }
  const vinculo = (evento = 'evt') => ({ google_calendar_id: 'primary', google_event_id: evento, google_event_html_link: 'https://calendar.google.test/evt', google_resumo_seq: 1, google_resumo: JSON.stringify({ sincronizado: true, htmlLink: 'https://calendar.google.test/evt' }) });
  const tarefa = (id: string) => um('select estado, tentativas, ultimo_erro, proxima_tentativa_em from agenda_remocoes_google where consulta_id=$1', [id]);
  const antes = new Date('2026-01-01T00:00:00Z');
  /** Consulta vinculada a um evento dela que existe no Google. */
  async function vinculada(c: Clinica, evento = 'evt', situacao: Record<string, unknown> = {}, extra: Record<string, unknown> = {}, destinos?: string[] | null): Promise<string> {
    const id = await pendente(c, { ...vinculo(evento), ...extra }, {}, 'DELETED', destinos);
    eventos.set(evento, { marcador: id, ...situacao });
    return id;
  }

  beforeEach(async () => {
    await owner.query('truncate agenda_remocoes_google, agenda_consultas, profissionais_google_conexao cascade');
    eventos.clear();
    contas.clear();
    calendarios.clear();
    compartilhadasComEle.clear();
    motivoDaAgenda = undefined;
    calendarios.set('token-sintetico', 'profissional@exemplo.test');
    calendarios.set('compartilhado', 'clinica@exemplo.test');
    chamadas = [];
    tokenRecusado = false;
    aoExcluir = undefined;
    aoCriar = undefined;
    aoListar = undefined;
    aoAtualizar = undefined;
    itensListados = [];
    segundaPagina = tokenIntermediario = undefined;
    global.fetch = jest.fn(async (entrada: unknown, opcoes?: { method?: string; body?: unknown; headers?: Record<string, string> }) => {
      const url = String(entrada), metodo = opcoes?.method ?? 'GET';
      if (url.includes('oauth2') || url.includes('/token')) return tokenRecusado ? resposta(400, { error: 'invalid_grant', error_description: 'Conta de Ana' }) : resposta(200, { access_token: String(new URLSearchParams(String(opcoes?.body)).get('refresh_token')) });
      chamadas.push({ metodo, url, versao: opcoes?.headers?.['If-Match'] });
      const conta = String(opcoes?.headers?.Authorization).replace('Bearer ', '');
      contas.add(conta);
      const pedida = decodeURIComponent(/\/calendars\/([^/?]+)/.exec(url)![1]);
      if (pedida !== 'primary' && conta !== 'compartilhado' && !compartilhadasComEle.has(pedida)) return resposta(404);
      const calendario = pedida === 'primary' ? calendarios.get(conta) : pedida;
      if (!url.includes('/events')) return calendario ? resposta(200, { id: calendario, summary: 'Agenda de Ana' }) : resposta(403, { error: { message: 'Conta de Ana', ...(motivoDaAgenda ? { errors: [{ reason: motivoDaAgenda }] } : {}) } });
      const id = decodeURIComponent(/\/events\/([^?]+)/.exec(url)?.[1] ?? '');
      if (!id && metodo === 'POST') {
        await aoCriar?.();
        const novo = JSON.parse(String(opcoes?.body)).id;
        return eventos.get(novo)?.calendario === calendario && calendario ? resposta(409) : resposta(200, { id: novo });
      }
      if (!id) {
        if (url.includes('syncToken=token-vencido')) return resposta(410, {});
        if (url.includes('pageToken=')) return segundaPagina!();
        const lidos = itensListados;
        await aoListar?.();
        return resposta(200, { items: lidos, ...(segundaPagina ? { nextPageToken: 'pagina-2', nextSyncToken: tokenIntermediario } : { nextSyncToken: 'token-da-lista' }) });
      }
      const guardado = eventos.get(id), evento = guardado?.calendario && guardado.calendario !== calendario ? undefined : guardado;
      if (metodo === 'DELETE') {
        await aoExcluir?.();
        if (!evento) return resposta(404);
        const atual = eventos.get(id);
        if (atual?.versao && opcoes?.headers?.['If-Match'] !== atual.versao) return resposta(412);
        if (evento.exclusao) return resposta(evento.exclusao, { error: { message: 'Consulta de Ana <ana@exemplo.test>', errors: [{ reason: evento.motivo }] } });
        eventos.set(id, { exclusao: 410, leitura: 410 });
        return resposta(204);
      }
      if (!evento) return resposta(404);
      const respostaDoPatch = metodo === 'PATCH' ? await aoAtualizar?.() : undefined;
      if (respostaDoPatch) return respostaDoPatch;
      if (evento.corpo) return resposta(200, evento.corpo);
      return evento.leitura ? resposta(evento.leitura) : resposta(200, { id, ...(evento.versao === null ? {} : { etag: evento.versao ?? '"v1"' }), status: evento.status ?? 'confirmed', extendedProperties: { private: { octaclinConsultaId: evento.marcador } } });
    }) as never;
  });

  it('apaga o evento vinculado sem avisar ninguém, limpa a consulta e tira a tarefa', async () => {
    await conectar(a, antes);
    const id = await vinculada(a, 'evt', {}, { notificacoes: JSON.stringify({ googleCalendar: { htmlLink: 'x' }, email: { ok: true } }), payload: JSON.stringify({ googleCalendar: { htmlLink: 'x' }, googleCalendarSeq: 1 }) });

    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1, adiados: 0, bloqueados: 0, completa: true });

    expect(exclusoes()).toEqual(['https://www.googleapis.com/calendar/v3/calendars/primary/events/evt?sendUpdates=none']);
    expect(await tarefa(id)).toBeUndefined();
    expect(await um(`select google_calendar_id c, google_event_id e, google_event_html_link l, google_resumo r, google_escrita_seq = google_resumo_seq as respondida, google_destinos d, google_destinos_seq = google_escrita_seq as completa, notificacoes n, payload p
      from agenda_consultas where id=$1`, [id])).toEqual({ c: null, e: null, l: null, r: { sincronizado: false, motivo: 'evento_google_cancelado' }, respondida: true, d: [], completa: true, n: { email: { ok: true } }, p: {} });
    await processador.processar();
    expect(exclusoes()).toHaveLength(1);
  });

  it('com o evento apagado, a limpeza da agenda leva a consulta', async () => {
    await conectar(a, antes);
    const id = await vinculada(a);
    const limpeza = new ProcessadorLimpezaAgenda(runtime, new ExecutorTenant(runtime), new CriptografiaDadosSensiveis());
    await limpeza.limpar(new Date());
    expect(await um('select id from agenda_consultas where id=$1', [id])).toBeDefined();
    await processador.processar();
    process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA = 'true';
    try { await expect(limpeza.limpar(new Date())).resolves.toMatchObject({ completa: true }); }
    finally { delete process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA; }
    expect(await um('select id from agenda_consultas where id=$1', [id])).toBeUndefined();
  });

  it.each([['já tinha saído (410)', { leitura: 410 }], ['está cancelado', { status: 'cancelled' }]])('evento vinculado que %s conta como apagado', async (_nome, situacao) => {
    await conectar(a, antes);
    const id = await vinculada(a, 'evt', situacao);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
    expect(await tarefa(id)).toBeUndefined();
    expect(exclusoes()).toEqual([]);
  });

  it('só apaga com o marcador da consulta, com vínculo ou sem', async () => {
    await conectar(a, antes);
    const dela = await pendente(a), deOutra = await pendente(a), cancelado = await pendente(a);
    eventos.set(idFixo(dela), { marcador: dela });
    eventos.set(idFixo(deOutra), { marcador: randomUUID() });
    eventos.set(idFixo(cancelado), { marcador: cancelado, status: 'cancelled' });
    const vinculadaDeOutra = await vinculada(a, 'evt', { marcador: randomUUID() });

    await expect(processador.processar()).resolves.toMatchObject({ apagados: 2, adiados: 2 });

    expect(exclusoes()).toEqual([`https://www.googleapis.com/calendar/v3/calendars/primary/events/${idFixo(dela)}?sendUpdates=none`]);
    expect([await tarefa(dela), await tarefa(cancelado)]).toEqual([undefined, undefined]);
    for (const id of [deOutra, vinculadaDeOutra]) expect(await tarefa(id)).toMatchObject({ estado: 'pendente', ultimo_erro: 'falha_google_calendar' });
  });

  it('fora do calendário: a ausência só vale com a lista desde a criação da consulta', async () => {
    await conectar(a, antes);
    const ausente = await pendente(a), comVinculo = await pendente(a, vinculo());
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 2 });
    expect([await tarefa(ausente), await tarefa(comVinculo)]).toEqual([undefined, undefined]);
    for (const { url } of chamadas.filter(({ url: u }) => /\/events\?/.test(u))) {
      expect(new Date(new URL(url).searchParams.get('updatedMin')!).getTime()).toBeLessThanOrEqual(Date.parse('2026-06-01T00:00:00Z'));
    }
    // Lista que não dá para ler: não prova nada.
    const semLista = await pendente(a);
    itensListados = [{ semId: true }];
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, adiados: 1 });
    expect(await tarefa(semLista)).toMatchObject({ estado: 'pendente' });
  });

  it('a mesma conta reconectada depois da consulta continua valendo como prova', async () => {
    await conectar(a, antes, new Date('2026-09-01T00:00:00Z'));
    await owner.query('update profissionais_google_conexao set refresh_token_criptografado=$1', [new CriptografiaDadosSensiveis().criptografar('token-renovado')]);
    calendarios.set('token-renovado', 'profissional@exemplo.test');
    const ausente = await pendente(a), achado = await vinculada(a);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 2, bloqueados: 0 });
    expect([await tarefa(ausente), await tarefa(achado)]).toEqual([undefined, undefined]);
  });

  it('R4-779-04: envio feito para outra conta não é procurado nem encerrado na conta de hoje', async () => {
    await conectar(a, antes);
    const outraConta = ['anterior@exemplo.test'];
    const semVinculo = await pendente(a, {}, {}, 'DELETED', outraConta), comVinculo = await vinculada(a, 'evt', {}, {}, outraConta);
    // Id igual na conta de hoje, com o marcador certo: ainda assim não foi para lá que o envio saiu.
    eventos.set(idFixo(semVinculo), { marcador: semVinculo });
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 2 });
    for (const id of [semVinculo, comVinculo]) expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conexao_trocada' });
    expect(exclusoes()).toEqual([]);
    // A mesma conexão não reabre o bloqueio: só uma mais nova que ele.
    const feitas = chamadas.length;
    await passar(48);
    await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 0, adiados: 0 });
    expect(chamadas).toHaveLength(feitas);
  });

  it.each([['com vínculo', true], ['sem vínculo', false]])('R4-779-04: envios para duas contas: apaga o que acha na de hoje e a outra fica para conferir (%s)', async (_nome, comVinculo) => {
    await conectar(a, antes);
    const contas2 = ['anterior@exemplo.test', 'profissional@exemplo.test'];
    const id = comVinculo ? await vinculada(a, 'evt', {}, {}, contas2) : await pendente(a, {}, {}, 'DELETED', contas2);
    if (!comVinculo) eventos.set(idFixo(id), { marcador: id });
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 1 });
    expect(exclusoes()).toHaveLength(1);
    expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conexao_trocada' });
    // A consulta não é dada como limpa: a limpeza da agenda continua a segurá-la. Só a agenda conferida sai da lista.
    expect((await um('select google_destinos d from agenda_consultas where id=$1', [id])).d).toEqual([marcaDestinoGoogle(id, 'anterior@exemplo.test')]);
    // Conferida a outra conta, numa rodada posterior, não falta nenhuma: encerra sozinha.
    calendarios.set('token-anterior', 'anterior@exemplo.test');
    eventos.set(comVinculo ? 'evt' : idFixo(id), { marcador: id, calendario: 'anterior@exemplo.test' });
    await owner.query('update profissionais_google_conexao set refresh_token_criptografado=$1', [new CriptografiaDadosSensiveis().criptografar('token-anterior')]);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1, bloqueados: 0 });
    expect(exclusoes()).toHaveLength(2);
    expect(await tarefa(id)).toBeUndefined();
  });

  it('R4-779-01: a agenda também sai pela lista completa dela sem o evento, e só com a reserva em mãos', async () => {
    await conectar(a, antes);
    const contas2 = ['anterior@exemplo.test', 'profissional@exemplo.test'];
    const id = await pendente(a, {}, {}, 'DELETED', contas2);
    const executor = new ExecutorTenant(runtime);
    let passos = 0;
    // 1 recompor, 2 reabrir, 3 reservar, 4 ler, 5 registrar: outra rodada tomou a tarefa antes do registro.
    const perdendo = Object.assign(Object.create(executor), { executar: async (tenant: string, operacao: (g: EntityManager) => Promise<unknown>) => {
      if (tenant === a.tenantId && (passos += 1) === 5) await owner.query('update agenda_remocoes_google set reserva=gen_random_uuid()');
      return executor.executar(tenant, operacao);
    } });
    await expect(novoProcessador(perdendo).processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 0 });
    const destinos = async () => (await um('select google_destinos d from agenda_consultas where id=$1', [id])).d;
    expect(await destinos()).toHaveLength(2);
    await passar(1);
    await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
    expect(await destinos()).toEqual([marcaDestinoGoogle(id, 'anterior@exemplo.test')]);
  });

  it('R4-779-01: sem registro de para onde foi, nem a conexão antiga nem a lista vazia provam: apaga o que acha e bloqueia', async () => {
    await conectar(a, antes);
    const ausente = await pendente(a, {}, {}, 'DELETED', null), achado = await vinculada(a, 'evt', {}, {}, null);
    const incompleta = await pendente(a, {}, {}, 'DELETED', ['desconhecida', 'profissional@exemplo.test']);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 3 });
    expect(exclusoes()).toHaveLength(1);
    for (const id of [ausente, achado, incompleta]) expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conta_desconhecida' });
  });

  it('parte da história desconhecida: apaga o que acha na conta de hoje, mesmo sem registro dela, e fica para conferir', async () => {
    await conectar(a, antes);
    const id = await pendente(a, {}, {}, 'DELETED', ['desconhecida', 'anterior@exemplo.test']);
    eventos.set(idFixo(id), { marcador: id });
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 1 });
    expect(exclusoes()).toHaveLength(1);
    expect(await tarefa(id)).toMatchObject({ ultimo_erro: 'conta_desconhecida' });
  });

  it.each([['com', true], ['sem', false]])('R4-779-09: nada foi enviado e não há vínculo: encerra sem chamar o Google (%s conexão)', async (_nome, comConexao) => {
    if (comConexao) await conectar(a, antes);
    const id = await pendente(a, {}, {}, 'DELETED', []);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1, bloqueados: 0 });
    expect(await tarefa(id)).toBeUndefined();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('ficha que não está eliminada: nada enviado também não encerra a tarefa', async () => {
    const id = await pendente(a, {}, {}, 'RETENTION_HELD', []);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'ficha_nao_eliminada' });
  });

  it('R4-779-07: escrita de uma versão que não registra destinos tira o valor de prova da lista', async () => {
    await conectar(a, antes);
    const daAntiga = { google_escrita_seq: 2, google_destinos_seq: 1 };
    const vazia = await pendente(a, daAntiga, {}, 'DELETED', []), comUma = await pendente(a, daAntiga);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 2 });
    for (const id of [vazia, comUma]) expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conta_desconhecida' });
  });

  it('R4-779-08: só apaga a versão do evento que foi conferida; mudou no meio, confere de novo depois', async () => {
    await conectar(a, antes);
    const id = await vinculada(a, 'evt', { versao: '"v1"' });
    aoExcluir = async () => { eventos.set('evt', { marcador: randomUUID(), versao: '"v2"' }); };
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, adiados: 1 });
    expect(chamadas.filter(({ metodo }) => metodo === 'DELETE')).toMatchObject([{ versao: '"v1"' }]);
    expect(eventos.get('evt')).toMatchObject({ versao: '"v2"' });
    aoExcluir = undefined;
    await passar(1);
    // Agora o evento é de outra consulta: nem tenta.
    await expect(processador.processar()).resolves.toMatchObject({ adiados: 1 });
    expect(exclusoes()).toHaveLength(1);
    expect(await tarefa(id)).toMatchObject({ estado: 'pendente', tentativas: 2 });
  });

  it('R4-779-08: evento sem versão não é apagado', async () => {
    await conectar(a, antes);
    const id = await vinculada(a, 'evt', { versao: null });
    await expect(processador.processar()).resolves.toMatchObject({ adiados: 1 });
    expect(exclusoes()).toEqual([]);
    expect(await tarefa(id)).toMatchObject({ estado: 'pendente' });
  });

  it('sem conseguir identificar a agenda de hoje, tenta de novo mais tarde sem apagar', async () => {
    await conectar(a, antes);
    calendarios.set('token-sintetico', undefined);
    const id = await vinculada(a);
    await expect(processador.processar()).resolves.toMatchObject({ adiados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'pendente', ultimo_erro: 'falha_google_calendar' });
    expect(exclusoes()).toEqual([]);
  });

  it('R4-779-01: sem credencial, nada sai da fila, nem com escrita sem resposta de uma agenda compartilhada já retirada', async () => {
    const emVoo = await pendente(a, { google_escrita_seq: 1, google_resumo_seq: 0, google_resumo: null });
    const legada = await pendente(a, { google_escrita_seq: 0, google_resumo_seq: 0, google_resumo: null }, {}, 'DELETED', null);
    const comVinculo = await vinculada(a);
    const incerta = await pendente(a, { google_resumo_seq: 1, google_resumo: JSON.stringify({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO }) });
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 4 });
    for (const id of [emVoo, legada, comVinculo, incerta]) expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'sem_conexao' });
    expect(await um('select google_resumo r, google_escrita_seq::int n from agenda_consultas where id=$1', [emVoo])).toEqual({ r: null, n: 1 });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  describe('R4-798-16: vínculo na agenda compartilhada e cópia sem resposta na conta pessoal', () => {
    const compartilhada = 'clinica@exemplo.test', pessoal = 'profissional@exemplo.test';
    const comCopia = async (destinos: string[]) => {
      await conectar(a, antes);
      const id = await vinculada(a, 'evt', { calendario: compartilhada }, { google_calendar_id: compartilhada }, destinos);
      eventos.set(idFixo(id), { marcador: id, calendario: pessoal });
      return id;
    };
    const destinosDe = async (id: string) => (await um('select google_destinos d from agenda_consultas where id=$1', [id])).d;

    it('resolvida a compartilhada, a conta pessoal apaga a dela e encerra', async () => {
      const id = await comCopia([pessoal]);
      await expect(processador.processar()).resolves.toMatchObject({ apagados: 1, bloqueados: 0 });
      expect(exclusoes()).toEqual([`https://www.googleapis.com/calendar/v3/calendars/primary/events/${idFixo(id)}?sendUpdates=none`]);
      expect(await tarefa(id)).toBeUndefined();
    });

    it('sem alcançar a compartilhada: apaga a dela, e a outra fica para conferir', async () => {
      const id = await comCopia([pessoal, compartilhada]);
      await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 1 });
      expect(exclusoes()).toHaveLength(1);
      expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conexao_trocada' });
      expect(await destinosDe(id)).toEqual([marcaDestinoGoogle(id, compartilhada)]);
    });

    it('alcançando as duas: uma por tentativa, sem bloquear', async () => {
      const id = await comCopia([pessoal, compartilhada]);
      compartilhadasComEle.add(compartilhada);
      await expect(processador.processar()).resolves.toMatchObject({ adiados: 1, bloqueados: 0 });
      expect(await destinosDe(id)).toEqual([marcaDestinoGoogle(id, pessoal)]);
      await passar(1);
      await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
      expect(exclusoes()).toHaveLength(2);
      expect(await tarefa(id)).toBeUndefined();
    });

    it.each([
      ['sem permissão para apagar', { exclusao: 403, motivo: 'requiredAccessLevel' }],
      ['com o Google fora do ar', { exclusao: 503 }]
    ])('a compartilhada recusa, %s: a cópia pessoal é apagada mesmo assim (R4-798-21)', async (_nome, recusa) => {
      const id = await comCopia([pessoal, compartilhada]);
      compartilhadasComEle.add(compartilhada);
      eventos.set('evt', { marcador: id, calendario: compartilhada, ...recusa });
      await expect(processador.processar()).resolves.toMatchObject({ adiados: 1, bloqueados: 0 });
      expect(eventos.get(idFixo(id))).toMatchObject({ exclusao: 410 });
      expect(await destinosDe(id)).toEqual([marcaDestinoGoogle(id, compartilhada)]);
    });

    it('só falta a compartilhada, e esta conta não pode apagar nela: pede a conta certa, e a agenda continua na lista (R4-798-21)', async () => {
      const id = await comCopia([compartilhada]);
      compartilhadasComEle.add(compartilhada);
      const recusada = { marcador: id, calendario: compartilhada, exclusao: 403 };
      eventos.set('evt', { ...recusada, motivo: 'rateLimitExceeded' });
      await expect(processador.processar()).resolves.toMatchObject({ adiados: 1, bloqueados: 0 });
      eventos.set('evt', { ...recusada, motivo: 'forbidden' });
      await passar(1);
      const { n: antesDeVer } = await um('select google_visto_ativo::text n from agenda_consultas where id=$1', [id]);
      await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
      expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conexao_trocada' });
      // Foi vista ativa: a prova de outra conferência, começada antes, não a tira da lista.
      await new ExecutorTenant(runtime).executar(a.tenantId, (g) => tirarDestinoGoogle(g, a.tenantId, id, marcaDestinoGoogle(id, compartilhada), antesDeVer));
      expect(await destinosDe(id)).toEqual([marcaDestinoGoogle(id, compartilhada)]);
    });

    it.each([
      ['requiredAccessLevel', { bloqueados: 1 }, { estado: 'bloqueada', ultimo_erro: 'conexao_trocada' }],
      ['rateLimitExceeded', { adiados: 1 }, { estado: 'pendente', ultimo_erro: 'falha_google_calendar' }]
    ])('a conta é recusada até para dizer qual é a agenda configurada, com %s (R4-798-25)', async (motivo, contagem, esperada) => {
      const id = await comCopia([pessoal, compartilhada]);
      calendarios.set('token-sintetico', undefined);
      motivoDaAgenda = motivo;
      await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 0, adiados: 0, ...contagem });
      expect(exclusoes()).toEqual([]);
      expect(await tarefa(id)).toMatchObject(esperada);
      expect(await destinosDe(id)).toHaveLength(2);
    });

    it('apagada a compartilhada, e a pessoal recusada: falta outra conta, e não outra tentativa (R4-798-25)', async () => {
      const id = await comCopia([pessoal, compartilhada]);
      compartilhadasComEle.add(compartilhada);
      calendarios.set('token-sintetico', undefined);
      motivoDaAgenda = 'forbidden';
      await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1, adiados: 0 });
      expect(exclusoes()).toHaveLength(1);
      expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conexao_trocada' });
      expect(await destinosDe(id)).toEqual([marcaDestinoGoogle(id, pessoal)]);
    });

    it('as duas recusam: cada uma foi vista ativa, e a prova de outra conferência já em curso não tira nenhuma da lista (R4-798-21)', async () => {
      const id = await comCopia([pessoal, compartilhada]);
      compartilhadasComEle.add(compartilhada);
      eventos.set('evt', { marcador: id, calendario: compartilhada, exclusao: 503 });
      eventos.set(idFixo(id), { marcador: id, calendario: pessoal, exclusao: 403, motivo: 'forbidden' });
      const numeros: string[] = [];
      aoExcluir = async () => { numeros.push((await um('select coalesce(google_visto_ativo, 0)::text n from agenda_consultas where id=$1', [id])).n); };
      await expect(processador.processar()).resolves.toMatchObject({ adiados: 1, bloqueados: 0 });
      expect(numeros).toHaveLength(2);
      for (const [i, nome] of [compartilhada, pessoal].entries()) {
        await new ExecutorTenant(runtime).executar(a.tenantId, (g) => tirarDestinoGoogle(g, a.tenantId, id, marcaDestinoGoogle(id, nome), numeros[i]));
      }
      expect(await destinosDe(id)).toHaveLength(2);
    });

    it('uma agenda só, sem permissão para apagar: fica registrada como vista ativa (R4-798-21)', async () => {
      await conectar(a, antes);
      const id = await vinculada(a, 'evt', { calendario: pessoal, exclusao: 403, motivo: 'forbidden' }, { google_calendar_id: 'primary' }, [pessoal]);
      const { n } = await um('select coalesce(google_visto_ativo, 0)::text n from agenda_consultas where id=$1', [id]);
      await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
      await new ExecutorTenant(runtime).executar(a.tenantId, (g) => tirarDestinoGoogle(g, a.tenantId, id, marcaDestinoGoogle(id, pessoal), n));
      expect(await destinosDe(id)).toEqual([marcaDestinoGoogle(id, pessoal)]);
    });

    it('a agenda recusada já está registrada como vista quando a seguinte é conferida (R4-798-21)', async () => {
      const id = await comCopia([pessoal, compartilhada]);
      compartilhadasComEle.add(compartilhada);
      eventos.set('evt', { marcador: id, calendario: compartilhada, exclusao: 403, motivo: 'forbidden' });
      eventos.set(idFixo(id), { marcador: id, calendario: pessoal, exclusao: 503 });
      const numeros: string[] = [];
      aoExcluir = async () => {
        numeros.push((await um('select coalesce(google_visto_ativo, 0)::text n from agenda_consultas where id=$1', [id])).n);
        if (numeros.length === 2) await new ExecutorTenant(runtime).executar(a.tenantId, (g) => tirarDestinoGoogle(g, a.tenantId, id, marcaDestinoGoogle(id, compartilhada), numeros[0]));
      };
      await expect(processador.processar()).resolves.toMatchObject({ adiados: 1, bloqueados: 0 });
      expect(numeros).toHaveLength(2);
      expect(await destinosDe(id)).toHaveLength(2);
    });

    it('sem conseguir saber se alcança a outra: tenta de novo, e o que foi apagado já vale', async () => {
      const id = await comCopia([pessoal, compartilhada]);
      compartilhadasComEle.add(compartilhada);
      aoExcluir = async () => { calendarios.set('token-sintetico', undefined); };
      await expect(processador.processar()).resolves.toMatchObject({ adiados: 1, bloqueados: 0 });
      expect(await destinosDe(id)).toEqual([marcaDestinoGoogle(id, pessoal)]);
    });

    it('nenhuma das duas recebeu envio desta conta: pede a conta certa, sem apagar nada', async () => {
      const id = await comCopia(['anterior@exemplo.test']);
      await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
      expect(exclusoes()).toEqual([]);
      expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conexao_trocada' });
    });
  });

  it('agenda compartilhada em uso: vale a mesma prova; envio de origem desconhecida fica bloqueado', async () => {
    const daClinica = ['clinica@exemplo.test'];
    const achado = await vinculada(a, 'evt', {}, {}, daClinica), ausente = await pendente(a, {}, {}, 'DELETED', daClinica), antiga = await pendente(a, {}, {}, 'DELETED', null);
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'compartilhado';
    try { await expect(processador.processar()).resolves.toMatchObject({ apagados: 2, bloqueados: 1 }); }
    finally { delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN; }
    expect([await tarefa(achado), await tarefa(ausente)]).toEqual([undefined, undefined]);
    expect(await tarefa(antiga)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conta_desconhecida' });
  });

  it('R4-779-05: agenda compartilhada configurada ou trocada depois do bloqueio reabre a tarefa; a mesma, não', async () => {
    const daClinica = ['clinica@exemplo.test'];
    const semConexao = await vinculada(a, 'evt', {}, {}, daClinica);
    calendarios.set('compartilhado-errado', 'outra@exemplo.test');
    try {
      await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
      expect(await tarefa(semConexao)).toMatchObject({ ultimo_erro: 'sem_conexao' });
      process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'compartilhado-errado';
      await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
      expect(await tarefa(semConexao)).toMatchObject({ ultimo_erro: 'conexao_trocada' });
      await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 0, adiados: 0 });
      // O profissional desconectou a agenda própria: a compartilhada não vale para ele.
      const desconectada = await vinculada(b, 'evt-b', {}, {}, daClinica);
      await conectar(b, antes, antes, horas(-100));
      await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
      process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'compartilhado';
      await expect(processador.processar()).resolves.toMatchObject({ apagados: 1, bloqueados: 0 });
      expect(await tarefa(semConexao)).toBeUndefined();
      expect(await tarefa(desconectada)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'google_desconectado' });
    } finally { delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN; }
  });

  it('R4-779-02: a conta trocada durante a rodada não serve de prova sobre a anterior, nem com o mesmo calendário', async () => {
    await conectar(a, antes);
    const id = await pendente(a);
    calendarios.set('token-da-conta-nova', 'nova@exemplo.test');
    // As duas contas usam o nome `primary`; só a antiga tem o evento.
    eventos.set(idFixo(id), { marcador: id, calendario: 'profissional@exemplo.test' });
    let trocas = 0;
    const executor = new ExecutorTenant(runtime);
    const trocando = Object.assign(Object.create(executor), { executar: async (tenant: string, operacao: (g: EntityManager) => Promise<unknown>) => {
      let leuConexao = false;
      const resultado = await executor.executar(tenant, (g) => operacao(new Proxy(g, { get: (alvo, nome) => {
        if (nome !== 'getRepository') return Reflect.get(alvo, nome);
        return (tabela: { name?: string }) => { leuConexao ||= tabela.name === 'ProfissionalGoogleConexaoOrm'; return alvo.getRepository(tabela as never); };
      } })));
      if (leuConexao && (trocas += 1) === 1) {
        await owner.query('update profissionais_google_conexao set refresh_token_criptografado=$1, conectado_em=$2', [new CriptografiaDadosSensiveis().criptografar('token-da-conta-nova'), horas(-24)]);
      }
      return resultado;
    } });
    await novoProcessador(trocando).processar();
    expect(trocas).toBeGreaterThan(0);
    // Ou apagou na conta antiga, ou a tarefa continua: nunca some com o evento lá.
    expect(eventos.get(idFixo(id))?.exclusao === 410 || Boolean(await tarefa(id))).toBe(true);
    expect(contas.size).toBe(1);
  });

  it('consulta sem profissional não usa a conexão de ninguém', async () => {
    await conectar(a, antes);
    const id = await vinculada(a, 'evt', {}, { profissional_id: null });
    await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'sem_conexao' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('servidor sem a configuração do Google, ou token que não decifra: tenta de novo mais tarde', async () => {
    await conectar(a, antes);
    const id = await vinculada(a);
    delete process.env.GOOGLE_CALENDAR_CLIENT_ID;
    try { await expect(processador.processar()).resolves.toMatchObject({ adiados: 1, completa: true }); }
    finally { process.env.GOOGLE_CALENDAR_CLIENT_ID = 'cliente-sintetico'; }
    await owner.query('update profissionais_google_conexao set refresh_token_criptografado=$1', [bytes('ilegivel')]);
    await passar(1);
    await expect(processador.processar()).resolves.toMatchObject({ adiados: 1, completa: true });
    expect(await tarefa(id)).toMatchObject({ estado: 'pendente', tentativas: 2, ultimo_erro: 'falha_google_calendar' });
  });

  it('desconectado: bloqueia sem chamar o Google; ao reconectar, volta sozinha e apaga', async () => {
    await conectar(a, antes, antes, horas(-100));
    const id = await vinculada(a), semVinculo = await pendente(a);
    await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 2 });
    expect(await tarefa(semVinculo)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'google_desconectado' });
    await passar(2);
    // Desconectada não é uma conexão nova: a tarefa continua parada, sem recomeçar a cada rodada.
    await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 0, adiados: 0 });
    expect(await um('select conexao_vista v from agenda_remocoes_google where consulta_id=$1', [semVinculo])).toEqual({ v: null });
    expect(global.fetch).not.toHaveBeenCalled();
    await owner.query(`update profissionais_google_conexao set desconectado_em=null, conectado_em=$1`, [horas(-1)]);
    await processador.processar();
    expect(await tarefa(id)).toBeUndefined();
    expect(exclusoes()).toHaveLength(1);
  });

  it.each([['sem conexão', null], ['desconectada', horas(-100)]] as const)('R4-779-05: reconexão durante a rodada reabre a tarefa, com qualquer relógio (%s)', async (_nome, desconectado) => {
    if (desconectado) await conectar(a, antes, antes, desconectado);
    const id = await vinculada(a);
    const executor = new ExecutorTenant(runtime);
    let passos = 0;
    const reconectando = Object.assign(Object.create(executor), { executar: async (tenant: string, operacao: (g: EntityManager) => Promise<unknown>) => {
      // 1 recompor a fila, 2 reabrir, 3 reservar, 4 ler a consulta e a conexão, 5 registrar: a reconexão entra entre a 4 e a 5, com o relógio do servidor atrasado.
      if (tenant === a.tenantId && (passos += 1) === 5) {
        await owner.query('delete from profissionais_google_conexao');
        await conectar(a, horas(-50));
      }
      return executor.executar(tenant, operacao);
    } });
    await expect(novoProcessador(reconectando).processar()).resolves.toMatchObject({ bloqueados: 1 });
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
    expect(await tarefa(id)).toBeUndefined();
  });

  it('R4-779-05: reconexão gravada com o mesmo horário também reabre; a mesma credencial, não', async () => {
    await conectar(a, antes);
    calendarios.set('token-da-conta-certa', 'certa@exemplo.test');
    const id = await vinculada(a, 'evt', {}, {}, ['certa@exemplo.test']);
    await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
    const bloqueio = async () => (await um('select bloqueio from agenda_remocoes_google where consulta_id=$1', [id]))?.bloqueio;
    const primeiro = await bloqueio();
    expect(primeiro).toEqual(expect.any(String));
    // A sincronização grava na conexão a cada rodada, sem trocar a credencial.
    await owner.query(`update profissionais_google_conexao set ultimo_sync_token='x', conectado_em=$1, atualizado_em=now()`, [horas(-1)]);
    await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 0 });
    expect(await bloqueio()).toBe(primeiro);
    // Callback concorrente, com o mesmo `conectado_em`: outra cifra do mesmo acesso já conta como reconexão.
    await owner.query('update profissionais_google_conexao set refresh_token_criptografado=$1', [new CriptografiaDadosSensiveis().criptografar('token-sintetico')]);
    await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
    const segundo = await bloqueio();
    expect(segundo).toEqual(expect.any(String));
    expect(segundo).not.toBe(primeiro);
    await owner.query('update profissionais_google_conexao set refresh_token_criptografado=$1', [new CriptografiaDadosSensiveis().criptografar('token-da-conta-certa')]);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
    expect(await tarefa(id)).toBeUndefined();
  });

  describe('R4-779-07: ficha eliminada com evento possível e fora da fila', () => {
    const semTarefa = async (c: Clinica, extra: Record<string, unknown>, status?: string, destinos?: string[] | null) => {
      const id = await pendente(c, extra, {}, status, destinos);
      await owner.query('delete from agenda_remocoes_google where consulta_id=$1', [id]);
      return id;
    };

    it('entra na fila em qualquer situação, até a concluída, e espera como as outras', async () => {
      await conectar(a, antes);
      const concluida = await semTarefa(a, { ...vinculo('evt-1'), status: 'concluida' });
      const incompleta = await semTarefa(a, { status: 'concluida', google_escritas_respondidas: true, google_resumo_seq: 1, google_resumo: JSON.stringify({ sincronizado: false, motivo: 'evento_google_cancelado' }) }, 'DELETED', null);
      const deB = await semTarefa(b, vinculo('evt-3'));
      for (const [evento, marcador] of [['evt-1', concluida], ['evt-3', deB]]) eventos.set(evento, { marcador });
      const fora = [await semTarefa(a, vinculo('evt-4'), 'RETENTION_HELD'), await semTarefa(a, vinculo('evt-5'), 'DELETION_PENDING'), await semTarefa(a, {}, 'DELETED', [])];

      await expect(processador.processar()).resolves.toMatchObject({ recompostas: 3, apagados: 0, bloqueados: 0, completa: true });
      expect(chamadas).toEqual([]);
      expect(await owner.query('select tenant_id t, consulta_id c, estado, tentativas from agenda_remocoes_google order by 2')).toEqual(
        [[a, concluida], [a, incompleta], [b, deB]].map(([c, id]) => ({ t: (c as Clinica).tenantId, c: id, estado: 'pendente', tentativas: 0 })).sort((x, y) => (x.c as string).localeCompare(y.c as string)));
      for (const id of fora) expect(await tarefa(id)).toBeUndefined();

      await passar(1);
      await expect(processador.processar()).resolves.toMatchObject({ recompostas: 0, apagados: 1, bloqueados: 2 });
      expect(await tarefa(concluida)).toBeUndefined();
      // O que saiu da fila não volta.
      await expect(processador.processar()).resolves.toMatchObject({ recompostas: 0 });
    });

    it('ficha em uso fica para a próxima rodada, sem prender as tarefas das outras', async () => {
      await conectar(a, antes);
      const presa = await semTarefa(a, vinculo('evt-1')), outra = await vinculada(a, 'evt-2');
      await owner.transaction(async (g: EntityManager) => {
        await g.query('select 1 from pacientes where id = (select paciente_id from agenda_consultas where id=$1) for update', [presa]);
        await expect(processador.processar()).resolves.toMatchObject({ recompostas: 0, comErro: 1, apagados: 1, completa: false });
      });
      expect(await tarefa(outra)).toBeUndefined();
      await expect(processador.processar()).resolves.toMatchObject({ recompostas: 1, completa: true });
    }, 20_000);

    it('mais fichas que um lote: a rodada passa por todas, mesmo com o primeiro lote inteiro falhando', async () => {
      const fichas = (await owner.query(`insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado,status_ciclo_vida)
        select $1,$2,$3,'DELETED' from generate_series(1,405) returning id`, [a.tenantId, a.profissionalId, bytes('paciente-sintetico')])).map(({ id }: { id: string }) => id).sort();
      await owner.query(`insert into agenda_consultas(tenant_id,paciente_id,profissional_id,titulo,inicio_em,fim_em,status,google_escrita_seq,google_destinos,google_destinos_seq)
        select $1, p, $2, 'Consulta sintetica', '2026-07-01'::timestamptz + n * interval '1 hour', '2026-07-01'::timestamptz + n * interval '1 hour' + interval '30 minutes', 'falta', 1, '{x}', 1
        from unnest($3::uuid[]) with ordinality as f(p, n)`, [a.tenantId, a.profissionalId, fichas]);
      await owner.query(`create function recusar_lote() returns trigger language plpgsql as $f$ begin
        if (select paciente_id from agenda_consultas where id = new.consulta_id) <= '${fichas[199]}' then raise exception 'recusada'; end if; return new; end $f$;
        create trigger recusar_lote before insert on agenda_remocoes_google for each row execute function recusar_lote()`);
      try { await expect(processador.processar()).resolves.toMatchObject({ recompostas: 205, comErro: 200, completa: false }); }
      finally { await owner.query('drop trigger recusar_lote on agenda_remocoes_google; drop function recusar_lote()'); }
      await expect(processador.processar()).resolves.toMatchObject({ recompostas: 200, completa: true });
    }, 60_000);
  });

  it('falha temporária espera cada vez mais, a partir da resposta; depois da oitava, fica bloqueada', async () => {
    await conectar(a, antes);
    const id = await vinculada(a, 'evt', { exclusao: 503 });
    const espera = async () => (await um('select extract(epoch from proxima_tentativa_em - clock_timestamp()) / 3600 as h from agenda_remocoes_google where consulta_id=$1', [id])).h;
    const esperas = [1, 4, 16, 24, 24, 24, 24];
    for (let i = 1; i <= 7; i += 1) {
      await expect(processador.processar()).resolves.toMatchObject({ adiados: 1 });
      expect(await tarefa(id)).toMatchObject({ estado: 'pendente', tentativas: i, ultimo_erro: 'falha_google_calendar' });
      expect(Number(await espera())).toBeCloseTo(esperas[i - 1], 1);
      // Antes da hora, nada acontece.
      await passar(esperas[i - 1] - 0.02);
      await processador.processar();
      expect(exclusoes()).toHaveLength(i);
      await passar(0.02);
    }
    await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', tentativas: 8 });
  });

  it('acesso revogado no Google é falha, sem apagar nem gravar o texto do provedor em lugar nenhum', async () => {
    const logs: string[] = [];
    const espioes = (['log', 'error', 'warn'] as const).map((nivel) => jest.spyOn(Logger.prototype, nivel).mockImplementation((...m: unknown[]) => { logs.push(m.join(' ')); }));
    try {
      await conectar(a, antes);
      const id = await vinculada(a, 'evt', { exclusao: 503 }), outro = await vinculada(a, 'evt2', { exclusao: 403 });
      await processador.processar();
      tokenRecusado = true;
      await passar(30);
      await processador.processar();
      const cru = JSON.stringify(await owner.query('select t.*, c.google_destinos from agenda_remocoes_google t join agenda_consultas c on c.id = t.consulta_id'));
      for (const texto of [cru, logs.join('\n')]) for (const vazou of ['Ana', 'exemplo.test', 'token-sintetico', 'evt']) expect(texto).not.toContain(vazou);
      expect(logs.length).toBeGreaterThan(0);
      for (const consulta of [id, outro]) expect(logs.join('\n')).not.toContain(consulta);
    } finally { espioes.forEach((e) => e.mockRestore()); }
  });

  it('espera 10 minutos depois da eliminação: uma criação em voo ainda pode chegar ao Google', async () => {
    await conectar(a, antes);
    const id = await pendente(a, {}, { criado_em: horas(0), proxima_tentativa_em: horas(0) });
    await passar(9 / 60);
    await processador.processar();
    expect(chamadas).toEqual([]);
    eventos.set(idFixo(id), { marcador: id });
    await passar(1 / 60);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
  });

  it('R4-779-06: envio que ficou sem resposta: não achar só encerra um dia depois da eliminação', async () => {
    await conectar(a, antes);
    const recente = { criado_em: horas(-1), proxima_tentativa_em: horas(-1) };
    const incerto = { google_resumo_seq: 1, google_resumo: JSON.stringify({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO }) };
    const respondido = { google_resumo_seq: 1, google_resumo: JSON.stringify({ sincronizado: false, motivo: 'falha_google_calendar' }), google_escritas_respondidas: true };
    // Uma escrita ficou sem resposta e a seguinte, que falhou antes do envio, deixou os números iguais.
    const encoberta = await pendente(a, { ...respondido, google_escritas_respondidas: false }, recente);
    const emVoo = await pendente(a, { google_escritas_respondidas: true }, recente), incerta = await pendente(a, incerto, recente), respondida = await pendente(a, respondido, recente);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1, adiados: 3 });
    expect(await tarefa(respondida)).toBeUndefined();
    // O POST atrasado chega depois da primeira busca: ainda há tarefa para apagar o evento.
    eventos.set(idFixo(emVoo), { marcador: emVoo });
    await passar(1);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1, adiados: 2 });
    expect(exclusoes()).toHaveLength(1);
    await passar(24);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 2 });
    expect([await tarefa(incerta), await tarefa(encoberta)]).toEqual([undefined, undefined]);
  });

  it('ficha que não está eliminada nunca perde evento', async () => {
    await conectar(a, antes);
    const id = await pendente(a, vinculo(), {}, 'RETENTION_HELD');
    eventos.set('evt', { marcador: id });
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'ficha_nao_eliminada' });
    expect(chamadas).toEqual([]);
  });

  it('dois processos ao mesmo tempo apagam uma vez só', async () => {
    await conectar(a, antes);
    await vinculada(a);
    const resultados = await Promise.all([novoProcessador().processar(), novoProcessador().processar()]);
    expect(exclusoes()).toHaveLength(1);
    expect(resultados.reduce((soma, r) => soma + r.apagados, 0)).toBe(1);
  });

  it('tarefa que outro processo está reservando é pulada, sem esperar por ela', async () => {
    await conectar(a, antes);
    const id = await vinculada(a);
    let rodada: Promise<unknown> | undefined;
    await owner.transaction(async (g: EntityManager) => {
      await g.query(`update agenda_remocoes_google set tentativas=1, proxima_tentativa_em=$2 where consulta_id=$1`, [id, horas(0.5)]);
      rodada = processador.processar();
      await new Promise((r) => setTimeout(r, 400));
    });
    await expect(rodada).resolves.toMatchObject({ apagados: 0, completa: true });
    expect(exclusoes()).toEqual([]);
  });

  it('R4-779-05: a reserva vale 30 minutos a partir dela, mesmo numa rodada que começou há mais tempo', async () => {
    await conectar(a, antes);
    const primeira = await vinculada(a, 'evt'), segunda = await vinculada(a, 'evt2');
    await owner.query('update agenda_remocoes_google set proxima_tentativa_em=$2 where consulta_id=$1', [primeira, horas(-49)]);
    const relogio = jest.spyOn(Date, 'now');
    aoExcluir = async () => {
      // A primeira levou 40 minutos no relógio do servidor; na segunda, outra instância tenta retomar a tarefa.
      if (exclusoes().length === 1) { relogio.mockReturnValue(new Date().getTime() + 40 * 60_000); return; }
      const minutos = await um('select extract(epoch from proxima_tentativa_em - clock_timestamp()) / 60 as m from agenda_remocoes_google where consulta_id=$1', [segunda]);
      expect(Number(minutos.m)).toBeGreaterThan(29);
      expect(Number(minutos.m)).toBeLessThanOrEqual(30);
      aoExcluir = undefined;
      await expect(novoProcessador().processar()).resolves.toMatchObject({ apagados: 0, adiados: 0 });
    };
    try { await expect(processador.processar()).resolves.toMatchObject({ apagados: 2, completa: true }); }
    finally { relogio.mockRestore(); }
    expect(exclusoes()).toHaveLength(2);
  });

  it.each([['sucesso', {}], ['falha', { exclusao: 503 }]] as const)(
    'R4-779-03: quem perdeu a reserva não grava nem conta a resposta atrasada (%s)', async (_nome, evento) => {
      await conectar(a, antes);
      const id = await vinculada(a, 'evt', evento);
      aoExcluir = async () => {
        aoExcluir = undefined;
        // Trinta minutos depois, com a conta desconectada, outra instância retoma a tarefa e a bloqueia.
        await owner.query('update profissionais_google_conexao set desconectado_em=now()');
        await passar(0.5);
        await expect(novoProcessador().processar()).resolves.toMatchObject({ bloqueados: 1 });
      };
      await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, adiados: 0, bloqueados: 0, completa: true });
      expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', tentativas: 2, ultimo_erro: 'google_desconectado' });
      expect(await um('select google_event_id e from agenda_consultas where id=$1', [id])).toEqual({ e: 'evt' });
    });

  it('R4-779-03: reabrir a tarefa zera as tentativas, mas não devolve a vez a uma resposta antiga', async () => {
    await conectar(a, antes);
    const id = await vinculada(a, 'evt', { exclusao: 503 });
    let chegou!: () => void, responder!: () => void;
    const chamou = new Promise<void>((r) => { chegou = r; }), resposta1 = new Promise<void>((r) => { responder = r; });
    aoExcluir = async () => { chegou(); await resposta1; };
    const primeira = processador.processar();
    await chamou;
    aoExcluir = undefined;
    // Desconectou, outra instância bloqueou, reconectou: a tarefa recomeça, com o mesmo número de tentativa da primeira.
    await owner.query('update profissionais_google_conexao set desconectado_em=now()');
    await passar(0.5);
    await novoProcessador().processar();
    await passar(1);
    await owner.query('update profissionais_google_conexao set desconectado_em=null, conectado_em=$1', [horas(-0.5)]);
    aoExcluir = async () => {
      aoExcluir = undefined;
      const reservada = await tarefa(id);
      expect(reservada).toMatchObject({ estado: 'pendente', tentativas: 1 });
      responder();
      await expect(primeira).resolves.toMatchObject({ apagados: 0, adiados: 0, bloqueados: 0 });
      expect(await tarefa(id)).toEqual(reservada);
    };
    await expect(novoProcessador().processar()).resolves.toMatchObject({ adiados: 1 });
    expect(await tarefa(id)).toMatchObject({ estado: 'pendente', tentativas: 1 });
  });

  it('queda depois do Google responder: a tarefa volta em 30 minutos e termina', async () => {
    await conectar(a, antes);
    const id = await vinculada(a);
    await owner.query(`create function cair() returns trigger language plpgsql as $$ begin raise exception 'queda sintetica'; end; $$;
      create trigger cair before delete on agenda_remocoes_google for each row execute function cair()`);
    try { await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, completa: false }); }
    finally { await owner.query('drop trigger cair on agenda_remocoes_google; drop function cair()'); }
    expect(await um('select google_event_id e from agenda_consultas where id=$1', [id])).toEqual({ e: 'evt' });
    await passar(29 / 60);
    await processador.processar();
    expect(await tarefa(id)).toMatchObject({ estado: 'pendente', tentativas: 1 });
    await passar(1 / 60);
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
    expect(exclusoes()).toHaveLength(1);
    expect(await tarefa(id)).toBeUndefined();
  });

  it('a chamada ao Google acontece sem transação aberta sobre a consulta', async () => {
    await conectar(a, antes);
    const id = await vinculada(a);
    aoExcluir = async () => {
      await owner.transaction(async (g: EntityManager) => {
        await g.query('select 1 from agenda_consultas where id=$1 for update nowait', [id]);
        await g.query('select 1 from agenda_remocoes_google where consulta_id=$1 for update nowait', [id]);
      });
    };
    await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
  });

  it('cada clínica usa a própria conexão, e a falha de uma não para a outra', async () => {
    await conectar(a, antes);
    await conectar(b, antes);
    const daA = await vinculada(a, 'evt-a', { exclusao: 500 }), daB = await vinculada(b, 'evt-b');
    await expect(processador.processar()).resolves.toMatchObject({ clinicas: 2, apagados: 1, adiados: 1 });
    expect(await tarefa(daB)).toBeUndefined();
    expect(await tarefa(daA)).toMatchObject({ estado: 'pendente' });
  });

  describe('fatia 3c: eventos que o OctaClin não conseguiu apagar', () => {
    const desde = horas(-2);
    const bloqueada = (erro: string) => ({ estado: 'bloqueada', ultimo_erro: erro, tentativas: 1, atualizado_em: desde, bloqueio: randomUUID() });
    const central = () => new ServicoRemocoesGoogleBloqueadas(new ExecutorTenant(runtime), new CriptografiaDadosSensiveis());
    const autor = { usuarioId: '' };
    const idTarefa = async (consultaId: string) => (await um('select id from agenda_remocoes_google where consulta_id=$1', [consultaId]))?.id as string;
    /** Encerra o bloqueio que está na tarefa agora, como quem acabou de ler a lista. */
    const encerrar = async (consultaId: string, usuarioId = autor.usuarioId, tenantId = a.tenantId) => {
      const { id, versao } = await um('select id, coalesce(bloqueio, gen_random_uuid()) versao from agenda_remocoes_google where consulta_id=$1', [consultaId]);
      return central().encerrar(tenantId, id, versao, usuarioId);
    };
    const trilha = (consultaId: string) => owner.query(`select tenant_id, usuario_id, recurso_tipo, metadados from user_action_logs where acao='operacoes.google_evento_eliminado.encerrar' and recurso_id=$1`, [consultaId]);

    beforeAll(async () => {
      autor.usuarioId = (await um('select usuario_id from profissionais where id=$1', [a.profissionalId])).usuario_id;
      await owner.query('update profissionais set nome_criptografado=$2 where id=$1', [a.profissionalId, new CriptografiaDadosSensiveis().criptografar('Dra. Sintetica')]);
    });

    it('lista só as bloqueadas da própria clínica, por profissional e data, sem nada do paciente nem do evento', async () => {
      const tarde = await pendente(a, { ...vinculo('evt-secreto'), titulo: 'Consulta de Ana', inicio_em: new Date('2026-07-02T15:00:00Z'), fim_em: new Date('2026-07-02T16:00:00Z') }, bloqueada('falha_google_calendar'));
      const cedo = await pendente(a, { timezone: 'America/Manaus', inicio_em: new Date('2026-07-01T15:00:00Z'), fim_em: new Date('2026-07-01T16:00:00Z') }, bloqueada('conexao_trocada'));
      const semProfissional = await pendente(a, { profissional_id: null }, bloqueada('google_desconectado'));
      await pendente(a);
      await pendente(b, {}, bloqueada('google_desconectado'));

      const lista = await central().listar(a.tenantId, autor.usuarioId);

      expect(lista).toMatchObject({ aguardando: 1, total: 3, depoisDe: null, proxima: null });
      const comum = { versao: expect.stringMatching(/^[0-9a-f-]{36}$/), bloqueadoEm: desde.toISOString(), podeEncerrar: true, conferirDepoisDe: expect.any(String) };
      expect(lista.itens.filter(({ profissional }) => profissional)).toEqual([
        { ...comum, id: await idTarefa(cedo), fuso: 'America/Manaus', motivo: 'conexao_trocada', profissional: 'Dra. Sintetica', consultaInicioEm: '2026-07-01T15:00:00.000Z', consultaFimEm: '2026-07-01T16:00:00.000Z' },
        { ...comum, id: await idTarefa(tarde), fuso: 'America/Sao_Paulo', motivo: 'falha_google_calendar', profissional: 'Dra. Sintetica', consultaInicioEm: '2026-07-02T15:00:00.000Z', consultaFimEm: '2026-07-02T16:00:00.000Z' }
      ]);
      expect(lista.itens.find(({ profissional }) => !profissional)).toMatchObject({ id: await idTarefa(semProfissional), profissional: null, motivo: 'google_desconectado' });
      const cru = JSON.stringify(lista), pacientes = await owner.query('select paciente_id, id from agenda_consultas');
      for (const vazou of ['Ana', 'evt-secreto', 'calendar.google', ...pacientes.flatMap((c: { paciente_id: string; id: string }) => [c.paciente_id, c.id])]) expect(cru).not.toContain(vazou);
    });

    it('nome do profissional ilegível não derruba a lista', async () => {
      await pendente(b, {}, bloqueada('google_desconectado'));
      await expect(central().listar(b.tenantId, autor.usuarioId)).resolves.toMatchObject({ total: 1, itens: [{ profissional: null }] });
    });

    /** Mais bloqueadas iguais à da consulta `id`, para encher páginas. */
    const encher = (id: string, quantas: number) => owner.query(`with novas as (insert into agenda_consultas(tenant_id,paciente_id,profissional_id,titulo,inicio_em,fim_em,status)
        select tenant_id,paciente_id,profissional_id,titulo,inicio_em,fim_em,status from agenda_consultas, generate_series(1,$3::int) n where id=$1 returning id)
      insert into agenda_remocoes_google(tenant_id,consulta_id,estado,ultimo_erro,bloqueio,criado_em) select $2, id, 'bloqueada', 'google_desconectado', gen_random_uuid(), now() - interval '2 days' from novas`, [id, a.tenantId, quantas]);
    const ids = (lista: { itens: Array<{ id: string }> }) => lista.itens.map((item) => item.id);

    it('R4-780-04: 50 por página, sem repetir nem pular, mesmo com profissional vazio e consultas no mesmo minuto', async () => {
      await encher(await pendente(a, {}, bloqueada('ficha_nao_eliminada')), 60);
      await encher(await pendente(a, { profissional_id: null }, bloqueada('sem_conexao')), 40);
      const primeira = await central().listar(a.tenantId, autor.usuarioId);
      const segunda = await central().listar(a.tenantId, autor.usuarioId, primeira.proxima!);
      const terceira = await central().listar(a.tenantId, autor.usuarioId, segunda.proxima!);
      expect([primeira, segunda, terceira].map((p) => [p.total, p.itens.length, p.depoisDe, p.proxima === null])).toEqual([[102, 50, null, false], [102, 50, primeira.proxima, false], [102, 2, segunda.proxima, true]]);
      expect(new Set([primeira, segunda, terceira].flatMap(ids)).size).toBe(102);
      for (const ruim of ['2', 'x', `${randomUUID()}_1`, `${'-'.repeat(36)}_1_${randomUUID()}`]) await expect(central().listar(a.tenantId, autor.usuarioId, ruim)).rejects.toMatchObject({ status: 400 });
    });

    it('R4-780-07: a posição da página não diz nada sobre a consulta e só serve a quem a recebeu', async () => {
      await encher(await pendente(a, {}, bloqueada('google_desconectado')), 50);
      const { proxima, itens } = await central().listar(a.tenantId, autor.usuarioId);
      expect(proxima).toMatch(/^[A-Za-z0-9_-]{40,400}$/);
      const aberta = `${proxima}${Buffer.from(proxima!, 'base64url').toString('latin1')}`;
      for (const dado of [a.profissionalId, itens[49].id, String(new Date(itens[49].consultaInicioEm).getTime())]) expect(aberta).not.toContain(dado);
      await expect(central().listar(a.tenantId, autor.usuarioId, proxima!)).resolves.toMatchObject({ depoisDe: proxima, itens: [expect.anything()] });
      await expect(central().listar(a.tenantId, randomUUID(), proxima!)).rejects.toMatchObject({ status: 400 });
      await expect(central().listar(b.tenantId, autor.usuarioId, proxima!)).rejects.toMatchObject({ status: 400 });
      const adulterada = Buffer.from(proxima!, 'base64url'); adulterada[adulterada.length - 1] ^= 1;
      const deOutroUso = new CriptografiaDadosSensiveis().criptografar(`${a.profissionalId}_1_${randomUUID()}`);
      for (const ruim of [adulterada, deOutroUso]) await expect(central().listar(a.tenantId, autor.usuarioId, ruim.toString('base64url'))).rejects.toMatchObject({ status: 400 });
    });

    it('R4-780-04: outra pessoa encerra itens já vistos, e a página seguinte não pula nenhum', async () => {
      await encher(await pendente(a, {}, bloqueada('google_desconectado')), 50);
      const primeira = await central().listar(a.tenantId, autor.usuarioId);
      for (const { id, versao } of primeira.itens.slice(0, 2)) await central().encerrar(a.tenantId, id, versao, autor.usuarioId);
      const segunda = await central().listar(a.tenantId, autor.usuarioId, primeira.proxima!);
      expect([segunda.total, segunda.itens.length]).toEqual([49, 1]);
      expect(ids(primeira)).not.toContain(segunda.itens[0].id);
    });

    it('R4-780-04: os seguintes saíram e ainda há itens: volta ao começo, nunca uma página vazia', async () => {
      const id = await pendente(a, {}, bloqueada('google_desconectado'));
      await encher(id, 50);
      const { proxima } = await central().listar(a.tenantId, autor.usuarioId);
      const [ultima] = (await central().listar(a.tenantId, autor.usuarioId, proxima!)).itens;
      await central().encerrar(a.tenantId, ultima.id, ultima.versao, autor.usuarioId);
      const lista = await central().listar(a.tenantId, autor.usuarioId, proxima!);
      expect([lista.total, lista.itens.length, lista.depoisDe, lista.proxima]).toEqual([50, 50, null, null]);
      await owner.query('truncate agenda_remocoes_google');
      await expect(central().listar(a.tenantId, autor.usuarioId, proxima!)).resolves.toMatchObject({ total: 0, itens: [], depoisDe: null });
    });

    it('R4-780-04: total e itens saem da mesma visão, mesmo com um encerramento entre as duas leituras', async () => {
      const id = await pendente(a, {}, bloqueada('google_desconectado'));
      const executor = new ExecutorTenant(runtime), executar = executor.executar.bind(executor);
      jest.spyOn(executor, 'executar').mockImplementation((tenant, operacao, isolamento) => executar(tenant, async (g) => {
        const consultar = g.query.bind(g);
        jest.spyOn(g, 'query').mockImplementation(async (sql: string, valores?: Parameters<EntityManager['query']>[1]) => {
          const linhas = await consultar(sql, valores);
          if (sql.includes('count(*)')) await owner.query('delete from agenda_remocoes_google where consulta_id=$1', [id]);
          return linhas;
        });
        return operacao(g);
      }, isolamento));
      const lista = await new ServicoRemocoesGoogleBloqueadas(executor, new CriptografiaDadosSensiveis()).listar(a.tenantId, autor.usuarioId);
      expect([lista.total, lista.itens.length]).toEqual([1, 1]);
      expect(await tarefa(id)).toBeUndefined();
    });

    it.each([
      ['última escrita sem resposta', { google_escrita_seq: 2 }],
      ['uma escrita anterior sem resposta', { google_escritas_respondidas: false }],
      ['criação que ficou incerta', { google_calendar_id: null, google_event_id: null, google_resumo: JSON.stringify({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO }) }]
    ])('R4-780-06: %s: só dá para confirmar depois das 24 horas da rotina', async (_, extra) => {
      const id = await pendente(a, { ...vinculo(), google_escritas_respondidas: true, ...extra }, { ...bloqueada('sem_conexao'), criado_em: horas(-23) });
      const [cedo] = (await central().listar(a.tenantId, autor.usuarioId)).itens;
      expect(cedo.podeEncerrar).toBe(false);
      expect(Math.abs(new Date(cedo.conferirDepoisDe!).getTime() - horas(1).getTime())).toBeLessThan(61_000);
      await expect(encerrar(id)).rejects.toMatchObject({ status: 409, message: expect.stringContaining('ainda pode aparecer') });
      expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada' });
      expect(await trilha(id)).toEqual([]);

      await owner.query(`update agenda_remocoes_google set criado_em = criado_em - interval '62 minutes'`);
      // Continua dizendo a hora: a busca feita antes dela não vale.
      const [depois] = (await central().listar(a.tenantId, autor.usuarioId)).itens;
      expect(depois).toMatchObject({ podeEncerrar: true, conferirDepoisDe: expect.any(String) });
      await expect(encerrar(id)).resolves.toBeUndefined();
    });

    it.each([['no meio do minuto', '59.5 seconds', 60], ['no minuto exato', '0 seconds', 0]])('R4-780-06: o prazo mostrado é um minuto cheio, nunca antes do real, e é o mesmo que o servidor cobra (%s)', async (_, resto, folga) => {
      const id = await pendente(a, { ...vinculo(), google_escritas_respondidas: false }, bloqueada('sem_conexao'));
      const criar = (atraso: string) => owner.query(`update agenda_remocoes_google set criado_em = date_trunc('minute', clock_timestamp()) - interval '24 hours' + $1::interval + $2::interval`, [atraso, resto]);
      await criar('10 minutes');
      const real = (await um(`select criado_em + interval '24 hours' as d from agenda_remocoes_google where consulta_id=$1`, [id])).d as Date;
      const [{ conferirDepoisDe }] = (await central().listar(a.tenantId, autor.usuarioId)).itens;
      const mostrado = new Date(conferirDepoisDe!);
      expect([mostrado.getUTCSeconds(), mostrado.getUTCMilliseconds()]).toEqual([0, 0]);
      expect(mostrado.getTime() - real.getTime()).toBe(folga && folga * 1000 - 59_500);
      // O prazo real já passou, o mostrado ainda não: a lista e a confirmação dizem o mesmo.
      if (!folga) return;
      if (new Date().getSeconds() > 50) await new Promise((seguir) => setTimeout(seguir, 11_000));
      await owner.query(`update agenda_remocoes_google set criado_em = clock_timestamp() - interval '24 hours'`);
      expect((await central().listar(a.tenantId, autor.usuarioId)).itens[0].podeEncerrar).toBe(false);
      await expect(encerrar(id)).rejects.toMatchObject({ status: 409 });
    }, 20_000);

    it('ficha não eliminada: a lista já diz que não dá para confirmar', async () => {
      await pendente(a, {}, bloqueada('ficha_nao_eliminada'), 'RETENTION_HELD');
      await expect(central().listar(a.tenantId, autor.usuarioId)).resolves.toMatchObject({ itens: [{ podeEncerrar: false }] });
    });

    it('R4-780-06: todas as escritas respondidas: não precisa esperar', async () => {
      const id = await pendente(a, { ...vinculo(), google_escritas_respondidas: true }, { ...bloqueada('google_desconectado'), criado_em: horas(-1) });
      await expect(central().listar(a.tenantId, autor.usuarioId)).resolves.toMatchObject({ itens: [{ podeEncerrar: true, conferirDepoisDe: null }] });
      await expect(encerrar(id)).resolves.toBeUndefined();
    });

    it('R4-780-03: a confirmação vale só para o bloqueio lido; a tarefa que reabriu e parou de novo pede nova leitura', async () => {
      await conectar(a, antes, antes, horas(-100));
      const id = await vinculada(a, 'evt', {}, {}, ['anterior@exemplo.test']);
      await processador.processar();
      const [lido] = (await central().listar(a.tenantId, autor.usuarioId)).itens;
      expect(lido).toMatchObject({ motivo: 'google_desconectado' });
      // Com o modal aberto, o profissional reconecta e a rotina para por outro motivo.
      await owner.query('update profissionais_google_conexao set desconectado_em=null, conectado_em=$1', [horas(-1)]);
      await processador.processar();
      expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada', ultimo_erro: 'conexao_trocada' });
      await expect(central().encerrar(a.tenantId, lido.id, lido.versao, autor.usuarioId)).rejects.toMatchObject({ status: 409 });
      expect(await trilha(id)).toEqual([]);
      const [relido] = (await central().listar(a.tenantId, autor.usuarioId)).itens;
      await expect(central().encerrar(a.tenantId, relido.id, relido.versao, autor.usuarioId)).resolves.toBeUndefined();
      expect(await trilha(id)).toMatchObject([{ metadados: { motivoTecnico: 'conexao_trocada' } }]);
    });

    it('R4-780-03: o mesmo motivo, no mesmo instante, ainda é outro bloqueio', async () => {
      const id = await pendente(a, vinculo(), bloqueada('google_desconectado'));
      const [lido] = (await central().listar(a.tenantId, autor.usuarioId)).itens;
      await owner.query('update agenda_remocoes_google set bloqueio = gen_random_uuid()');
      await expect(central().encerrar(a.tenantId, lido.id, lido.versao, autor.usuarioId)).rejects.toMatchObject({ status: 409 });
      expect(await tarefa(id)).toBeDefined();
    });

    it('"já conferi": tira da fila, limpa o vínculo, libera a consulta e registra quem confirmou, sem chamar o Google', async () => {
      const id = await pendente(a, vinculo(), bloqueada('falha_google_calendar'));
      await encerrar(id);

      expect(await tarefa(id)).toBeUndefined();
      expect(await um('select google_event_id e, google_event_html_link l, google_resumo r, google_destinos d from agenda_consultas where id=$1', [id]))
        .toEqual({ e: null, l: null, r: { sincronizado: false, motivo: 'evento_google_cancelado' }, d: [] });
      expect(await trilha(id)).toEqual([{ tenant_id: a.tenantId, usuario_id: autor.usuarioId, recurso_tipo: 'agenda_consulta', metadados: { motivoTecnico: 'falha_google_calendar' } }]);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it.each([
      ['de outra clínica', () => b, {}, 'DELETED', 404],
      ['que voltou para a fila', () => a, { estado: 'pendente' }, 'DELETED', 409],
      ['de ficha não eliminada', () => a, {}, 'RETENTION_HELD', 409]
    ] as const)('não encerra tarefa %s', async (_, clinica, extra, status, esperado) => {
      const id = await pendente(clinica(), vinculo(), { ...bloqueada('google_desconectado'), ...extra }, status);
      await expect(encerrar(id)).rejects.toMatchObject({ status: esperado });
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
        encerramento = encerrar(id);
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
      await expect(encerrar(id, randomUUID())).rejects.toThrow();
      expect(await tarefa(id)).toBeDefined();
      const [{ versao }] = (await central().listar(a.tenantId, autor.usuarioId)).itens;
      const dois = await Promise.allSettled([1, 2].map(() => central().encerrar(a.tenantId, tarefaId, versao, autor.usuarioId)));
      expect(dois.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(dois.find(({ status }) => status === 'rejected')).toMatchObject({ reason: { status: 404 } });
      expect(await trilha(id)).toHaveLength(1);
    });
  });

  describe('R4-779-04: o destino do envio fica gravado antes do POST', () => {
    const conteudo = { resumo: 'Consulta sintetica', descricao: 'x', inicioEm: new Date('2030-01-01T13:00:00Z'), fimEm: new Date('2030-01-01T14:00:00Z'), timezone: 'America/Sao_Paulo' };
    const destinos = async (id: string) => (await um('select google_destinos d from agenda_consultas where id=$1', [id])).d;
    /** Cria o evento como a agenda e a central fazem: a decisão sob lock recebe o destino. */
    const enviar = async (id: string, token = 'token-sintetico') => {
      const executor = new ExecutorTenant(runtime);
      const consulta = await executor.executar(a.tenantId, (g) => g.getRepository(AgendaConsultaOrm).findOneByOrFail({ id }));
      const escrita = iniciarEscritaGoogle(consulta, () => 'conteudo', await executor.executar(a.tenantId, (g) => alocarSeqEscritaGoogle(g, a.tenantId, id)));
      return new ServicoGoogleCalendar().criarEvento({
        ...conteudo, consultaId: id, credenciais: { clientId: 'x', clientSecret: 'x', refreshToken: token, calendarId: 'primary' },
        confirmarVigencia: (destino) => executor.executar(a.tenantId, (g) => decidirEscritaGoogle(g, a.tenantId, id, escrita, destino))
      });
    };

    it('grava uma vez por agenda, acrescenta a segunda e guarda só a marca', async () => {
      calendarios.set('token-da-conta-nova', 'nova@exemplo.test');
      calendarios.set('token-renovado', 'profissional@exemplo.test');
      const id = await pendente(a, {}, {}, 'ACTIVE', []);
      const naHora: unknown[] = [];
      aoCriar = async () => { naHora.push(await destinos(id)); };
      for (const token of ['token-sintetico', 'token-renovado', 'token-da-conta-nova']) await enviar(id, token);
      const [primeira, segunda] = ['profissional@exemplo.test', 'nova@exemplo.test'].map((d) => marcaDestinoGoogle(id, d));
      expect(naHora).toEqual([[primeira], [primeira], [primeira, segunda]]);
      expect(await destinos(id)).toEqual([primeira, segunda]);
      expect(marcaDestinoGoogle(randomUUID(), 'nova@exemplo.test')).not.toBe(segunda);
    });

    it('consulta anterior ao registro, ou agenda que o Google não identifica: fica a marca de desconhecida, e o evento é criado', async () => {
      const antiga = await pendente(a, {}, {}, 'ACTIVE', null), nova = await pendente(a, {}, {}, 'ACTIVE', []);
      await expect(enviar(antiga)).resolves.toMatchObject({ sincronizado: true });
      expect(await destinos(antiga)).toEqual(['desconhecida', marcaDestinoGoogle(antiga, 'profissional@exemplo.test')]);
      calendarios.set('token-sintetico', undefined);
      for (let i = 0; i < 2; i += 1) await expect(enviar(nova)).resolves.toMatchObject({ sincronizado: true });
      expect(await destinos(nova)).toEqual(['desconhecida']);
    });

    it('R4-779-07: a escrita seguinte à de uma versão que não registra destinos deixa a marca de desconhecida', async () => {
      const id = await pendente(a, { google_escrita_seq: 0 }, {}, 'ACTIVE', []);
      await enviar(id);
      const sabida = marcaDestinoGoogle(id, 'profissional@exemplo.test');
      expect(await destinos(id)).toEqual([sabida]);
      // A versão anterior só soma o número.
      for (let i = 0; i < 2; i += 1) {
        await owner.query('update agenda_consultas set google_escrita_seq = google_escrita_seq + 1 where id=$1', [id]);
        await enviar(id);
        expect(await destinos(id)).toEqual([sabida, 'desconhecida']);
      }
      expect(await um('select google_destinos_seq = google_escrita_seq as igual from agenda_consultas where id=$1', [id])).toEqual({ igual: true });
    });

    describe('R4-779-01: a agenda só sai da lista quando o próprio Google confirma ali a exclusão', () => {
      const daAgenda = (id: string, conta = 'profissional@exemplo.test') => marcaDestinoGoogle(id, conta);
      const contaNova = async () => {
        calendarios.set('token-da-conta-nova', 'nova@exemplo.test');
        await owner.query('update profissionais_google_conexao set refresh_token_criptografado=$1', [new CriptografiaDadosSensiveis().criptografar('token-da-conta-nova')]);
      };
      const agenda = () => {
        const executor = new ExecutorTenant(runtime), google = new ServicoGoogleCalendar();
        const conexoes = new ServicoConexaoGoogleCalendar(executor, new CriptografiaDadosSensiveis(), {} as never, google, runtime);
        const servico = new ServicoAgenda(executor, new CriptografiaDadosSensiveis(), google, {} as never, conexoes,
          { reconciliarConsultaNaTransacao: async () => undefined } as never);
        return { servico, sincronizacao: new ServicoSincronizacaoGoogleCalendar(runtime, executor, conexoes, google, servico) };
      };
      /** Consulta de ficha ativa, com o evento de id fixo criado e confirmado na conta de hoje. */
      const criada = async () => {
        await conectar(a, antes);
        const id = await pendente(a, { status: 'agendada', google_escritas_respondidas: true }, {}, 'ACTIVE', []);
        await owner.query('delete from agenda_remocoes_google');
        await expect(enviar(id)).resolves.toMatchObject({ sincronizado: true });
        await owner.query(`update agenda_consultas set google_calendar_id='primary', google_event_id=$2, google_resumo='{"sincronizado":true}', google_resumo_seq=google_escrita_seq where id=$1`, [id, idFixo(id)]);
        eventos.set(idFixo(id), { marcador: id, calendario: 'profissional@exemplo.test' });
        expect(await destinos(id)).toEqual([daAgenda(id)]);
        return id;
      };
      const semEvento = async (id: string) => (await um(`select ${SQL_SEM_EVENTO_NO_GOOGLE} as s from agenda_consultas c where id=$1`, [id])).s;
      const profissional = () => ({ usuarioId: randomUUID(), tenantId: a.tenantId, role: 'SuperAdmin' }) as never;

      it('remarcada de online para presencial: a sala sai da consulta, e a remarcação é gravada', async () => {
        const id = await criada();
        await owner.query(`update agenda_consultas set modalidade='online', link_teleconsulta='https://sala.exemplo.test/a' where id=$1`, [id]);
        const resposta = await agenda().servico.remarcarConsulta(a.tenantId, id,
          { inicioEm: '2031-01-01T13:00:00Z', fimEm: '2031-01-01T14:00:00Z', modalidade: 'presencial' } as never, profissional());
        expect(resposta).toMatchObject({ status: 'reagendada', modalidade: 'presencial' });
        expect(resposta!.linkTeleconsulta ?? undefined).toBeUndefined();
        expect(await um('select status, modalidade, link_teleconsulta from agenda_consultas where id=$1', [id]))
          .toEqual({ status: 'reagendada', modalidade: 'presencial', link_teleconsulta: null });
      });

      it('cancelada pelo OctaClin: o DELETE confirmado tira a agenda', async () => {
        const id = await criada();
        expect(await semEvento(id)).toBe(false);
        await agenda().servico.cancelarConsulta(a.tenantId, id, {}, profissional());
        expect(exclusoes()).toHaveLength(1);
        expect(await destinos(id)).toEqual([]);
        expect(await semEvento(id)).toBe(true);
        // Repetir (410) não muda nada.
        await agenda().servico.cancelarConsulta(a.tenantId, id, {}, profissional());
        expect(await semEvento(id)).toBe(true);
        const resumo = await um('select google_resumo r, notificacoes n from agenda_consultas where id=$1', [id]);
        expect(JSON.stringify(resumo)).not.toContain('destinoSemEvento');
      });

      it('enviada para duas agendas: a exclusão confirmada tira só aquela em que ela foi feita', async () => {
        const id = await criada(), outra = daAgenda(id, 'nova@exemplo.test');
        await owner.query('update agenda_consultas set google_destinos = array_append(google_destinos, $2) where id=$1', [id, outra]);
        await agenda().servico.cancelarConsulta(a.tenantId, id, {}, profissional());
        expect(await destinos(id)).toEqual([outra]);
        expect(await semEvento(id)).toBe(false);
      });

      it('DELETE recusado, ou agenda que não dá para identificar: ela continua na lista', async () => {
        const id = await criada();
        eventos.set(idFixo(id), { marcador: id, exclusao: 503 });
        await agenda().servico.cancelarConsulta(a.tenantId, id, {}, profissional());
        expect(await destinos(id)).toEqual([daAgenda(id)]);
        eventos.set(idFixo(id), { marcador: id });
        calendarios.set('token-sintetico', undefined);
        await agenda().servico.cancelarConsulta(a.tenantId, id, {}, profissional());
        // R4-798-20: sem identificar a agenda, nenhum DELETE sai.
        expect(exclusoes()).toHaveLength(1);
        expect(await destinos(id)).toEqual([daAgenda(id)]);
        expect(await semEvento(id)).toBe(false);
      });

      it('cancelada no Google: vale para a agenda que avisou', async () => {
        const id = await criada();
        itensListados = [{ id: idFixo(id), status: 'cancelled' }];
        await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
        expect(await um('select status from agenda_consultas where id=$1', [id])).toEqual({ status: 'cancelada' });
        expect(await destinos(id)).toEqual([]);
        expect(await semEvento(id)).toBe(true);
      });

      it('cancelada pelo aviso de outra agenda com o mesmo id: a agenda do envio continua na lista e a eliminação grava a tarefa', async () => {
        const id = await criada();
        await contaNova();
        itensListados = [{ id: idFixo(id), status: 'cancelled' }];
        await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
        // O estado que a R4-779-01 descreve: cancelada, com vínculo, e o "sincronizado" ainda é o da criação.
        expect(await um(`select status, google_resumo->>'sincronizado' s, google_escrita_seq = google_resumo_seq as respondida from agenda_consultas where id=$1`, [id]))
          .toEqual({ status: 'cancelada', s: 'true', respondida: true });
        expect(await destinos(id)).toEqual([daAgenda(id)]);
        expect(await semEvento(id)).toBe(false);
        await owner.query(`update pacientes set status_ciclo_vida='DELETED' where id=(select paciente_id from agenda_consultas where id=$1)`, [id]);
        await expect(processador.processar()).resolves.toMatchObject({ recompostas: 1 });
        expect(await tarefa(id)).toMatchObject({ estado: 'pendente' });
      });

      it('evento restaurado no Google e adotado de novo: a lista deixa de estar vazia', async () => {
        const id = await criada();
        await owner.query(`update agenda_consultas set google_destinos='{}', google_calendar_id=null, google_event_id=null, google_resumo='{"sincronizado":false,"motivo":"evento_google_cancelado"}' where id=$1`, [id]);
        expect(await semEvento(id)).toBe(true);
        await expect(agenda().servico.adotarEventoGoogleComoSistema(a.tenantId, id, a.profissionalId, idFixo(id), 'primary', 'escrita')).resolves.toBe(true);
        expect(await destinos(id)).toEqual(['desconhecida']);
        // Adotado por uma versão que não registra: a escrita seguinte desta versão marca.
        await owner.query(`update agenda_consultas set google_destinos='{}', google_vinculo_registrado=null where id=$1`, [id]);
        expect(await semEvento(id)).toBe(false);
        await new ExecutorTenant(runtime).executar(a.tenantId, (g) => alocarSeqEscritaGoogle(g, a.tenantId, id));
        expect(await destinos(id)).toEqual(['desconhecida']);
      });

      describe('R4-779-11: evento restaurado em uma agenda que já tinha saído da lista', () => {
        const nova = (id: string) => daAgenda(id, 'nova@exemplo.test');
        const horario = { start: { dateTime: '2031-01-01T10:00:00Z' }, end: { dateTime: '2031-01-01T11:00:00Z' } };
        const ativo = (id: string) => ({ id: idFixo(id), status: 'confirmed', ...horario, extendedProperties: { private: { octaclinConsultaId: id } } });
        /** Enviado para duas contas; a nova confirmou a exclusão e depois o evento foi restaurado nela. */
        const restaurada = async (extra?: string) => {
          const id = await criada();
          await owner.query(`update agenda_consultas set google_calendar_id=null, google_event_id=null, google_vinculo_registrado=null, google_resumo='{"sincronizado":false,"motivo":"evento_google_cancelado"}' where id=$1`, [id]);
          if (extra) await owner.query(`update agenda_consultas set ${extra} where id=$1`, [id]);
          await contaNova();
          eventos.set(idFixo(id), { marcador: id, calendario: 'nova@exemplo.test' });
          itensListados = [ativo(id)];
          return id;
        };
        const eliminar = (id: string) => owner.query(`update pacientes set status_ciclo_vida='DELETED' where id=(select paciente_id from agenda_consultas where id=$1)`, [id]);
        const comConta = (token: string) => owner.query('update profissionais_google_conexao set refresh_token_criptografado=$1', [new CriptografiaDadosSensiveis().criptografar(token)]);

        it('adotado: a agenda em que ele foi visto volta para a lista, e a rotina não encerra sem ela', async () => {
          const id = await restaurada();
          await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
          expect(await um('select google_event_id e from agenda_consultas where id=$1', [id])).toEqual({ e: idFixo(id) });
          expect(await destinos(id)).toEqual([daAgenda(id), nova(id)]);
          await eliminar(id);
          await processador.processar();
          await passar(48);
          itensListados = [];
          await comConta('token-sintetico');
          await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 1 });
          expect(eventos.get(idFixo(id))).toMatchObject({ marcador: id });
          await comConta('token-da-conta-nova');
          await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
          expect(eventos.get(idFixo(id))).toMatchObject({ exclusao: 410 });
        });

        it('sem identificar a agenda, fica desconhecida, mesmo com outra na lista', async () => {
          const id = await restaurada();
          calendarios.set('token-da-conta-nova', undefined);
          await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
          expect(await destinos(id)).toEqual([daAgenda(id), 'desconhecida']);
        });

        it.each([
          ['consulta encerrada', `status='concluida'`, 'ACTIVE'],
          ['ficha em eliminação', undefined, 'DELETION_PENDING'],
          ['consulta que já tem vínculo', `google_calendar_id='primary', google_event_id='vinculo-anterior', google_vinculo_registrado=true`, 'ACTIVE']
        ])('visto ativo sem ser adotado também conta (%s)', async (_nome, extra, ficha) => {
          const id = await restaurada(extra);
          await owner.query('update pacientes set status_ciclo_vida=$2 where id=(select paciente_id from agenda_consultas where id=$1)', [id, ficha]);
          await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
          expect(await destinos(id)).toEqual([daAgenda(id), nova(id)]);
          // Excluído de novo ali, sai de novo, com vínculo ou sem.
          itensListados = [{ id: idFixo(id), status: 'cancelled', extendedProperties: { private: { octaclinConsultaId: id } } }];
          await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
          expect(await destinos(id)).toEqual([daAgenda(id)]);
        });

        it('o id de outra consulta, ou de outro profissional, não mexe na lista', async () => {
          const id = await restaurada();
          itensListados = [{ ...ativo(id), id: 'evento-qualquer' }];
          await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
          expect(await destinos(id)).toEqual([daAgenda(id)]);
          await owner.query('update agenda_consultas set profissional_id=null where id=$1', [id]);
          itensListados = [ativo(id)];
          await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
          expect(await destinos(id)).toEqual([daAgenda(id)]);
        });

        it('adotado já como excluído, sem identificar a agenda: não vira desconhecida', async () => {
          const id = await restaurada();
          calendarios.set('token-da-conta-nova', undefined);
          itensListados = [{ id: idFixo(id), status: 'cancelled', extendedProperties: { private: { octaclinConsultaId: id } } }];
          await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
          expect(await um('select status, google_event_id e from agenda_consultas where id=$1', [id])).toEqual({ status: 'cancelada', e: idFixo(id) });
          expect(await destinos(id)).toEqual([daAgenda(id)]);
        });

        it('POST que encontra o evento ativo (409) garante a agenda na lista na hora de gravar o vínculo', async () => {
          const id = await restaurada('google_resumo=null, google_resumo_seq=0');
          const executor = new ExecutorTenant(runtime);
          const ler = () => executor.executar(a.tenantId, (g) => g.getRepository(AgendaConsultaOrm).findOneByOrFail({ id }));
          // Entre a decisão do envio e a resposta, um aviso de exclusão anterior tira a agenda da lista.
          aoCriar = async () => { await owner.query('update agenda_consultas set google_destinos=array_remove(google_destinos,$2) where id=$1', [id, nova(id)]); };
          const antesDoPost = await ler();
          const resultado = await enviar(id, 'token-da-conta-nova');
          expect(resultado).toMatchObject({ sincronizado: true });
          const escrita = iniciarEscritaGoogle(antesDoPost, () => 'conteudo', (await ler()).googleEscritaSeq as string);
          await executor.executar(a.tenantId, async (g) => registrarResultadoGoogle(g, a.tenantId, await ler(), resultado, escrita));
          expect(await destinos(id)).toEqual([daAgenda(id), nova(id)]);
          expect(JSON.stringify(await um('select google_resumo r, payload p from agenda_consultas where id=$1', [id]))).not.toContain('destinoComEvento');
        });

        it('evento lido ativo e DELETE recusado: a agenda entra na lista, sem virar vínculo', async () => {
          const id = await restaurada();
          eventos.set(idFixo(id), { marcador: id, exclusao: 503 });
          const conexao = { clientId: 'x', clientSecret: 'x', refreshToken: 'token-da-conta-nova', calendarId: 'primary' };
          const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: id, credenciais: conexao, envioIncertoDesde: antes.toISOString() });
          expect(resultado).toMatchObject({ sincronizado: false, destinoComEvento: nova(id) });
          await new ExecutorTenant(runtime).executar(a.tenantId, async (g) => {
            const consulta = await g.getRepository(AgendaConsultaOrm).findOneByOrFail({ id });
            await registrarResultadoGoogle(g, a.tenantId, consulta, resultado, iniciarCancelamentoGoogle(consulta, await alocarSeqEscritaGoogle(g, a.tenantId, id)));
          });
          expect(await um('select google_event_id e from agenda_consultas where id=$1', [id])).toEqual({ e: null });
          expect(await destinos(id)).toEqual([daAgenda(id), nova(id)]);
        });

        it('resposta atrasada de "excluído" não desfaz a adoção que veio depois dela', async () => {
          const id = await restaurada();
          const executor = new ExecutorTenant(runtime);
          const ler = () => executor.executar(a.tenantId, (g) => g.getRepository(AgendaConsultaOrm).findOneByOrFail({ id }));
          const escrita = iniciarEscritaGoogle(await ler(), () => 'conteudo', '9');
          await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
          await executor.executar(a.tenantId, async (g) => registrarResultadoGoogle(g, a.tenantId, await ler(),
            { sincronizado: false, motivo: 'evento_google_cancelado', destinoSemEvento: nova(id) }, escrita));
          expect(await destinos(id)).toEqual([daAgenda(id), nova(id)]);
        });

        describe('o evento é visto ativo enquanto outra resposta diz que ele saiu', () => {
          const excluido = (id: string) => ({ id: idFixo(id), status: 'cancelled', extendedProperties: { private: { octaclinConsultaId: id } } });
          const sincronizar = async (itens: unknown[]) => {
            const guardados = itensListados;
            itensListados = itens;
            aoListar = undefined;
            await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
            itensListados = guardados;
          };
          /** Eliminada, com o evento só na agenda de hoje e a tarefa na vez. */
          const naFila = async () => {
            const id = await criada();
            itensListados = [];
            await eliminar(id);
            await processador.processar();
            await passar(48);
            return id;
          };

          it('na rotina: a exclusão confirmada antes não encerra a tarefa; ela confere de novo em uma hora, mesmo na última tentativa', async () => {
            const id = await naFila();
            await owner.query('update agenda_remocoes_google set tentativas=7');
            aoExcluir = async () => {
              await sincronizar([excluido(id)]);
              expect(await destinos(id)).toEqual([]);
              await sincronizar([ativo(id)]);
            };
            await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, adiados: 1, bloqueados: 0 });
            expect(await destinos(id)).toEqual([daAgenda(id)]);
            expect(await tarefa(id)).toMatchObject({ estado: 'pendente', tentativas: 8, ultimo_erro: 'falha_google_calendar' });

            aoExcluir = undefined;
            eventos.set(idFixo(id), { marcador: id, calendario: 'profissional@exemplo.test' });
            await passar(1.01);
            await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
            expect(eventos.get(idFixo(id))).toMatchObject({ exclusao: 410 });
            expect(await tarefa(id)).toBeUndefined();
          });

          it('na rotina: a agenda que nunca saiu da lista também conta como vista de novo', async () => {
            const id = await naFila();
            aoExcluir = () => sincronizar([ativo(id)]);
            await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, adiados: 1 });
            expect(await destinos(id)).toEqual([daAgenda(id)]);
          });

          it('no cancelamento pela agenda: a agenda continua na lista', async () => {
            const id = await criada();
            aoExcluir = () => sincronizar([ativo(id)]);
            await agenda().servico.cancelarConsulta(a.tenantId, id, {}, profissional());
            expect(exclusoes()).toHaveLength(1);
            expect(await destinos(id)).toEqual([daAgenda(id)]);
          });

          it('na sincronização: um aviso de exclusão lido antes não vale', async () => {
            const id = await criada();
            itensListados = [excluido(id)];
            aoListar = () => sincronizar([ativo(id)]);
            await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
            expect(await destinos(id)).toEqual([daAgenda(id)]);
          });

          it('no envio: "excluído" respondido depois da última observação tira a agenda', async () => {
            const id = await criada();
            await sincronizar([ativo(id)]);
            const executor = new ExecutorTenant(runtime);
            const ler = () => executor.executar(a.tenantId, (g) => g.getRepository(AgendaConsultaOrm).findOneByOrFail({ id }));
            const escrita = iniciarEscritaGoogle(await ler(), () => 'conteudo', '9');
            await executor.executar(a.tenantId, async (g) => registrarResultadoGoogle(g, a.tenantId, await ler(),
              { sincronizado: false, motivo: 'evento_google_cancelado', destinoSemEvento: daAgenda(id) }, escrita));
            expect(await destinos(id)).toEqual([]);
          });

          describe('uma tentativa vê o evento ativo enquanto um aviso de exclusão anterior ainda não foi gravado', () => {
            const conta = { calendario: 'profissional@exemplo.test' };
            /** A sincronização lê "excluído", espera `durante` e só depois grava. */
            const avisoAnterior = async (id: string, durante: () => Promise<unknown>) => {
              itensListados = [excluido(id)];
              aoListar = async () => { aoListar = undefined; itensListados = []; await durante(); };
              await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
            };

            it.each([
              ['DELETE recusado', { exclusao: 503 }],
              ['evento sem versão', { versao: null }],
              ['marcador apagado por fora', { marcador: undefined }]
            ])('na rotina (%s): a agenda fica, e a tarefa não encerra com o evento lá', async (_nome, situacao) => {
              const id = await naFila();
              eventos.set(idFixo(id), { marcador: id, ...conta, ...situacao });
              await avisoAnterior(id, () => processador.processar());
              expect(await destinos(id)).toEqual([daAgenda(id)]);
              expect(await tarefa(id)).toMatchObject({ estado: 'pendente', ultimo_erro: 'falha_google_calendar' });
              eventos.set(idFixo(id), { marcador: id, ...conta });
              await passar(48);
              await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
              expect(eventos.get(idFixo(id))).toMatchObject({ exclusao: 410 });
            });

            it('na rotina, sem conseguir reler a agenda: vale a identificada no começo da tentativa', async () => {
              const id = await naFila();
              eventos.set(idFixo(id), { marcador: id, ...conta, exclusao: 503 });
              aoExcluir = async () => { calendarios.set('token-sintetico', undefined); };
              await avisoAnterior(id, async () => { await processador.processar(); calendarios.set('token-sintetico', 'profissional@exemplo.test'); });
              expect(await destinos(id)).toEqual([daAgenda(id)]);
            });

            it('na rotina, mesmo que ela tenha perdido a reserva', async () => {
              const id = await naFila();
              eventos.set(idFixo(id), { marcador: id, ...conta, exclusao: 503 });
              aoExcluir = async () => { await owner.query('update agenda_remocoes_google set reserva=gen_random_uuid()'); };
              await avisoAnterior(id, () => processador.processar());
              expect(await destinos(id)).toEqual([daAgenda(id)]);
            });

            it('na remarcação confirmada pelo Google', async () => {
              const id = await criada();
              await avisoAnterior(id, () => agenda().servico.remarcarConsulta(a.tenantId, id, { inicioEm: '2031-01-01T13:00:00Z', fimEm: '2031-01-01T14:00:00Z' } as never, profissional()));
              expect(chamadas.filter(({ metodo }) => metodo === 'PATCH')).toHaveLength(1);
              expect(await destinos(id)).toEqual([daAgenda(id)]);
              expect(JSON.stringify(await um('select google_resumo r, notificacoes n, payload p from agenda_consultas where id=$1', [id]))).not.toContain('destinoComEvento');
            });

            it('na remarcação com conflito de versão, quando a releitura volta incompleta', async () => {
              const id = await criada();
              aoAtualizar = async () => { eventos.set(idFixo(id), { corpo: {} }); return resposta(412); };
              await avisoAnterior(id, () => agenda().servico.remarcarConsulta(a.tenantId, id, { inicioEm: '2031-01-01T13:00:00Z', fimEm: '2031-01-01T14:00:00Z' } as never, profissional()));
              expect(chamadas.filter(({ metodo }) => metodo === 'PATCH')).toHaveLength(1);
              expect(await destinos(id)).toEqual([daAgenda(id)]);
              expect(await semEvento(id)).toBe(false);
            });

            it.each(['DELETION_PENDING', 'DELETED'])('na remarcação, com a ficha em %s antes da resposta: o resultado não é gravado, mas o que foi visto vale', async (situacao) => {
              const id = await criada();
              aoAtualizar = async () => { await owner.query('update pacientes set status_ciclo_vida=$2 where id=(select paciente_id from agenda_consultas where id=$1)', [id, situacao]); };
              await avisoAnterior(id, () => agenda().servico.remarcarConsulta(a.tenantId, id, { inicioEm: '2031-01-01T13:00:00Z', fimEm: '2031-01-01T14:00:00Z' } as never, profissional()).catch(() => undefined));
              expect(await destinos(id)).toEqual([daAgenda(id)]);
            });

            it('no reprocessamento, com a ficha em eliminação antes da resposta', async () => {
              const id = await criada();
              // Só a consulta que ainda não começou é atualizada no Google.
              await owner.query(`update agenda_consultas set inicio_em='2031-01-01T13:00:00Z', fim_em='2031-01-01T14:00:00Z' where id=$1`, [id]);
              aoAtualizar = async () => { await owner.query(`update pacientes set status_ciclo_vida='DELETION_PENDING' where id=(select paciente_id from agenda_consultas where id=$1)`, [id]); };
              await avisoAnterior(id, () => agenda().servico.reprocessarIntegracoes(a.tenantId, id, profissional()).catch(() => undefined));
              expect(chamadas.filter(({ metodo }) => metodo === 'PATCH')).toHaveLength(1);
              expect(await destinos(id)).toEqual([daAgenda(id)]);
            });
          });

          describe('a sincronização mostra o evento ativo numa página e a página seguinte falha', () => {
            const falhas: Array<[string, () => Response]> = [['HTTP 503', () => resposta(503, {})], ['resposta ilegível', () => new Response('<html>', { status: 200 })]];
            const token = async () => (await um('select ultimo_sync_token t from profissionais_google_conexao')).t;
            const sincronizarComFalha = async (itens: unknown[], falha: () => Response) => {
              segundaPagina = falha;
              const anterior = await token();
              await expect(sincronizar(itens)).rejects.toThrow();
              expect(await token()).toBe(anterior);
              segundaPagina = undefined;
            };

            it.each(falhas)('%s: o aviso de exclusão anterior não encerra a tarefa com o evento lá, e a lista é pedida de novo', async (_nome, falha) => {
              const id = await naFila();
              await owner.query(`update profissionais_google_conexao set ultimo_sync_token='token-anterior'`);
              eventos.set(idFixo(id), { marcador: id, calendario: 'profissional@exemplo.test' });
              itensListados = [excluido(id)];
              aoListar = () => sincronizarComFalha([ativo(id)], falha);
              await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
              expect(await destinos(id)).toEqual([daAgenda(id)]);
              await passar(48);
              itensListados = [];
              await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
              expect(eventos.get(idFixo(id))).toMatchObject({ exclusao: 410 });
            });

            it('grava antes de pedir a página seguinte, também com o marcador apagado, e em todas as páginas', async () => {
              const id = await criada();
              await owner.query('delete from profissionais_google_conexao');
              const outra = await criada();
              await owner.query(`update agenda_consultas set google_destinos='{}'`);
              const { extendedProperties: _semMarcador, ...soId } = ativo(id);
              let naSegunda: unknown;
              segundaPagina = async () => { naSegunda = await destinos(id); return resposta(200, { items: [ativo(outra)], nextSyncToken: 'token-novo' }); };
              await sincronizar([soId]);
              expect(naSegunda).toEqual([daAgenda(id)]);
              expect(await destinos(outra)).toEqual([daAgenda(outra)]);
              expect(await token()).toBe('token-novo');
            });

            it('token vencido: na lista completa, que é pedida em seguida, o visto ativo também é gravado', async () => {
              const id = await criada();
              await owner.query(`update agenda_consultas set google_destinos='{}'`);
              await owner.query(`update profissionais_google_conexao set ultimo_sync_token='token-vencido'`);
              await sincronizar([ativo(id)]);
              expect(await destinos(id)).toEqual([daAgenda(id)]);
            });

            it('o aviso de exclusão de consulta de outro profissional não mexe na lista', async () => {
              const id = await criada();
              await owner.query('update agenda_consultas set profissional_id=null');
              await sincronizar([excluido(id)]);
              expect(await destinos(id)).toEqual([daAgenda(id)]);
            });

            it.each<[string, unknown]>([['número', 7], ['objeto', { a: 1 }], ['lista', ['x']], ['verdadeiro', true], ['texto qualquer', 'x']])('marcador de tipo inválido (%s): vale o id do evento', async (_nome, octaclinConsultaId) => {
              const id = await naFila();
              eventos.set(idFixo(id), { marcador: id, calendario: 'profissional@exemplo.test' });
              itensListados = [excluido(id)];
              aoListar = () => sincronizar([{ ...ativo(id), extendedProperties: { private: { octaclinConsultaId } } }]);
              await agenda().sincronizacao.reconciliar(a.tenantId, a.profissionalId);
              expect(await destinos(id)).toEqual([daAgenda(id)]);
              expect(await semEvento(id)).toBe(false);
            });

            it.each<[string, unknown]>([
              ['sem id', { status: 'cancelled' }], ['de id vazio', { id: '', status: 'cancelled' }], ['de id numérico', { id: 7, status: 'cancelled' }], ['nulo', null],
              ['sem situação', { id: 'evento-qualquer', ...horario }],
              ['de situação desconhecida', { id: 'evento-qualquer', status: 'outra', start: { date: '2031-01-01' }, end: { date: '2031-01-02' } }],
              ['com início em texto', { id: 'evento-qualquer', status: 'confirmed', ...horario, start: '2031-01-01T10:00:00Z' }],
              ['sem horário', { id: 'evento-qualquer', status: 'confirmed' }],
              ['de horário inválido', { id: 'evento-qualquer', status: 'confirmed', ...horario, start: { dateTime: 'ontem' } }],
              ['de dia inteiro com o fim antes do início', { id: 'evento-qualquer', status: 'confirmed', start: { date: '2031-01-02' }, end: { date: '2031-01-01' } }],
              ['com o fim antes do início no mesmo milissegundo', { id: 'evento-qualquer', status: 'confirmed', start: { dateTime: '2031-01-01T10:00:00.0009Z' }, end: { dateTime: '2031-01-01T10:00:00.0001Z' } }],
              ['às 24:00', { id: 'evento-qualquer', status: 'confirmed', start: { dateTime: '2031-01-01T24:00:00Z' }, end: { dateTime: '2031-01-02T01:00:00Z' } }]
            ])('R4-779-13: item %s numa página: nada da lista é aplicado, e ela é pedida de novo', async (_nome, quebrado) => {
              const id = await criada();
              await owner.query('delete from profissionais_google_conexao');
              const outra = await criada();
              await owner.query(`update profissionais_google_conexao set ultimo_sync_token='token-anterior'`);
              await owner.query(`update agenda_consultas set google_destinos='{}' where id=$1`, [outra]);
              await owner.query('delete from agenda_bloqueios_externos');
              await owner.query(`insert into agenda_bloqueios_externos (tenant_id, profissional_id, google_event_id, inicio_em, fim_em) values ($1,$2,'evento-qualquer','2031-01-01T10:00Z','2031-01-01T11:00Z')`, [a.tenantId, a.profissionalId]);
              segundaPagina = () => resposta(200, { items: [quebrado, ativo(outra)], nextSyncToken: 'token-novo' });
              await expect(sincronizar([excluido(id), { id: 'evento-qualquer', status: 'cancelled' }])).rejects.toThrow('Listagem');
              expect(await token()).toBe('token-anterior');
              expect(await destinos(id)).toEqual([daAgenda(id)]);
              expect(await um('select status from agenda_consultas where id=$1', [id])).toEqual({ status: 'agendada' });
              expect(await um('select count(*)::int n from agenda_bloqueios_externos')).toEqual({ n: 1 });
              // O que a página mostrou ativo vale mesmo assim.
              expect(await destinos(outra)).toEqual([daAgenda(outra)]);
            });

            it('o próprio evento, sem situação ou com horário ilegível: é visto, mas a lista não é aplicada', async () => {
              const id = await criada();
              for (const extra of [{ status: undefined }, { start: { dateTime: 7 } }]) {
                await owner.query(`update agenda_consultas set google_destinos='{}'`);
                await expect(sincronizar([{ ...ativo(id), ...extra }])).rejects.toThrow('Listagem');
                expect(await destinos(id)).toEqual([daAgenda(id)]);
              }
            });

            it('R4-779-14: token de sincronização numa página intermediária: a lista é recusada e a posição não muda', async () => {
              const id = await criada();
              await owner.query(`update profissionais_google_conexao set ultimo_sync_token='token-anterior'`);
              await owner.query(`update agenda_consultas set google_destinos='{}'`);
              tokenIntermediario = 'token-do-meio';
              segundaPagina = () => resposta(200, { items: [], nextSyncToken: 'token-novo' });
              await expect(sincronizar([ativo(id)])).rejects.toThrow('Listagem');
              expect(await token()).toBe('token-anterior');
              expect(await destinos(id)).toEqual([daAgenda(id)]);
            });

            it('evento de dia inteiro continua liberando o horário, e o de hora marcada continua ocupando', async () => {
              await criada();
              const bloqueios = async () => (await um('select count(*)::int n from agenda_bloqueios_externos')).n;
              await owner.query('delete from agenda_bloqueios_externos');
              // Já sincronizado antes: a primeira lista só importa os próximos meses.
              await owner.query(`update profissionais_google_conexao set ultimo_sync_token='token-anterior'`);
              await sincronizar([{ id: 'evento-qualquer', status: 'tentative', ...horario }]);
              expect(await bloqueios()).toBe(1);
              await sincronizar([{ id: 'evento-qualquer', status: 'confirmed', start: { date: '2031-01-01' }, end: { date: '2031-01-02' } }]);
              expect(await bloqueios()).toBe(0);
            });

            it('R4-779-15: horário sem deslocamento é lido no fuso que veio em timeZone', async () => {
              await criada();
              await owner.query('delete from agenda_bloqueios_externos');
              await owner.query(`update profissionais_google_conexao set ultimo_sync_token='token-anterior'`);
              const timeZone = 'Asia/Kolkata';
              await sincronizar([{ id: 'evento-qualquer', status: 'confirmed', start: { dateTime: '2031-01-01T10:00:00', timeZone }, end: { dateTime: '2031-01-01T11:00:00', timeZone } }]);
              expect(await um('select inicio_em, fim_em from agenda_bloqueios_externos')).toEqual({ inicio_em: new Date('2031-01-01T04:30:00Z'), fim_em: new Date('2031-01-01T05:30:00Z') });
              expect(await token()).toBe('token-da-lista');
            });

            it('um item quebrado na mesma página não esconde o evento ativo', async () => {
              const id = await criada();
              await owner.query(`update agenda_consultas set google_destinos='{}'`);
              await expect(sincronizar([ativo(id), null])).rejects.toThrow();
              expect(await destinos(id)).toEqual([daAgenda(id)]);
            });

            it('o aviso de exclusão da primeira página espera a lista inteira', async () => {
              const id = await criada();
              await sincronizarComFalha([excluido(id)], falhas[0][1]);
              expect(await destinos(id)).toEqual([daAgenda(id)]);
              expect(await um('select status from agenda_consultas where id=$1', [id])).not.toEqual({ status: 'cancelada' });
            });

            it('se o banco falhar ao gravar o que foi visto, o token não avança', async () => {
              const id = await criada();
              await owner.query(`update profissionais_google_conexao set ultimo_sync_token='token-anterior'`);
              await owner.query(`create function falhar_visto() returns trigger language plpgsql as $f$ begin raise exception 'fora'; end $f$;
                create trigger falhar_visto before update of google_visto_ativo on agenda_consultas for each row execute function falhar_visto()`);
              try {
                segundaPagina = () => resposta(200, { items: [], nextSyncToken: 'token-novo' });
                await sincronizar([ativo(id)]);
                expect(await token()).toBe('token-anterior');
              } finally { await owner.query('drop trigger falhar_visto on agenda_consultas; drop function falhar_visto()'); }
              await sincronizar([ativo(id)]);
              expect(await token()).toBe('token-novo');
            });
          });

          it.each([['apagado', {}], ['trocado', { private: { octaclinConsultaId: randomUUID() } }]])('na sincronização, com o marcador %s por fora: o id do evento diz de qual consulta ele é', async (_nome, extendedProperties) => {
            const id = await criada();
            await owner.query(`update agenda_consultas set google_destinos='{}' where id=$1`, [id]);
            await sincronizar([{ ...ativo(id), extendedProperties }]);
            expect(await destinos(id)).toEqual([daAgenda(id)]);
            // De outro profissional, não.
            await owner.query(`update agenda_consultas set google_destinos='{}', profissional_id=null where id=$1`, [id]);
            await sincronizar([{ ...ativo(id), extendedProperties }]);
            expect(await destinos(id)).toEqual([]);
          });

          it('visto ativo antes de a conferência começar não a invalida', async () => {
            const id = await criada();
            await sincronizar([ativo(id)]);
            await agenda().servico.cancelarConsulta(a.tenantId, id, {}, profissional());
            expect(await destinos(id)).toEqual([]);
          });
        });

        it.each([['com outra agenda na lista', false], ['com a lista vazia e o resumo de sucesso', true]])('adotado por uma versão que não registra: a lista não prova nada (%s)', async (_nome, vazia) => {
          const id = await restaurada(vazia ? `google_destinos='{}'` : undefined);
          await owner.query(`update agenda_consultas set google_calendar_id='primary', google_event_id=$2, google_resumo='{"sincronizado":true}' where id=$1`, [id, idFixo(id)]);
          expect(await semEvento(id)).toBe(false);
          await eliminar(id);
          await expect(processador.processar()).resolves.toMatchObject({ recompostas: 1 });
          await passar(48);
          itensListados = [];
          await comConta('token-sintetico');
          await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, bloqueados: 1 });
          expect(await tarefa(id)).toMatchObject({ ultimo_erro: 'conta_desconhecida' });
        });
      });
    });

    describe('R4-779-12: tarefa bloqueada que passou a ter a prova completa', () => {
      const bloqueada = async (status = 'DELETED', lista = ['profissional@exemplo.test']) => {
        if (!(await um('select 1 from profissionais_google_conexao'))) await conectar(a, antes);
        const id = await pendente(a, {}, { tentativas: 7 }, status, lista);
        eventos.set(idFixo(id), { marcador: id, exclusao: 503 });
        await expect(processador.processar()).resolves.toMatchObject({ bloqueados: 1 });
        return id;
      };
      const semNinguem = (id: string) => owner.query(`update agenda_consultas set google_destinos='{}' where id=$1`, [id]);

      it('a sincronização viu a exclusão na última agenda: a rodada seguinte encerra, sem chamar o Google', async () => {
        const id = await bloqueada();
        itensListados = [{ id: idFixo(id), status: 'cancelled', extendedProperties: { private: { octaclinConsultaId: id } } }];
        const executor = new ExecutorTenant(runtime), google = new ServicoGoogleCalendar();
        const conexoes = new ServicoConexaoGoogleCalendar(executor, new CriptografiaDadosSensiveis(), {} as never, google, runtime);
        await new ServicoSincronizacaoGoogleCalendar(runtime, executor, conexoes, google,
          new ServicoAgenda(executor, new CriptografiaDadosSensiveis(), google, {} as never, conexoes, {} as never)).reconciliar(a.tenantId, a.profissionalId);
        expect(await destinos(id)).toEqual([]);
        chamadas = [];
        await expect(processador.processar()).resolves.toMatchObject({ apagados: 1, completa: true });
        expect(await tarefa(id)).toBeUndefined();
        expect(chamadas).toEqual([]);
      });

      it('vale mesmo com o Google desconectado', async () => {
        const id = await bloqueada();
        await owner.query('update profissionais_google_conexao set desconectado_em=now()');
        await semNinguem(id);
        await expect(processador.processar()).resolves.toMatchObject({ apagados: 1 });
        expect(await tarefa(id)).toBeUndefined();
      });

      it('com uma agenda ainda na lista, ou com a ficha fora de DELETED, continua bloqueada', async () => {
        const faltaUma = await bloqueada(), viva = await bloqueada('ACTIVE', []);
        await expect(processador.processar()).resolves.toMatchObject({ apagados: 0, adiados: 0, bloqueados: 0 });
        for (const id of [faltaUma, viva]) expect(await tarefa(id)).toMatchObject({ estado: 'bloqueada' });
      });
    });

    it('envio que a decisão recusa não deixa destino', async () => {
      const eliminada = await pendente(a, {}, {}, 'DELETED', []);
      await expect(enviar(eliminada)).resolves.toMatchObject({ sincronizado: false, motivo: 'ficha_indisponivel' });
      expect(await destinos(eliminada)).toEqual([]);
      expect(chamadas.filter(({ metodo }) => metodo === 'POST')).toEqual([]);
    });
  });
});
