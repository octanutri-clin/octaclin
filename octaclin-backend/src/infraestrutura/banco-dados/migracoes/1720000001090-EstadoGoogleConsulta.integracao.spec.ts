import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { DataSource, EntityManager } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { EstadoGoogleConsulta1720000001090 } from './1720000001090-EstadoGoogleConsulta';
import { AgendaConsultaOrm } from '../../../modulos/agenda/infraestrutura/agenda-consulta.orm';
import {
  alocarSeqEscritaGoogle,
  ERRO_EVENTO_GOOGLE_DESATUALIZADO,
  ERRO_EVENTO_GOOGLE_INCERTO,
  gravarVinculoGoogle,
  iniciarEscritaGoogle,
  reconhecerVinculoAdotadoGoogle,
  registrarResultadoGoogle,
  resumoGoogleDaConsulta
} from '../../../modulos/agenda/aplicacao/escrita-google';

// Somente PostgreSQL 15 descartável, credenciais e dados sintéticos; nenhuma URL externa.
const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;
suite('1090 estado do Google da consulta em PostgreSQL/RLS descartável', () => {
  let container: StartedTestContainer, owner: Client, runtime: DataSource;
  let conn: { host: string; port: number; database: string };
  const tenantA = randomUUID(), tenantB = randomUUID();
  const legada = randomUUID();

  async function aplicar(sentido: 'up' | 'down') {
    const ds = new DataSource({ type: 'postgres', ...conn, username: 'owner', password: 'owner-synthetic', entities: [], synchronize: false, logging: false });
    await ds.initialize(); const q = ds.createQueryRunner();
    try {
      await q.startTransaction();
      try { await new EstadoGoogleConsulta1720000001090()[sentido](q); await q.commitTransaction(); }
      catch (e) { await q.rollbackTransaction(); throw e; }
    } finally { await q.release(); await ds.destroy(); }
  }
  /** Transação do runtime no tenant, como o ExecutorTenant (set_config local à transação). */
  function noTenant<T>(tenantId: string, operacao: (gerenciador: EntityManager) => Promise<T>): Promise<T> {
    return runtime.transaction(async (gerenciador) => {
      await gerenciador.query("select set_config('app.tenant_id', $1, true)", [tenantId]);
      return operacao(gerenciador);
    });
  }
  async function criarConsulta(tenantId: string): Promise<string> {
    return noTenant(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(AgendaConsultaOrm);
      const salva = await repositorio.save(repositorio.create({
        tenantId, pacienteId: randomUUID(), titulo: 'Consulta sintetica',
        inicioEm: new Date('2026-07-23T16:00:00.000Z'), fimEm: new Date('2026-07-23T17:00:00.000Z'),
        notificacoes: {}, payload: {}
      }));
      return salva.id;
    });
  }
  const lerColunas = async (id: string) => (await owner.query(
    `select google_calendar_id, google_event_id, google_resumo, google_resumo_seq::text, google_escrita_seq::text, notificacoes
     from agenda_consultas where id = $1`, [id])).rows[0];

  beforeAll(async () => {
    container = await new GenericContainer('postgres:15-alpine')
      .withTmpFs({ '/var/lib/postgresql/data': 'rw,noexec,nosuid,size=256m' })
      .withEnvironment({ POSTGRES_USER: 'owner', POSTGRES_PASSWORD: 'owner-synthetic', POSTGRES_DB: 'agenda_test' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/i, 2)).start();
    conn = { host: container.getHost(), port: container.getMappedPort(5432), database: 'agenda_test' };
    // A tabela nasce do próprio ORM e perde as colunas da 1090: a migration é aplicada sobre o esquema anterior. A sequência é da
    // 1098 e o ORM não a conhece: o código de hoje precisa dela para gravar o vínculo.
    const esquema = new DataSource({ type: 'postgres', ...conn, username: 'owner', password: 'owner-synthetic', entities: [AgendaConsultaOrm], synchronize: true, logging: false });
    await esquema.initialize(); await esquema.destroy();
    owner = new Client({ ...conn, user: 'owner', password: 'owner-synthetic' }); await owner.connect();
    await owner.query(`alter table agenda_consultas drop column google_resumo, drop column google_resumo_seq, drop column google_escrita_seq;
      create sequence google_observacoes_seq as bigint;
      grant usage on sequence google_observacoes_seq to public;
      create role app_runtime login password 'runtime-synthetic' nosuperuser nobypassrls;
      alter table agenda_consultas enable row level security;
      alter table agenda_consultas force row level security;
      create policy isolamento_tenant_agenda_consultas on agenda_consultas
        using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
        with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
      grant select, insert, update, delete on agenda_consultas to app_runtime;`);
    await owner.query(`insert into agenda_consultas(id, tenant_id, paciente_id, titulo, inicio_em, fim_em, notificacoes)
      values ($1, $2, $3, 'Legada sintetica', now(), now() + interval '1 hour', $4)`,
    [legada, tenantA, randomUUID(), { googleCalendar: { sincronizado: true, calendarId: 'primary', eventId: 'legado' } }]);
    await aplicar('up');
    runtime = new DataSource({ type: 'postgres', ...conn, username: 'app_runtime', password: 'runtime-synthetic', entities: [AgendaConsultaOrm], synchronize: false, logging: false });
    await runtime.initialize();
  }, 120000);
  afterAll(async () => { await runtime?.destroy(); await owner?.end(); await container?.stop(); }, 30000);

  it('aditiva: linha existente fica com resumo nulo, sequências 0 e o JSON legado intacto', async () => {
    expect(await lerColunas(legada)).toEqual(expect.objectContaining({
      google_resumo: null, google_resumo_seq: '0', google_escrita_seq: '0',
      notificacoes: { googleCalendar: { sincronizado: true, calendarId: 'primary', eventId: 'legado' } }
    }));
  });

  it('R4-709-13: alocações concorrentes do runtime são estritamente crescentes e sem repetição', async () => {
    const id = await criarConsulta(tenantA);
    const numeros = await Promise.all(Array.from({ length: 12 }, () =>
      noTenant(tenantA, (gerenciador) => alocarSeqEscritaGoogle(gerenciador, tenantA, id))));
    expect([...numeros].map(Number).sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect((await lerColunas(id)).google_escrita_seq).toBe('12');
  });

  it('R4-709-13: a segunda alocação espera o commit da primeira (lock da linha) e vê o número dela', async () => {
    const id = await criarConsulta(tenantA);
    let liberar!: () => void;
    const segurando = new Promise<void>((resolver) => { liberar = resolver; });
    const primeira = noTenant(tenantA, async (gerenciador) => {
      const seq = await alocarSeqEscritaGoogle(gerenciador, tenantA, id);
      await segurando;
      return seq;
    });
    await new Promise((resolver) => setTimeout(resolver, 200));
    let segundaTerminou = false;
    const segunda = noTenant(tenantA, (gerenciador) => alocarSeqEscritaGoogle(gerenciador, tenantA, id)).then((seq) => { segundaTerminou = true; return seq; });
    await new Promise((resolver) => setTimeout(resolver, 300));
    expect(segundaTerminou).toBe(false);
    liberar();
    expect(await primeira).toBe('1');
    expect(await segunda).toBe('2');
  });

  it('FORCE RLS: outro tenant não aloca, não grava vínculo nem resumo na consulta alheia', async () => {
    const id = await criarConsulta(tenantA);
    await expect(noTenant(tenantB, (gerenciador) => alocarSeqEscritaGoogle(gerenciador, tenantB, id)))
      .rejects.toThrow('Sequencia da escrita Google indisponivel.');
    await expect(noTenant(tenantB, (gerenciador) => alocarSeqEscritaGoogle(gerenciador, tenantA, id)))
      .rejects.toThrow('Sequencia da escrita Google indisponivel.');
    await noTenant(tenantB, (gerenciador) => gerenciador.query(
      `UPDATE agenda_consultas SET google_resumo = '{"sincronizado":true}'::jsonb, google_resumo_seq = 99, google_event_id = 'forjado' WHERE id = $1`, [id]));
    expect(await lerColunas(id)).toEqual(expect.objectContaining({ google_resumo: null, google_resumo_seq: '0', google_escrita_seq: '0', google_event_id: null }));
  });

  it('R4-709-10: save do ORM com cópia antiga não apaga vínculo, resumo nem sequências gravados depois da leitura', async () => {
    const id = await criarConsulta(tenantA);
    const copiaAntiga = await noTenant(tenantA, (gerenciador) => gerenciador.getRepository(AgendaConsultaOrm).findOneByOrFail({ id, tenantId: tenantA }));
    await noTenant(tenantA, async (gerenciador) => {
      const atual = await gerenciador.getRepository(AgendaConsultaOrm).findOneOrFail({ where: { id, tenantId: tenantA }, lock: { mode: 'pessimistic_write' } });
      const escrita = iniciarEscritaGoogle(atual, (consulta) => ({ inicioEm: consulta.inicioEm, fimEm: consulta.fimEm }), await alocarSeqEscritaGoogle(gerenciador, tenantA, id));
      await registrarResultadoGoogle(gerenciador, tenantA, atual, { sincronizado: true, calendarId: 'primary', eventId: 'event-sintetico' }, escrita);
    });
    // Outro escritor (confirmação, lembrete) grava a partir da cópia lida antes do resultado do Google.
    await noTenant(tenantA, (gerenciador) => gerenciador.getRepository(AgendaConsultaOrm).save({
      ...copiaAntiga,
      googleEventId: undefined,
      notificacoes: { confirmacaoPaciente: { status: 'confirmada' } }
    }));
    expect(await lerColunas(id)).toEqual(expect.objectContaining({
      google_calendar_id: 'primary',
      google_event_id: 'event-sintetico',
      // R4-798-26: a coluna guarda também a marca do conteúdo confirmado, que não sai na leitura.
      google_resumo: { sincronizado: true, calendarId: 'primary', eventId: 'event-sintetico', conteudo: expect.stringMatching(/^[0-9a-f]{64}$/) },
      google_resumo_seq: '1',
      google_escrita_seq: '1',
      notificacoes: { confirmacaoPaciente: { status: 'confirmada' } }
    }));
  });

  /** Executa um arquivo de scripts/sql como no psql interativo (sem as linhas de meta-comando); devolve cada resultado. */
  async function rodarArquivoCompleto(cliente: Client, arquivo: string): Promise<Array<Array<Record<string, unknown>>>> {
    const sql = readFileSync(join(__dirname, '../../../../scripts/sql', arquivo), 'utf8')
      .split('\n').filter((linha) => !linha.startsWith('\\')).join('\n');
    const resultados = (await cliente.query(sql)) as unknown as Array<{ rows: Array<Record<string, unknown>> }>;
    return resultados.map((resultado) => resultado.rows);
  }
  /** O último SELECT do arquivo (as contagens). */
  async function rodarArquivo(cliente: Client, arquivo: string): Promise<Record<string, unknown>> {
    const resultados = await rodarArquivoCompleto(cliente, arquivo);
    return resultados[resultados.length - 1][0];
  }
  const ler = (consultaId: string, tenantId: string) => noTenant(tenantId, async (gerenciador) => resumoGoogleDaConsulta(
    await gerenciador.getRepository(AgendaConsultaOrm).findOneByOrFail({ id: consultaId, tenantId })));
  const escrever = (consultaId: string, tenantId: string, google: Parameters<typeof registrarResultadoGoogle>[3]) => noTenant(tenantId, async (gerenciador) => {
    const atual = await gerenciador.getRepository(AgendaConsultaOrm).findOneOrFail({ where: { id: consultaId, tenantId }, lock: { mode: 'pessimistic_write' } });
    const escrita = iniciarEscritaGoogle(atual, (consulta) => ({ inicioEm: consulta.inicioEm, fimEm: consulta.fimEm }), await alocarSeqEscritaGoogle(gerenciador, tenantId, consultaId));
    await registrarResultadoGoogle(gerenciador, tenantId, atual, google, escrita);
  });
  /** Escritor da versão anterior: grava o resumo só no JSON (troca a chave googleCalendar). */
  const escritorAnterior = (consultaId: string, tenantId: string, resumo: unknown) => noTenant(tenantId, (gerenciador) => gerenciador.query(
    `UPDATE agenda_consultas SET notificacoes = notificacoes || jsonb_build_object('googleCalendar', $2::jsonb),
       payload = payload || jsonb_build_object('googleCalendar', $2::jsonb), atualizado_em = now() WHERE id = $1`, [consultaId, resumo]));

  it('R4-709-19/21/25/30: espelho sem número e sem o marcador da v5; save velho não muda a leitura', async () => {
    const id = await criarConsulta(tenantA);
    await noTenant(tenantA, (gerenciador) => gerenciador.query(
      `UPDATE agenda_consultas SET notificacoes = '{"lembrete":{"enviado":true},"googleCalendarSeq":"4"}'::jsonb,
         payload = '{"origem":"sintetica","googleCalendarSeq":"4"}'::jsonb WHERE id = $1`, [id]));
    const copiaAntiga = await noTenant(tenantA, (gerenciador) => gerenciador.getRepository(AgendaConsultaOrm).findOneByOrFail({ id, tenantId: tenantA }));
    const espelho = { sincronizado: true as const, calendarId: 'primary', eventId: 'event-espelho' };
    await escrever(id, tenantA, espelho);
    const linha = (await owner.query('select notificacoes, payload from agenda_consultas where id = $1', [id])).rows[0];
    expect(linha.notificacoes).toEqual({ lembrete: { enviado: true }, googleCalendar: espelho });
    expect(linha.payload).toEqual({ origem: 'sintetica', googleCalendar: espelho });
    await noTenant(tenantA, (gerenciador) => gerenciador.getRepository(AgendaConsultaOrm).save({ ...copiaAntiga }));
    expect(await ler(id, tenantA)).toEqual(espelho);
  });

  it('R4-709-31: consulta legada adotada ganha número; save com retrato anterior ao vínculo não desfaz a correção', async () => {
    const id = await criarConsulta(tenantA);
    const ausenteLegado = { googleCalendar: { sincronizado: false, motivo: 'evento_google_ausente' } };
    await owner.query('UPDATE agenda_consultas SET notificacoes = $2, payload = $2 WHERE id = $1', [id, ausenteLegado]);
    const retratoDoLembrete = await noTenant(tenantA, (gerenciador) => gerenciador.getRepository(AgendaConsultaOrm).findOneByOrFail({ id, tenantId: tenantA }));
    await noTenant(tenantA, async (gerenciador) => {
      const atual = await gerenciador.getRepository(AgendaConsultaOrm).findOneOrFail({ where: { id, tenantId: tenantA }, lock: { mode: 'pessimistic_write' } });
      await gravarVinculoGoogle(gerenciador, tenantA, atual, { calendarId: 'primary', eventId: 'event-adotado' });
      expect(await reconhecerVinculoAdotadoGoogle(gerenciador, tenantA, atual)).toBe(true);
    });
    await noTenant(tenantA, (gerenciador) => gerenciador.getRepository(AgendaConsultaOrm).save({ ...retratoDoLembrete }));
    const desatualizado = { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO };
    expect(await ler(id, tenantA)).toEqual(desatualizado);
    expect(await lerColunas(id)).toEqual(expect.objectContaining({
      google_event_id: 'event-adotado', google_resumo: desatualizado, google_resumo_seq: '1', google_escrita_seq: '1',
      notificacoes: ausenteLegado
    }));
  });

  it('R4-709-22/26/27/28/32/35/36/37: captura na entrada do rollback, reconciliação só do que mudou, falha fechada sem visibilidade global', async () => {
    const sucesso = (eventId: string) => ({ sincronizado: true as const, calendarId: 'primary', eventId });
    const falha = { sincronizado: false as const, motivo: 'falha_google_calendar', erro: 'HTTP 503 sintetico' };
    const ausente = { sincronizado: false, motivo: 'evento_google_ausente' };
    // X: resultado normal. Z (R4-709-26): coluna com falha e JSON com "ausente" de um save velho, antes do rollback.
    // Y e W: outro tenant; W com vínculo.
    const x = await criarConsulta(tenantA), z = await criarConsulta(tenantA);
    const y = await criarConsulta(tenantB), w = await criarConsulta(tenantB);
    await escrever(x, tenantA, sucesso('event-x'));
    await noTenant(tenantA, (gerenciador) => gerenciador.query(`UPDATE agenda_consultas SET notificacoes = $2, payload = $2 WHERE id = $1`, [z, { googleCalendar: ausente }]));
    const retratoZ = await noTenant(tenantA, (gerenciador) => gerenciador.getRepository(AgendaConsultaOrm).findOneByOrFail({ id: z, tenantId: tenantA }));
    await escrever(z, tenantA, falha);
    await noTenant(tenantA, (gerenciador) => gerenciador.getRepository(AgendaConsultaOrm).save({ ...retratoZ }));
    expect(await ler(z, tenantA)).toEqual(falha);
    await escrever(y, tenantB, sucesso('event-y'));
    await escrever(w, tenantB, sucesso('event-w'));
    // W2/W3 (R4-709-41): como W, mas a consulta já foi concluída ou cancelada (encerrada; o roteiro não manda remarcar).
    const w2 = await criarConsulta(tenantB), w3 = await criarConsulta(tenantB);
    await escrever(w2, tenantB, sucesso('event-w2'));
    await escrever(w3, tenantB, sucesso('event-w3'));
    await noTenant(tenantB, (gerenciador) => gerenciador.query(`UPDATE agenda_consultas SET status = 'concluida' WHERE id = $1`, [w2]));
    await noTenant(tenantB, (gerenciador) => gerenciador.query(`UPDATE agenda_consultas SET status = 'cancelada' WHERE id = $1`, [w3]));
    // S (R4-709-32): vínculo com falha na coluna; a versão anterior reprocessa com sucesso (sem motivo).
    const s = await criarConsulta(tenantB);
    await escrever(s, tenantB, sucesso('event-s'));
    await escrever(s, tenantB, falha);
    // N1/N2 (R4-709-36): JSON legado com null (o leitor anterior cai no payload) e com escalar inválido.
    const n1 = await criarConsulta(tenantA), n2 = await criarConsulta(tenantB);
    await escrever(n1, tenantA, falha);
    await escrever(n2, tenantB, falha);
    // I1/I2 (R4-709-56): pendência de envio incerto (POST saiu e a resposta se perdeu), sem vínculo. I1 cancelada.
    const perdida = { sincronizado: false as const, motivo: 'falha_google_calendar', erro: 'rede sintetica', envioIncerto: true as const };
    const i1 = await criarConsulta(tenantA), i2 = await criarConsulta(tenantB);
    await escrever(i1, tenantA, perdida);
    await escrever(i2, tenantB, perdida);
    await noTenant(tenantA, (gerenciador) => gerenciador.query(`UPDATE agenda_consultas SET status = 'cancelada' WHERE id = $1`, [i1]));
    const incertaI1 = await ler(i1, tenantA), incertaI2 = await ler(i2, tenantB);
    expect(incertaI1).toEqual(expect.objectContaining({ erro: ERRO_EVENTO_GOOGLE_INCERTO }));
    // V (R4-709-35): marcador da v5 restaurado por um save com retrato antigo, depois da escrita da v7.
    const v = await criarConsulta(tenantA);
    await escrever(v, tenantA, sucesso('event-v'));
    await noTenant(tenantA, (gerenciador) => gerenciador.query(
      `UPDATE agenda_consultas SET notificacoes = notificacoes || '{"googleCalendarSeq":"4"}'::jsonb,
         payload = payload || '{"googleCalendarSeq":"4"}'::jsonb WHERE id = $1`, [v]));

    // Entrada do rollback: captura (escritores parados), depois a versão anterior entra no ar.
    expect(await rodarArquivo(owner, 'capturar-resumo-google-pre-rollback.sql')).toEqual(expect.objectContaining({ consultas_capturadas: expect.anything(), marcadores_v5_removidos: expect.anything() }));
    await owner.query('COMMIT');
    // R4-709-35: o código anterior não recebe o marcador; resumos e demais chaves ficam.
    const linhaV = (await owner.query('select notificacoes, payload from agenda_consultas where id = $1', [v])).rows[0];
    expect(linhaV.notificacoes).toEqual({ googleCalendar: sucesso('event-v') });
    expect(linhaV.payload).toEqual(expect.objectContaining({ googleCalendar: sucesso('event-v') }));
    expect(linhaV.payload).not.toHaveProperty('googleCalendarSeq');
    // Inclui a linha do teste R4-709-30, cujo save com retrato antigo restaurou o marcador.
    expect((await owner.query(`select count(*)::int as total from agenda_consultas
      where notificacoes ? 'googleCalendarSeq' or payload ? 'googleCalendarSeq'`)).rows[0].total).toBe(0);
    const falhaA = { sincronizado: false, motivo: 'google_calendar_indisponivel' };
    const falhaB = { sincronizado: false, motivo: 'falha_google_calendar', erro: 'HTTP 500 sintetico' };
    await escritorAnterior(x, tenantA, falhaA);
    // Z: só a confirmação do paciente muda (atualizado_em novo, resumo legado igual ao capturado).
    await noTenant(tenantA, (gerenciador) => gerenciador.query(
      `UPDATE agenda_consultas SET notificacoes = notificacoes || '{"confirmacaoPaciente":{"status":"confirmada"}}'::jsonb, atualizado_em = now() WHERE id = $1`, [z]));
    await escritorAnterior(w, tenantB, ausente);
    await escritorAnterior(w2, tenantB, ausente);
    await escritorAnterior(w3, tenantB, ausente);
    // R4-709-56: o código anterior cancela I1 sem chamar o Google (grava "ausente") e reprocessa I2 com falha.
    await escritorAnterior(i1, tenantA, ausente);
    await escritorAnterior(i2, tenantB, falhaA);
    // R4-709-27 (ensaio): última escrita legada no fim da janela, antes do ponto de corte.
    await escritorAnterior(x, tenantA, falhaB);
    await escritorAnterior(s, tenantB, sucesso('event-s'));
    const falhaN1 = { sincronizado: false, motivo: 'google_calendar_indisponivel', erro: 'sintetico N1' };
    await noTenant(tenantA, (gerenciador) => gerenciador.query(
      `UPDATE agenda_consultas SET notificacoes = notificacoes || '{"googleCalendar":null}'::jsonb,
         payload = payload || jsonb_build_object('googleCalendar', $2::jsonb) WHERE id = $1`, [n1, falhaN1]));
    await noTenant(tenantB, (gerenciador) => gerenciador.query(
      `UPDATE agenda_consultas SET notificacoes = notificacoes || '{"googleCalendar":"texto"}'::jsonb WHERE id = $1`, [n2]));

    // R4-709-28: papel runtime no contexto de A não reconcilia só A; o PostgreSQL recusa e nada muda.
    await owner.query('GRANT SELECT ON manutencao_r4_709_resumo_google_pre_rollback TO app_runtime');
    const runtimeCliente = new Client({ ...conn, user: 'app_runtime', password: 'runtime-synthetic' });
    await runtimeCliente.connect();
    try {
      await runtimeCliente.query("select set_config('app.tenant_id', $1, false)", [tenantA]);
      await expect(rodarArquivo(runtimeCliente, 'reconciliar-resumo-google-pos-rollback.sql')).rejects.toThrow(/row-level security/);
      await runtimeCliente.query('ROLLBACK');
    } finally {
      await runtimeCliente.end();
    }
    expect(await ler(x, tenantA)).toEqual(sucesso('event-x'));

    // Volta (papel de manutenção): X, S e N1, que a versão anterior realmente regravou, mudam; W e N2 ficam para
    // conferir e são listados (R4-709-37), sem conteúdo do resumo.
    const resultados = await rodarArquivoCompleto(owner, 'reconciliar-resumo-google-pos-rollback.sql');
    expect(resultados[resultados.length - 1][0]).toEqual({ consultas_reconciliadas: '3', mantidas_para_conferir: '6' });
    const lista = resultados[resultados.length - 2];
    expect(lista).toHaveLength(6);
    // R4-709-41: a situação separa a recuperação (aberta) do registro operacional (encerrada).
    expect(lista).toEqual(expect.arrayContaining([
      { tenant_id: tenantB, consulta_id: w, conferir: 'evento_ausente_com_vinculo', situacao: 'aberta' },
      { tenant_id: tenantB, consulta_id: w2, conferir: 'evento_ausente_com_vinculo', situacao: 'encerrada' },
      { tenant_id: tenantB, consulta_id: w3, conferir: 'evento_ausente_com_vinculo', situacao: 'encerrada' },
      { tenant_id: tenantB, consulta_id: n2, conferir: 'resumo_legado_invalido', situacao: 'aberta' },
      { tenant_id: tenantA, consulta_id: i1, conferir: 'envio_google_incerto', situacao: 'encerrada' },
      { tenant_id: tenantB, consulta_id: i2, conferir: 'envio_google_incerto', situacao: 'aberta' }
    ]));
    await owner.query('COMMIT');
    expect(await ler(x, tenantA)).toEqual(falhaB);
    expect(await ler(s, tenantB)).toEqual(sucesso('event-s'));
    expect(await ler(n1, tenantA)).toEqual(falhaN1);
    expect(await ler(n2, tenantB)).toEqual(falha);
    expect(await ler(z, tenantA)).toEqual(falha);
    expect(await ler(y, tenantB)).toEqual(sucesso('event-y'));
    expect(await ler(w, tenantB)).toEqual(sucesso('event-w'));
    // R4-709-56: a pendência fica na coluna (a Agenda e a Central seguem conferindo o evento de id determinístico).
    expect(await ler(i1, tenantA)).toEqual(incertaI1);
    expect(await ler(i2, tenantB)).toEqual(incertaI2);
    expect((await lerColunas(x)).google_resumo_seq).toBe('1');
    // Idempotente.
    expect(await rodarArquivo(owner, 'reconciliar-resumo-google-pos-rollback.sql')).toEqual({ consultas_reconciliadas: '0', mantidas_para_conferir: '6' });
    await owner.query('ROLLBACK');
    // A captura não é sobrescrita por uma segunda execução.
    await expect(rodarArquivo(owner, 'capturar-resumo-google-pre-rollback.sql')).rejects.toThrow(/already exists/);
    await owner.query('ROLLBACK');
    await owner.query('DROP TABLE manutencao_r4_709_resumo_google_pre_rollback');
  });

  it('rollback recusa depois de qualquer uso do estado do Google', async () => {
    await expect(aplicar('down')).rejects.toThrow(/Rollback recusado/);
    expect((await owner.query(`select count(*)::int as total from information_schema.columns
      where table_name = 'agenda_consultas' and column_name in ('google_escrita_seq', 'google_resumo_seq')`)).rows[0].total).toBe(2);
  });
});
