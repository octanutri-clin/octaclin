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
  iniciarEscritaGoogle,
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
    // A tabela nasce do próprio ORM e perde as colunas da 1090: a migration é aplicada sobre o esquema anterior.
    const esquema = new DataSource({ type: 'postgres', ...conn, username: 'owner', password: 'owner-synthetic', entities: [AgendaConsultaOrm], synchronize: true, logging: false });
    await esquema.initialize(); await esquema.destroy();
    owner = new Client({ ...conn, user: 'owner', password: 'owner-synthetic' }); await owner.connect();
    await owner.query(`alter table agenda_consultas drop column google_resumo, drop column google_resumo_seq, drop column google_escrita_seq;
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
      google_resumo: { sincronizado: true, calendarId: 'primary', eventId: 'event-sintetico' },
      google_resumo_seq: '1',
      google_escrita_seq: '1',
      notificacoes: { confirmacaoPaciente: { status: 'confirmada' } }
    }));
  });

  it('R4-709-19/21/22/25: espelho sem número; save velho e código anterior não mudam a leitura; reconciliação depois do rollback', async () => {
    const id = await criarConsulta(tenantA);
    const intocada = await criarConsulta(tenantB);
    await noTenant(tenantA, (gerenciador) => gerenciador.query(
      `UPDATE agenda_consultas SET notificacoes = '{"lembrete":{"enviado":true}}'::jsonb, payload = '{"origem":"sintetica"}'::jsonb WHERE id = $1`, [id]));
    const copiaAntiga = await noTenant(tenantA, (gerenciador) => gerenciador.getRepository(AgendaConsultaOrm).findOneByOrFail({ id, tenantId: tenantA }));
    const escrever = (consultaId: string, tenantId: string, eventId: string) => noTenant(tenantId, async (gerenciador) => {
      const atual = await gerenciador.getRepository(AgendaConsultaOrm).findOneOrFail({ where: { id: consultaId, tenantId }, lock: { mode: 'pessimistic_write' } });
      const escrita = iniciarEscritaGoogle(atual, (consulta) => ({ inicioEm: consulta.inicioEm, fimEm: consulta.fimEm }), await alocarSeqEscritaGoogle(gerenciador, tenantId, consultaId));
      await registrarResultadoGoogle(gerenciador, tenantId, atual, { sincronizado: true, calendarId: 'primary', eventId }, escrita);
    });
    await escrever(id, tenantA, 'event-espelho');
    await escrever(intocada, tenantB, 'event-intocado');
    const espelho = { sincronizado: true, calendarId: 'primary', eventId: 'event-espelho' };
    const linha = (await owner.query('select notificacoes, payload from agenda_consultas where id = $1', [id])).rows[0];
    expect(linha.notificacoes).toEqual({ lembrete: { enviado: true }, googleCalendar: espelho });
    expect(linha.payload).toEqual({ origem: 'sintetica', googleCalendar: espelho });
    const ler = (consultaId: string, tenantId: string) => noTenant(tenantId, async (gerenciador) => resumoGoogleDaConsulta(
      await gerenciador.getRepository(AgendaConsultaOrm).findOneByOrFail({ id: consultaId, tenantId })));
    // Save com retrato anterior ao resumo (lembrete, WhatsApp): a leitura continua na coluna.
    await noTenant(tenantA, (gerenciador) => gerenciador.getRepository(AgendaConsultaOrm).save({ ...copiaAntiga }));
    expect(await ler(id, tenantA)).toEqual(espelho);
    // Rollback de código: a versão anterior grava a falha só no JSON (troca a chave googleCalendar).
    const inicioRollback = (await owner.query('select now() as agora')).rows[0].agora as Date;
    const falhaAntiga = { sincronizado: false, motivo: 'google_calendar_indisponivel' };
    await noTenant(tenantA, (gerenciador) => gerenciador.query(
      `UPDATE agenda_consultas SET notificacoes = notificacoes || jsonb_build_object('googleCalendar', $2::jsonb), atualizado_em = now() WHERE id = $1`, [id, falhaAntiga]));
    expect(await ler(id, tenantA)).toEqual(espelho);
    // Retorno: a reconciliação fora de banda (papel que enxerga todos os tenants) traz o JSON para a coluna.
    const sql = readFileSync(join(__dirname, '../../../../scripts/sql/reconciliar-resumo-google-pos-rollback.sql'), 'utf8')
      .replace(":'inicio_rollback'", '$1');
    const resultado = await owner.query(sql, [inicioRollback]);
    expect(resultado.rowCount).toBe(1);
    expect(await ler(id, tenantA)).toEqual(falhaAntiga);
    expect((await lerColunas(id)).google_resumo_seq).toBe('1');
    expect(await ler(intocada, tenantB)).toEqual({ sincronizado: true, calendarId: 'primary', eventId: 'event-intocado' });
    // Idempotente: rodar de novo não muda nada.
    expect((await owner.query(sql, [inicioRollback])).rowCount).toBe(0);
  });

  it('rollback recusa depois de qualquer uso do estado do Google', async () => {
    await expect(aplicar('down')).rejects.toThrow(/Rollback recusado/);
    expect((await owner.query(`select count(*)::int as total from information_schema.columns
      where table_name = 'agenda_consultas' and column_name like 'google_%seq'`)).rows[0].total).toBe(2);
  });
});
