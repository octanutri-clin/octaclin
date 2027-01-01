import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { DataSource, DataSourceOptions, EntityManager } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { RegistrosFinanceiros1720000001096 } from '../../../infraestrutura/banco-dados/migracoes/1720000001096-RegistrosFinanceiros';
import { DestinosGoogleConsulta1720000001098 } from '../../../infraestrutura/banco-dados/migracoes/1720000001098-DestinosGoogleConsulta';
import { RemocoesGoogleAgenda1720000001097 } from '../../../infraestrutura/banco-dados/migracoes/1720000001097-RemocoesGoogleAgenda';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ServicoPacientes } from '../../pacientes/aplicacao/servico-pacientes';
import { alocarSeqEscritaGoogle, ERRO_EVENTO_GOOGLE_INCERTO } from './escrita-google';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { limparAgendaDaFicha, PROVAS_DO_DIA, TABELAS_CLINICAS_DA_CONSULTA } from './limpar-agenda-ficha';
import { ProcessadorLimpezaAgenda } from './processador-limpeza-agenda';
import { ServicoAgenda } from './servico-agenda';
import { ServicoAgendamentoPublico } from './servico-agendamento-publico';
import { ServicoFinanceiroAgenda } from './servico-financeiro-agenda';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;
const bytes = (v: string) => Buffer.from(v, 'utf8');

interface Clinica { tenantId: string; usuarioId: string; profissionalId: string }

suite('CV-03 P6: limpeza da agenda e registro financeiro em PostgreSQL descartável', () => {
  const envAntes = { ...process.env };
  let container: StartedTestContainer, owner: DataSource, runtime: DataSource, executor: ExecutorTenant;
  let processador: ProcessadorLimpezaAgenda, a: Clinica, b: Clinica;
  const agora = new Date('2026-12-24T12:00:00.000Z');
  /** Exatamente 12 meses antes de `agora`. */
  const limite = new Date('2025-12-24T12:00:00.000Z');
  const consultaEm = new Date('2025-06-10T13:00:00.000Z');
  const um = async (sql: string, parametros: unknown[] = []) => (await owner.query(sql, parametros))[0];

  beforeAll(async () => {
    for (const nome of ['DATABASE_URL', 'BANCO_HOST', 'BANCO_PORTA', 'BANCO_USUARIO', 'BANCO_SENHA', 'BANCO_NOME', 'BANCO_SSL', 'BANCO_EXECUTAR_MIGRACOES']) delete process.env[nome];
    container = await new GenericContainer('timescale/timescaledb-ha:pg15')
      .withEnvironment({ POSTGRES_USER: 'octaclin', POSTGRES_PASSWORD: 'octaclin_testcontainers', POSTGRES_DB: 'limpeza_agenda_sintetica' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections', 2)).start();
    const opcoes = {
      ...criarOpcoesTypeOrm(), type: 'postgres', host: container.getHost(), port: container.getMappedPort(5432),
      username: 'octaclin', password: 'octaclin_testcontainers', database: 'limpeza_agenda_sintetica', ssl: false,
      synchronize: false, logging: false, migrationsRun: false
    } as DataSourceOptions;
    owner = await new DataSource(opcoes).initialize();
    await owner.runMigrations();
    await owner.query(`create role limpeza_agenda_runtime with login password 'limpeza_agenda_sintetica' nosuperuser nocreatedb nocreaterole nobypassrls;
      grant usage on schema public to limpeza_agenda_runtime; grant select,insert,update,delete on all tables in schema public to limpeza_agenda_runtime;`);
    runtime = await new DataSource({ ...opcoes, username: 'limpeza_agenda_runtime', password: 'limpeza_agenda_sintetica' } as DataSourceOptions).initialize();
    executor = new ExecutorTenant(runtime);
    processador = new ProcessadorLimpezaAgenda(runtime, executor, new CriptografiaDadosSensiveis());
    a = await criarClinica();
    b = await criarClinica();
  }, 180_000);

  afterAll(async () => {
    try { await runtime?.destroy(); } finally {
      try { await owner?.destroy(); } finally { await container?.stop(); process.env = envAntes; }
    }
  });

  async function criarClinica(): Promise<Clinica> {
    const tenantId = (await um(`insert into tenants(nome,slug) values('Clinica sintetica',$1) returning id`, [randomUUID()])).id;
    const usuarioId = (await um(`insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,$3,'sintetica','Professional') returning id`,
      [tenantId, randomUUID(), bytes('email-sintetico')])).id;
    const profissionalId = (await um('insert into profissionais(tenant_id,usuario_id,nome_criptografado) values($1,$2,$3) returning id',
      [tenantId, usuarioId, new CriptografiaDadosSensiveis().criptografar('Profissional sintetico')])).id;
    return { tenantId, usuarioId, profissionalId };
  }

  const ficha = async (c: Clinica, arquivadoEm: Date | null = limite, status = arquivadoEm ? 'ARCHIVED' : 'ACTIVE') => (await um(
    `insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado,arquivado_em,status_ciclo_vida) values($1,$2,$3,$4,$5) returning id`,
    [c.tenantId, c.profissionalId, bytes('paciente-sintetico'), arquivadoEm, status])).id as string;

  /** Criada com a numeração das escritas, numa clínica sem Google: a resposta da criação ficou gravada. */
  const semGoogle = { google_escritas_respondidas: true, google_escrita_seq: 1, google_resumo_seq: 1, google_resumo: JSON.stringify({ sincronizado: false, motivo: 'configuracao_ausente' }), google_destinos: [] as string[] | null };
  const antiga = { google_destinos: null, google_destinos_seq: null, google_escritas_respondidas: false, google_escrita_seq: 0, google_resumo_seq: 0, google_resumo: null };
  let minuto = 0;
  async function consulta(c: Clinica, pacienteId: string, status: string, extra: Record<string, unknown> = {}): Promise<string> {
    // Horários diferentes: o banco recusa duas consultas abertas do profissional no mesmo horário.
    const inicio = new Date(consultaEm.getTime() + (minuto += 1) * 60_000);
    const linha = {
      tenant_id: c.tenantId, paciente_id: pacienteId, profissional_id: c.profissionalId, titulo: 'Consulta sintetica',
      inicio_em: inicio, fim_em: new Date(inicio.getTime() + 60_000), status, ...semGoogle, ...extra
    } as Record<string, unknown>;
    // Com vínculo ou resposta do Google, a criação saiu para alguma agenda.
    if (!('google_destinos' in extra) && Object.keys(extra).some((c) => c.startsWith('google_'))) linha.google_destinos = ['x'];
    if (linha.google_destinos_seq === undefined) linha.google_destinos_seq = linha.google_destinos && linha.google_escrita_seq;
    const colunas = Object.keys(linha);
    return (await um(`insert into agenda_consultas(${colunas.join(',')}) values(${colunas.map((_, i) => `$${i + 1}`).join(',')}) returning id`,
      Object.values(linha))).id;
  }
  const pago = { valor_centavos: 18000, forma_pagamento: 'pix', status_pagamento: 'pago', pago_em: new Date('2025-06-10T14:00:00.000Z') };
  const serie = async (c: Clinica, pacienteId: string) => (await um(
    `insert into agenda_recorrencias(tenant_id,paciente_id,profissional_id,frequencia,inicio_primeira_ocorrencia,duracao_minutos,criterio_termino,total_ocorrencias)
     values($1,$2,$3,'semanal',$4,60,'contagem',4) returning id`, [c.tenantId, pacienteId, c.profissionalId, consultaEm])).id as string;
  const pacote = async (c: Clinica, pacienteId: string, extra: Record<string, unknown> = {}) => {
    const linha = { tenant_id: c.tenantId, paciente_id: pacienteId, profissional_id: c.profissionalId, titulo: 'Pacote sintetico', sessoes_contratadas: 5, ...extra };
    const colunas = Object.keys(linha);
    return (await um(`insert into pacotes_sessao(${colunas.join(',')}) values(${colunas.map((_, i) => `$${i + 1}`).join(',')}) returning id`, Object.values(linha))).id as string;
  };
  const solicitacao = async (c: Clinica, extra: Record<string, unknown>) => {
    const linha = {
      tenant_id: c.tenantId, profissional_id: c.profissionalId, inicio_em: consultaEm, fim_em: new Date(consultaEm.getTime() + 60_000),
      nome_criptografado: bytes('nome'), contato_criptografado: bytes('contato'), expira_em: limite, ...extra
    };
    const colunas = Object.keys(linha);
    return (await um(`insert into agenda_solicitacoes(${colunas.join(',')}) values(${colunas.map((_, i) => `$${i + 1}`).join(',')}) returning id`, Object.values(linha))).id as string;
  };
  const evolucao = (c: Clinica, pacienteId: string, consultaId: string | null, criadoEm = consultaEm) => owner.query(
    `insert into evolucoes_clinicas(tenant_id,paciente_id,autor_usuario_id,conteudo_criptografado,consulta_id,criado_em,atualizado_em) values($1,$2,$3,$4,$5,$6,$6)`,
    [c.tenantId, pacienteId, c.usuarioId, bytes('evolucao'), consultaId, criadoEm]);
  const ids = async (tabela: string, pacienteId: string) =>
    (await owner.query(`select id from ${tabela} where paciente_id=$1`, [pacienteId])).map((l: { id: string }) => l.id).sort();
  const registros = (c: Clinica) => owner.query(
    `select origem, situacao, referencia_em, profissional_id, codigo_pagador, valor_centavos, forma_pagamento, status_pagamento, pago_em
     from registros_financeiros where tenant_id=$1 order by referencia_em`, [c.tenantId]);

  beforeEach(async () => {
    await owner.query(`truncate registros_financeiros, agenda_solicitacoes, evolucoes_clinicas, agenda_consultas, agenda_recorrencias, pacotes_sessao cascade`);
    await owner.query('update pacientes set arquivado_em=null');
  });

  it('apaga cancelada, falta e a que nunca aconteceu; a concluída e a futura ficam', async () => {
    const p = await ficha(a);
    for (const status of ['cancelada', 'falta', 'agendada', 'reagendada']) await consulta(a, p, status);
    const ficam = [
      await consulta(a, p, 'concluida'),
      await consulta(a, p, 'agendada', { inicio_em: new Date('2027-01-10T13:00:00Z'), fim_em: new Date('2027-01-10T14:00:00Z') })
    ];
    const resultado = await processador.limpar(agora);
    expect(await ids('agenda_consultas', p)).toEqual(ficam.sort());
    expect(resultado).toMatchObject({ fichas: 1, consultasApagadas: 4, registrosFinanceiros: 0, completa: true });
  });

  it('só alcança ficha arquivada há 12 meses completos; restaurar zera a contagem', async () => {
    const nova = await ficha(a, new Date(limite.getTime() + 1));
    const ativa = await ficha(a, null);
    const pendente = await ficha(a, limite, 'DELETION_PENDING');
    const eliminada = await ficha(a, limite, 'DELETED');
    const retida = await ficha(a, limite, 'RETENTION_HELD');
    for (const p of [nova, ativa, pendente, eliminada, retida]) await consulta(a, p, 'cancelada');
    await processador.limpar(agora);
    for (const p of [nova, ativa, pendente, eliminada]) expect(await ids('agenda_consultas', p)).toHaveLength(1);
    expect(await ids('agenda_consultas', retida)).toEqual([]);
  });

  it('copia data, valor, forma e situação antes de apagar, sem apontar a ficha', async () => {
    const p = await ficha(a);
    const inicio = new Date('2025-05-05T13:00:00.000Z');
    await consulta(a, p, 'falta', { ...pago, inicio_em: inicio, fim_em: new Date(inicio.getTime() + 60_000), titulo: 'Titulo privado', observacoes: 'Texto privado' });
    await consulta(a, p, 'cancelada', { valor_centavos: 9000 });
    await consulta(a, p, 'falta', { status_pagamento: 'isento' });
    await consulta(a, p, 'falta');
    await processador.limpar(agora);
    const copias = await registros(a);
    const codigo = new CriptografiaDadosSensiveis().gerarCodigoPagador(a.tenantId, p);
    expect(copias[0]).toEqual({
      origem: 'consulta', situacao: 'falta', referencia_em: inicio, profissional_id: a.profissionalId, codigo_pagador: codigo,
      valor_centavos: 18000, forma_pagamento: 'pix', status_pagamento: 'pago', pago_em: pago.pago_em
    });
    expect(copias.map((l: { situacao: string; valor_centavos: number; status_pagamento: string }) => [l.situacao, l.valor_centavos, l.status_pagamento])).toEqual([
      ['falta', 18000, 'pago'], ['cancelada', 9000, 'pendente'], ['falta', 0, 'isento']
    ]);
    const cru = JSON.stringify(await owner.query('select * from registros_financeiros'));
    expect(cru).not.toContain(p);
    expect(cru).not.toContain('privado');
  });

  it('mantém a consulta em aberto que pode ter acontecido: paga, ligada ao prontuário ou com registro clínico no dia', async () => {
    const p = await ficha(a);
    const paga = await consulta(a, p, 'agendada', pago);
    const ligada = await consulta(a, p, 'falta');
    await evolucao(a, p, ligada, new Date('2025-08-01T13:00:00Z'));
    // 22h de 01/09 em São Paulo já é 02/09 em UTC: vale o dia da consulta.
    const noDia = await consulta(a, p, 'agendada', { inicio_em: new Date('2025-09-02T01:00:00Z'), fim_em: new Date('2025-09-02T01:30:00Z') });
    await evolucao(a, p, null, new Date('2025-09-01T18:00:00Z'));
    const outroDia = await consulta(a, p, 'agendada', { inicio_em: new Date('2025-09-02T18:00:00Z'), fim_em: new Date('2025-09-02T18:30:00Z') });
    const resultado = await processador.limpar(agora);
    expect(await ids('agenda_consultas', p)).toEqual([paga, ligada, noDia].sort());
    expect(await ids('agenda_consultas', p)).not.toContain(outroDia);
    expect(resultado).toMatchObject({ consultasMantidas: 3 });
    expect(await registros(a)).toEqual([]);
  });

  it('mantém a falta que consumiu sessão de pacote em uso; no pacote cancelado ela sai', async () => {
    const p = await ficha(a);
    const doPacote = { forma_pagamento: 'pacote' };
    const falta = await consulta(a, p, 'falta', { ...doPacote, pacote_id: await pacote(a, p) });
    await consulta(a, p, 'cancelada', { ...doPacote, pacote_id: await pacote(a, p) });
    await consulta(a, p, 'falta', { ...doPacote, pacote_id: await pacote(a, p, { cancelado_em: consultaEm }) });
    await processador.limpar(agora);
    expect(await ids('agenda_consultas', p)).toEqual([falta]);
    expect(await ids('pacotes_sessao', p)).toHaveLength(3);
  });

  it('só apaga consulta com evento no Google quando o cancelamento do evento está provado', async () => {
    const p = await ficha(a);
    const evento = { google_calendar_id: 'cal', google_event_id: 'evt' };
    const resumo = (valor: object, seqResumo: number, seqEscrita: number) => ({ google_resumo: JSON.stringify(valor), google_resumo_seq: seqResumo, google_escrita_seq: seqEscrita });
    const semDestino = { google_destinos: [], google_vinculo_registrado: true };
    await consulta(a, p, 'cancelada', { ...evento, ...resumo({ sincronizado: true }, 2, 2), ...semDestino });
    await consulta(a, p, 'falta', { ...resumo({ sincronizado: false, motivo: 'evento_google_cancelado' }, 1, 1), ...semDestino });
    const ficam = [
      // R4-779-01: "sincronizado" pode ser a criação, e o cancelamento ter vindo de fora: só a lista de destinos diz.
      await consulta(a, p, 'cancelada', { ...evento, ...resumo({ sincronizado: true }, 1, 1) }),
      await consulta(a, p, 'falta', resumo({ sincronizado: false, motivo: 'evento_google_cancelado' }, 1, 1)),
      await consulta(a, p, 'cancelada', { ...antiga, ...evento }),
      await consulta(a, p, 'cancelada', { ...evento, ...resumo({ sincronizado: true }, 1, 2) }),
      await consulta(a, p, 'cancelada', { ...evento, ...resumo({ sincronizado: false, motivo: 'falha_google_calendar' }, 2, 2) }),
      await consulta(a, p, 'falta', { ...evento, ...resumo({ sincronizado: true }, 1, 1) }),
      // Envio sem resposta: o evento pode existir mesmo sem vínculo gravado.
      await consulta(a, p, 'falta', resumo({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO, envioIncertoEm: '2025-06-10T13:00:00Z' }, 1, 1)),
      // Escrita alocada e resultado nunca gravado.
      await consulta(a, p, 'cancelada', { google_escrita_seq: 1, google_resumo_seq: 0, google_resumo: null }),
      // Falha antiga, de antes da numeração das escritas.
      await consulta(a, p, 'falta', { ...antiga, notificacoes: JSON.stringify({ googleCalendar: { sincronizado: false, motivo: 'falha_google_calendar' } }) })
    ];
    const resultado = await processador.limpar(agora);
    expect(await ids('agenda_consultas', p)).toEqual(ficam.sort());
    expect(resultado).toMatchObject({ consultasApagadas: 2, consultasMantidas: 9 });
  });

  it('R4-756-01 e R4-779-01: consulta anterior ao registro dos destinos não sai sozinha, nem cancelada com vínculo', async () => {
    const p = await ficha(a);
    const resumo = (valor: object, seq: number) => ({ google_resumo: JSON.stringify(valor), google_resumo_seq: seq, google_escrita_seq: seq });
    const ficam = [
      await consulta(a, p, 'cancelada', { ...antiga, google_calendar_id: 'cal', google_event_id: 'evt', ...resumo({ sincronizado: true }, 1) }),
      // O evento de id fixo foi excluído numa agenda; ninguém sabe se foi a única (R4-779-01).
      await consulta(a, p, 'falta', { ...antiga, ...resumo({ sincronizado: false, motivo: 'evento_google_cancelado' }, 1) }),
      // Sem id e sem resumo: a criação pode ter chegado ao Google e a resposta nunca ter sido gravada.
      await consulta(a, p, 'cancelada', antiga),
      await consulta(a, p, 'falta', antiga),
      await consulta(a, p, 'agendada', antiga),
      await consulta(a, p, 'falta', { ...antiga, notificacoes: JSON.stringify({ googleCalendar: { sincronizado: false, motivo: 'configuracao_ausente' } }) }),
      // Cancelada depois, pela versão nova: "ausente" só diz que não havia id gravado.
      await consulta(a, p, 'cancelada', { ...antiga, ...resumo({ sincronizado: false, motivo: 'evento_google_ausente' }, 1) }),
      await consulta(a, p, 'cancelada', { ...antiga, ...resumo({ sincronizado: false, motivo: 'configuracao_ausente' }, 2) })
    ];
    await expect(processador.limpar(agora)).resolves.toMatchObject({ consultasApagadas: 0, consultasMantidas: 8 });
    expect(await ids('agenda_consultas', p)).toEqual(ficam.sort());
  });

  it('R4-756-01: criação interrompida seguida de cancelamento não vira prova de ausência', async () => {
    const p = await ficha(a);
    // O servidor caiu depois do envio: escrita 1 sem resposta. O cancelamento, sem id gravado, conclui "ausente".
    const interrompida = await consulta(a, p, 'cancelada', { google_destinos: ['x'], google_escrita_seq: 1, google_resumo_seq: 0, google_resumo: null });
    const respondida = await consulta(a, p, 'cancelada');
    for (const id of [interrompida, respondida]) {
      const seq = await executor.executar(a.tenantId, (g) => alocarSeqEscritaGoogle(g, a.tenantId, id));
      expect(seq).toBe('2');
      await owner.query(`update agenda_consultas set google_resumo=$2, google_resumo_seq=2 where id=$1`,
        [id, JSON.stringify({ sincronizado: false, motivo: 'evento_google_ausente' })]);
    }
    await expect(processador.limpar(agora)).resolves.toMatchObject({ consultasApagadas: 1, consultasMantidas: 1 });
    expect(await ids('agenda_consultas', p)).toEqual([interrompida]);
  });

  it('R4-779-04: "não achei" ou "cancelado" numa agenda não fala pelas outras que receberam o envio', async () => {
    const p = await ficha(a);
    const ausente = { google_escrita_seq: 2, google_resumo_seq: 2, google_resumo: JSON.stringify({ sincronizado: false, motivo: 'evento_google_ausente' }) };
    const cancelado = { ...ausente, google_resumo: JSON.stringify({ sincronizado: false, motivo: 'evento_google_cancelado' }) };
    const vinculado = { google_calendar_id: 'primary', google_event_id: 'evt', google_vinculo_registrado: true, google_escrita_seq: 2, google_resumo_seq: 2, google_resumo: JSON.stringify({ sincronizado: true }) };
    const ficam = [
      // Enviado, resposta perdida, e a conferência não achou: pode ter sido em outra conta.
      await consulta(a, p, 'cancelada', { ...ausente, google_destinos: ['x'] }),
      await consulta(a, p, 'cancelada', { ...ausente, google_destinos: null }),
      await consulta(a, p, 'cancelada', { ...cancelado, google_destinos: ['x', 'y'] }),
      await consulta(a, p, 'cancelada', { ...vinculado, google_destinos: ['x', 'y'] }),
      // R4-779-01: a segunda agenda não foi identificada, com vínculo e sem.
      await consulta(a, p, 'cancelada', { ...cancelado, google_destinos: ['x', 'desconhecida'] }),
      await consulta(a, p, 'cancelada', { ...vinculado, google_destinos: ['desconhecida'] }),
      await consulta(a, p, 'cancelada', { ...cancelado, google_destinos: null }),
      // Uma agenda só, e a confirmação não chegou à lista.
      await consulta(a, p, 'cancelada', { ...cancelado, google_destinos: ['x'] }),
      await consulta(a, p, 'cancelada', { ...vinculado, google_destinos: ['x'] }),
      // Lista vazia, e uma versão anterior adotou sem registrar o evento restaurado no Google.
      await consulta(a, p, 'cancelada', { ...vinculado, google_destinos: [], google_vinculo_registrado: null }),
      await consulta(a, p, 'cancelada', { ...vinculado, google_destinos: [], google_vinculo_registrado: null, google_resumo_seq: 0, google_resumo: null }),
      await consulta(a, p, 'cancelada', { ...vinculado, google_destinos: null }),
      // R4-779-07: a última escrita foi de uma versão que não registra destinos.
      await consulta(a, p, 'cancelada', { ...cancelado, google_destinos: ['x'], google_destinos_seq: 1 }),
      await consulta(a, p, 'cancelada', { ...vinculado, google_destinos: ['x'], google_destinos_seq: 1 }),
      await consulta(a, p, 'cancelada', { ...vinculado, google_destinos: [], google_destinos_seq: 1 }),
      await consulta(a, p, 'cancelada', { ...ausente, google_destinos: [], google_destinos_seq: 1 })
    ];
    await consulta(a, p, 'cancelada', { ...ausente, google_destinos: [] });
    await consulta(a, p, 'cancelada', { ...cancelado, google_destinos: [] });
    await consulta(a, p, 'cancelada', { ...vinculado, google_destinos: [] });
    // R4-779-09: número alocado, e a decisão que gravaria o destino nunca passou.
    await consulta(a, p, 'cancelada', { ...ausente, google_resumo_seq: 1, google_destinos: [] });
    await expect(processador.limpar(agora)).resolves.toMatchObject({ consultasApagadas: 4, consultasMantidas: 16 });
    expect(await ids('agenda_consultas', p)).toEqual(ficam.sort());
  });

  it('R4-779-01: consulta anterior à 1098 escrita pela versão nova fica com a história marcada como incompleta', async () => {
    const p = await ficha(a);
    const id = await consulta(a, p, 'cancelada', { ...antiga, google_calendar_id: 'primary', google_event_id: 'evt', google_escrita_seq: 1, google_resumo_seq: 1 });
    await executor.executar(a.tenantId, (g) => alocarSeqEscritaGoogle(g, a.tenantId, id));
    await owner.query(`update agenda_consultas set google_resumo='{"sincronizado":true}', google_resumo_seq=2 where id=$1`, [id]);
    await expect(processador.limpar(agora)).resolves.toMatchObject({ consultasMantidas: 1 });
    expect(await um('select google_destinos d, google_destinos_seq s from agenda_consultas where id=$1', [id])).toEqual({ d: ['desconhecida'], s: '2' });
  });

  it('R4-756-01: a consulta criada pela agenda nasce com a marca, e gravar a entidade velha não a devolve', async () => {
    const p = await ficha(a);
    const marca = (id: string) => um('select google_escritas_respondidas as r from agenda_consultas where id=$1', [id]);
    const salva = await executor.executar(a.tenantId, (g) => g.getRepository(AgendaConsultaOrm).save({
      tenantId: a.tenantId, pacienteId: p, profissionalId: a.profissionalId, titulo: 'x', inicioEm: consultaEm,
      fimEm: new Date(consultaEm.getTime() + 60_000), status: 'agendada', googleEscritasRespondidas: true
    } as Partial<AgendaConsultaOrm>));
    expect(await marca(salva.id as string)).toEqual({ r: true });
    const velha = await executor.executar(a.tenantId, (g) => g.getRepository(AgendaConsultaOrm).findOneByOrFail({ id: salva.id }));
    // Duas escritas seguidas, sem resposta da primeira.
    for (let n = 0; n < 2; n += 1) await executor.executar(a.tenantId, (g) => alocarSeqEscritaGoogle(g, a.tenantId, salva.id as string));
    await executor.executar(a.tenantId, (g) => g.getRepository(AgendaConsultaOrm).save({ ...velha, status: 'cancelada' }));
    expect(await marca(salva.id as string)).toEqual({ r: false });
  });

  it('R4-756-01: a coluna nasce falsa: linha que já existia, ou criada pela versão anterior, não conta como provada', async () => {
    const p = await ficha(a);
    const { id } = await um(`insert into agenda_consultas(tenant_id,paciente_id,titulo,inicio_em,fim_em,status) values($1,$2,'x',$3,$4,'falta') returning id`,
      [a.tenantId, p, consultaEm, new Date(consultaEm.getTime() + 60_000)]);
    expect(await um('select google_escritas_respondidas as n from agenda_consultas where id=$1', [id])).toEqual({ n: false });
  });

  it.each([
    ['evolucoes_clinicas', 'criado_em'], ['anotacoes_voz', 'criado_em'], ['avaliacoes_antropometricas', 'criado_em'],
    ['coletas_exames_laboratoriais', 'criado_em'], ['documentos_emitidos', 'emitido_em'], ['avaliacoes_antropometricas', 'avaliada_em'],
    ['coletas_exames_laboratoriais', 'coletada_em'], ['evolucoes_fotograficas', 'capturada_em'], ['evolucoes_fotograficas', 'criado_em'],
    ['condutas_terapeuticas_versoes', 'criado_em'], ['condutas_terapeuticas_versoes', 'revisada_em'], ['condutas_terapeuticas_versoes', 'publicada_em'],
    ['plano_alimentar_versoes', 'criado_em'], ['plano_alimentar_versoes', 'revisada_em'], ['plano_alimentar_versoes', 'publicada_em'],
    ['registros_analises_factuais', 'criado_em'], ['restricoes_pacientes_revisoes', 'criado_em'], ['avaliacoes_restricoes_revisoes', 'criado_em'],
    ['reconfirmacoes_restricoes', 'atestado_em'], ['gestacoes_pacientes', 'criado_em'], ['referencias_gestacao', 'criado_em'],
    ['solicitacoes_restricoes_pacientes', 'decidido_em'], ['logs_diario_rapido', 'revisado_em'], ['envios_questionario', 'revisado_em'],
    ['plano_alimentar_ativacao_eventos', 'criado_em'], ['arquivos_midia', 'confirmado_em'],
    // R4-756-05: ato sobre um registro que já existia.
    ['evolucoes_clinicas', 'atualizado_em'], ['avaliacoes_antropometricas', 'atualizado_em'], ['avaliacoes_antropometricas', 'excluida_em'],
    ['condutas_terapeuticas_versoes', 'atualizado_em'], ['condutas_terapeuticas_versoes', 'descartada_em'], ['condutas_terapeuticas', 'arquivada_em'],
    ['plano_alimentar_versoes', 'atualizado_em'], ['plano_alimentar_versoes', 'descartada_em'], ['planos_alimentares', 'arquivado_em'],
    ['solicitacoes_restricoes_pacientes', 'atualizado_em'], ['gestacoes_pacientes', 'atualizado_em'], ['gestacoes_pacientes', 'compartilhada_em'],
    ['documentos_emitidos', 'cancelado_em'], ['documentos_emitidos', 'enviado_em'], ['evolucoes_fotograficas', 'excluida_em'],
    ['coletas_exames_laboratoriais', 'recebida_em'], ['coletas_exames_laboratoriais', 'excluida_em'],
    ['marcadores_exames_laboratoriais', 'criado_em'], ['marcadores_exames_laboratoriais', 'excluido_em']
  ])('R4-756-03: %s com %s no dia segura a consulta em aberto, mesmo sem apontar para ela', async (tabela, coluna) => {
    const p = await ficha(a);
    // 22h de 01/09 em São Paulo.
    const aberta = await consulta(a, p, 'agendada', { inicio_em: new Date('2025-09-02T01:00:00Z'), fim_em: new Date('2025-09-02T02:00:00Z') });
    await consulta(a, p, 'agendada', { inicio_em: new Date('2025-09-03T13:00:00Z'), fim_em: new Date('2025-09-03T14:00:00Z') });
    // O banco guarda só a última edição: o dia entre a criação e ela também pode ter tido atendimento.
    const noMeio = await consulta(a, p, 'agendada', { inicio_em: new Date('2025-08-15T13:00:00Z'), fim_em: new Date('2025-08-15T14:00:00Z') });
    const cobrePeriodo = ['atualizado_em', 'publicada_em', 'descartada_em', 'decidido_em'].includes(coluna);
    const outroDia = new Date('2025-08-01T13:00:00Z');
    const q = owner.createQueryRunner();
    await q.connect();
    const fixos: Record<string, unknown> = {
      tenant_id: a.tenantId, paciente_id: p, numero: 1, situacao: 'nao_informado', evento: 'criacao', meio: 'presencial'
    };
    const criadaEm = async (nome: string) => Object.fromEntries((await q.query(`select column_name as c from information_schema.columns
      where table_schema='public' and table_name=$1 and column_name in ('criado_em', 'atualizado_em')`, [nome])).map(({ c }: { c: string }) => [c, outroDia]));
    /** Só a data importa: preenche as colunas obrigatórias, sem gatilhos nem chaves. A transação é desfeita no fim. */
    const inserir = async (nome: string, extra: Record<string, unknown>): Promise<string> => {
      const obrigatorias: Array<{ c: string; t: string }> = await q.query(`select column_name as c, data_type as t from information_schema.columns
        where table_schema='public' and table_name=$1 and is_nullable='NO' and column_default is null`, [nome]);
      const valor = (t: string) => t === 'uuid' ? randomUUID() : t === 'bytea' ? Buffer.alloc(32, 1) : /^(integer|bigint)$/.test(t) ? 1 : t === 'boolean' ? true : /^(timestamp|date)/.test(t) ? outroDia : 'sintetico';
      const tipo = { condutas_terapeuticas: 'orientacao', solicitacoes_restricoes_pacientes: 'inclusao', arquivos_midia: 'documento' }[nome] ?? 'relatorio_alta';
      const linha: Record<string, unknown> = { ...Object.fromEntries(obrigatorias.map(({ c, t }) => [c, c === 'tipo' ? tipo : fixos[c] ?? valor(t)])), ...await criadaEm(nome), ...extra };
      const colunas = Object.keys(linha);
      return (await q.query(`insert into ${nome}(${colunas.join(',')}) values(${colunas.map((_, n) => `$${n + 1}`).join(',')}) returning id`, Object.values(linha)))[0].id;
    };
    try {
      await q.startTransaction();
      await q.query("set local session_replication_role = 'replica'");
      const vinculo = tabela === 'condutas_terapeuticas_versoes' ? { conduta_terapeutica_id: await inserir('condutas_terapeuticas', {}) }
        : ['plano_alimentar_versoes', 'plano_alimentar_ativacao_eventos'].includes(tabela) ? { plano_id: await inserir('planos_alimentares', {}) }
          : tabela === 'marcadores_exames_laboratoriais' ? { coleta_id: await inserir('coletas_exames_laboratoriais', {}) } : {};
      const soData = ['avaliada_em', 'coletada_em', 'capturada_em'].includes(coluna);
      // O plano revisado e o publicado exigem os dados da revisão.
      const revisada = { revisada_em: outroDia, revisada_por_usuario_id: randomUUID() };
      const publicada = {
        ...revisada, objetivos_criptografados: bytes('x'), formula_codigo: 'x', formula_versao: '1', motor_calculo_versao: '1',
        calculo_snapshot_criptografado: bytes('x'), totais_snapshot_criptografado: bytes('x'), hash_conteudo: 'a'.repeat(64)
      };
      // Publicada, a versão não é mais editada: mexer nela depois não estende o período.
      const noDia = new Date('2025-09-01T18:00:00Z');
      const mexida = coluna === 'publicada_em' ? { atualizado_em: new Date('2025-09-20T13:00:00Z') }
        : coluna === 'criado_em' && 'atualizado_em' in await criadaEm(tabela) ? { atualizado_em: noDia } : {};
      const doPlano = tabela !== 'plano_alimentar_versoes' ? {} : coluna === 'revisada_em' ? revisada : coluna === 'publicada_em' ? publicada : {};
      const decidida = tabela === 'solicitacoes_restricoes_pacientes' && coluna === 'atualizado_em' ? { estado: 'em_analise', revisao: 2 }
        : tabela === 'solicitacoes_restricoes_pacientes' ? {
        estado: 'recusada', revisao: 3, decidido_por_usuario_id: randomUUID(), explicacao_paciente_criptografada: Buffer.alloc(32, 1), desfecho_criptografado: Buffer.alloc(32, 1)
      } : tabela === 'logs_diario_rapido' ? { revisado_por_usuario_id: randomUUID() } : {};
      await inserir(tabela, { ...vinculo, ...mexida, ...doPlano, ...decidida, [coluna]: soData ? '2025-09-01' : noDia });
      await limparAgendaDaFicha(q.manager, new CriptografiaDadosSensiveis(), a.tenantId, p, agora);
      expect(await q.query('select id from agenda_consultas where paciente_id=$1 order by inicio_em', [p])).toEqual(
        [...(cobrePeriodo ? [noMeio] : []), aberta].map((id) => ({ id })));
    } finally {
      await q.rollbackTransaction();
      await q.release();
    }
  });

  it.each([
    ['intocado', 'criada', 1, false], ['cancelado antes da análise', 'cancelada_pelo_paciente', 2, false],
    ['em análise', 'em_analise', 2, true], ['cancelado depois de analisado', 'cancelada_pelo_paciente', 3, true]
  ])('R4-756-05 e 06: pedido do paciente %s (%s, revisão %i) segura a consulta: %s', async (_caso, estado, revisao, segura) => {
    const p = await ficha(a);
    const aberta = await consulta(a, p, 'agendada', { inicio_em: new Date('2025-09-01T13:00:00Z'), fim_em: new Date('2025-09-01T14:00:00Z') });
    const q = owner.createQueryRunner();
    await q.connect();
    try {
      await q.startTransaction();
      await q.query("set local session_replication_role = 'replica'");
      await q.query(`insert into solicitacoes_restricoes_pacientes(tenant_id,paciente_id,tipo,estado,revisao,conteudo_criptografado,autor_usuario_id,chave_criacao,criado_em,atualizado_em)
        values($1,$2,'inclusao',$3,$4,$5,$6,$7,$8,$9)`, [
        a.tenantId, p, estado, revisao, Buffer.alloc(32, 1), a.usuarioId, randomUUID(), new Date('2025-08-20T18:00:00Z'), new Date('2025-09-10T18:00:00Z')
      ]);
      await limparAgendaDaFicha(q.manager, new CriptografiaDadosSensiveis(), a.tenantId, p, agora);
      expect(await q.query('select id from agenda_consultas where paciente_id=$1', [p])).toEqual(segura ? [{ id: aberta }] : []);
    } finally {
      await q.rollbackTransaction();
      await q.release();
    }
  });

  it('apaga séries e pedidos; a concluída perde só o vínculo com a série', async () => {
    const p = await ficha(a);
    const usada = await serie(a, p), presa = await serie(a, p);
    const concluida = await consulta(a, p, 'concluida', { recorrencia_id: usada });
    await consulta(a, p, 'cancelada', { recorrencia_id: usada });
    const mantida = await consulta(a, p, 'agendada', { ...pago, recorrencia_id: presa });
    const decisao = { decidida_em: consultaEm, decidida_por_usuario_id: a.usuarioId, status: 'aprovada', paciente_id: p };
    await solicitacao(a, { ...decisao, consulta_id: concluida });
    await solicitacao(a, { ...decisao, consulta_id: mantida });
    const antes = await um('select atualizado_em from agenda_consultas where id=$1', [concluida]);
    const resultado = await processador.limpar(agora);
    expect(await ids('agenda_recorrencias', p)).toEqual([presa]);
    expect(await ids('agenda_solicitacoes', p)).toEqual([]);
    expect(await um('select status, recorrencia_id, atualizado_em from agenda_consultas where id=$1', [concluida]))
      .toEqual({ status: 'concluida', recorrencia_id: null, ...antes });
    expect(resultado).toMatchObject({ seriesApagadas: 1, solicitacoesApagadas: 2 });
  });

  it('apaga o pedido de quem não virou paciente 12 meses depois de decidido ou vencido', async () => {
    const vencida = { expira_em: limite };
    const nova = { expira_em: new Date(limite.getTime() + 1) };
    await solicitacao(a, vencida);
    await solicitacao(a, { ...vencida, status: 'expirada' });
    await solicitacao(a, { ...vencida, status: 'recusada', decidida_em: consultaEm, decidida_por_usuario_id: a.usuarioId });
    const ficam = [await solicitacao(a, nova), await solicitacao(a, { ...vencida, status: 'recusada', decidida_em: nova.expira_em, decidida_por_usuario_id: a.usuarioId })];
    const resultado = await processador.limpar(agora);
    expect((await owner.query('select id from agenda_solicitacoes')).map((l: { id: string }) => l.id).sort()).toEqual(ficam.sort());
    expect(resultado).toMatchObject({ solicitacoesApagadas: 3 });
  });

  it('repetir não duplica, e a falha no meio desfaz a ficha inteira sem parar as outras', async () => {
    const ruim = await ficha(a), boa = await ficha(b);
    await consulta(a, ruim, 'falta', pago);
    await consulta(b, boa, 'falta', pago);
    await owner.query(`create function falhar_sintetico() returns trigger language plpgsql as $$ begin raise exception 'sintetico'; end; $$`);
    await owner.query(`create trigger falhar before delete on agenda_consultas for each row when (old.tenant_id = '${a.tenantId}') execute function falhar_sintetico()`);
    try {
      const falhou = await processador.limpar(agora);
      expect(falhou).toMatchObject({ completa: false, fichasComErro: 1, consultasApagadas: 1 });
      expect(await registros(a)).toEqual([]);
      expect(await ids('agenda_consultas', ruim)).toHaveLength(1);
      expect(await registros(b)).toHaveLength(1);
    } finally {
      await owner.query('drop trigger falhar on agenda_consultas; drop function falhar_sintetico()');
    }
    await processador.limpar(agora);
    await processador.limpar(agora);
    expect(await registros(a)).toHaveLength(1);
    expect(await registros(b)).toHaveLength(1);
  });

  it('espera quem está usando a ficha: restaurada enquanto a rotina aguarda, nada sai', async () => {
    const p = await ficha(a);
    await consulta(a, p, 'cancelada');
    const outra = owner.createQueryRunner();
    await outra.connect();
    await outra.startTransaction();
    await outra.query('update pacientes set arquivado_em=null where id=$1', [p]);
    const rodada = processador.limpar(agora);
    await new Promise((r) => setTimeout(r, 400));
    await outra.commitTransaction();
    await outra.release();
    await rodada;
    expect(await ids('agenda_consultas', p)).toHaveLength(1);
  });

  it('o registro financeiro não cruza clínica e não pode ser alterado nem apagado pelo runtime', async () => {
    const p = await ficha(a);
    await consulta(a, p, 'falta', pago);
    await processador.limpar(agora);
    await executor.executar(b.tenantId, async (g) => {
      expect(await g.query('select id from registros_financeiros')).toEqual([]);
    });
    await executor.executar(a.tenantId, async (g) => {
      expect(await g.query('select id from registros_financeiros')).toHaveLength(1);
      expect((await g.query('update registros_financeiros set valor_centavos=1 returning id'))[1]).toBe(0);
      expect((await g.query('delete from registros_financeiros returning id'))[1]).toBe(0);
    });
    await expect(executor.executar(b.tenantId, (g) => g.query(
      `insert into registros_financeiros(tenant_id,origem,situacao,referencia_em,codigo_pagador,valor_centavos,status_pagamento) values($1,'consulta','falta',now(),$2,1,'pendente')`,
      [a.tenantId, 'A'.repeat(43)]))).rejects.toThrow(/row-level security/);
  });

  it('o relatório de recebimentos dá os mesmos valores antes e depois da limpeza', async () => {
    const p = await ficha(a), outra = await ficha(a);
    await consulta(a, p, 'concluida', pago);
    await consulta(a, p, 'falta', { ...pago, valor_centavos: 5000 });
    await consulta(a, p, 'agendada', { valor_centavos: 7000 });
    await consulta(a, p, 'cancelada', { valor_centavos: 9000 });
    await consulta(a, p, 'falta', { status_pagamento: 'isento' });
    await consulta(a, outra, 'falta', { ...pago, valor_centavos: 300 });
    const financeiro = new ServicoFinanceiroAgenda(executor, new CriptografiaDadosSensiveis(), {} as never);
    const gestor = { tenantId: a.tenantId, usuarioId: a.usuarioId, papel: 'Client', emailHash: '', permissoes: [] } as UsuarioAutenticado;
    const periodo = { inicioEm: '2025-06-01T00:00:00.000Z', fimEm: '2025-06-30T23:59:59.999Z' };
    const seguinte = { inicioEm: '2025-07-01T00:00:00.000Z', fimEm: '2025-07-30T23:59:59.999Z' };
    const ler = async () => [
      await financeiro.resumoRecebimentos(a.tenantId, periodo, gestor),
      await financeiro.resumoRecebimentos(a.tenantId, seguinte, gestor),
      await financeiro.resumoRecebimentos(a.tenantId, { ...periodo, pacienteId: p }, gestor),
      await financeiro.resumoRecebimentos(a.tenantId, { ...periodo, profissionalId: a.profissionalId }, gestor),
      await financeiro.resumoRecebimentos(a.tenantId, { ...periodo, profissionalId: randomUUID() }, gestor)
    ];
    const antes = await ler();
    expect(antes[0]).toMatchObject({ recebidoCentavos: 23300, pendenteCentavos: 7000, isentas: 1 });
    expect(antes[1].comparacaoPeriodoAnterior.recebidoCentavos).toBeGreaterThan(0);
    await processador.limpar(agora);
    expect(await ids('agenda_consultas', p)).toHaveLength(1);
    expect(await ler()).toEqual(antes);
  });

  it('R4-756-02: o total não é cortado em mês cheio e não muda quando a consulta vira registro financeiro', async () => {
    const p = await ficha(a);
    await owner.query(`insert into agenda_consultas(tenant_id,paciente_id,profissional_id,titulo,inicio_em,fim_em,status,valor_centavos,forma_pagamento,status_pagamento,pago_em,
        google_escritas_respondidas,google_escrita_seq,google_resumo_seq,google_resumo,google_destinos,google_destinos_seq)
      select $1,$2,$3,'x',$4::timestamptz + n * interval '1 minute',$4::timestamptz + (n + 1) * interval '1 minute','falta',100,'pix','pago',$4,true,1,1,$5,'{}',1
      from generate_series(1, 5200) n`, [a.tenantId, p, a.profissionalId, consultaEm, semGoogle.google_resumo]);
    await owner.query(`insert into pacotes_sessao(tenant_id,paciente_id,profissional_id,titulo,sessoes_contratadas,valor_total_centavos,forma_pagamento,status_pagamento,pago_em,criado_em)
      select $1,$2,$3,'x',1,100,'pix','pago',$4,$4 from generate_series(1, 2100)`, [a.tenantId, p, a.profissionalId, consultaEm]);
    const financeiro = new ServicoFinanceiroAgenda(executor, new CriptografiaDadosSensiveis(), {} as never);
    const gestor = { tenantId: a.tenantId, usuarioId: a.usuarioId, papel: 'Client', emailHash: '', permissoes: [] } as UsuarioAutenticado;
    const ler = () => financeiro.resumoRecebimentos(a.tenantId, { inicioEm: '2025-06-01T00:00:00.000Z', fimEm: '2025-06-30T00:00:00.000Z' }, gestor);
    const antes = await ler();
    expect(antes).toMatchObject({ consultas: 5200, recebidoCentavos: 520_000, pacotesRecebidoCentavos: 210_000, porProfissional: [{ consultas: 5200 }] });
    await expect(processador.limpar(agora)).resolves.toMatchObject({ consultasApagadas: 5200, registrosFinanceiros: 5200 });
    expect(await ler()).toEqual(antes);
  });

  it('soma no relatório o pacote que virou registro financeiro, menos o cancelado', async () => {
    const codigo = new CriptografiaDadosSensiveis().gerarCodigoPagador(a.tenantId, randomUUID());
    for (const [situacao, valor] of [['ativo', 50000], ['cancelado', 900]]) await owner.query(
      `insert into registros_financeiros(tenant_id,origem,situacao,referencia_em,codigo_pagador,valor_centavos,status_pagamento,pago_em) values($1,'pacote',$2,$3,$4,$5,'pago',$3)`,
      [a.tenantId, situacao, consultaEm, codigo, valor]);
    const financeiro = new ServicoFinanceiroAgenda(executor, new CriptografiaDadosSensiveis(), {} as never);
    const resumo = await financeiro.resumoRecebimentos(a.tenantId, { inicioEm: '2025-06-01T00:00:00.000Z', fimEm: '2025-06-30T00:00:00.000Z' },
      { tenantId: a.tenantId, usuarioId: a.usuarioId, papel: 'Client', emailHash: '', permissoes: [] } as UsuarioAutenticado);
    expect(resumo).toMatchObject({ pacotesRecebidoCentavos: 50000, consultas: 0, recebidoCentavos: 0 });
  });

  describe('eliminação da ficha (DELETED)', () => {
    const doPacote = { forma_pagamento: 'pacote' };
    const futura = { inicio_em: new Date('2030-01-10T13:00:00Z'), fim_em: new Date('2030-01-10T14:00:00Z') };
    const gestor = (c: Clinica) => ({ tenantId: c.tenantId, usuarioId: c.usuarioId, papel: 'Client', emailHash: '', permissoes: [] }) as UsuarioAutenticado;
    const eliminar = (c: Clinica, id: string) =>
      new ServicoPacientes(executor, new CriptografiaDadosSensiveis(), {} as never).solicitarEliminacaoDadosLgpd(c.tenantId, id, gestor(c));
    const ligar = (valor?: string) => {
      if (valor === undefined) delete process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA;
      else process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA = valor;
    };
    beforeEach(() => ligar('true'));
    afterAll(() => ligar());

    it.each([undefined, 'false', '1'])('R4-758-02: com a chave em %p a eliminação não copia pagamento nem apaga agenda; ligada, a rotina termina', async (valor) => {
      ligar(valor);
      const p = await ficha(a, null), ativa = await ficha(a, null);
      const pacoteId = await pacote(a, p, { valor_total_centavos: 90000, forma_pagamento: 'pix', status_pagamento: 'pago', pago_em: consultaEm, criado_em: consultaEm });
      const consultas = [await consulta(a, p, 'agendada', futura), await consulta(a, p, 'falta', pago)].sort();
      const daAtiva = await consulta(a, ativa, 'falta', pago);
      await solicitacao(a, { decidida_em: consultaEm, decidida_por_usuario_id: a.usuarioId, status: 'aprovada', paciente_id: p, consulta_id: consultas[0] });

      await expect(eliminar(a, p)).resolves.toMatchObject({ status: 'DELETED' });
      expect(await registros(a)).toEqual([]);
      expect([await ids('agenda_consultas', p), await ids('pacotes_sessao', p)]).toEqual([consultas, [pacoteId]]);
      // O pedido traz nome e contato e não tem dinheiro: sai já.
      expect(await ids('agenda_solicitacoes', p)).toEqual([]);

      ligar('true');
      await expect(processador.limpar(agora)).resolves.toMatchObject({ fichasEliminadas: 1, fichas: 0, completa: true });
      expect([await ids('agenda_consultas', p), await ids('pacotes_sessao', p)]).toEqual([[], []]);
      expect(await registros(a)).toHaveLength(2);
      expect(await ids('agenda_consultas', ativa)).toEqual([daAtiva]);
      await expect(processador.limpar(agora)).resolves.toMatchObject({ fichasEliminadas: 0 });
      expect(await registros(a)).toHaveLength(2);
    });

    describe('R4-758-01: ficha eliminada enquanto o pedido público é aprovado', () => {
      const contato = () => new CriptografiaDadosSensiveis().criptografar(JSON.stringify({ email: 'pessoa@example.test' }));
      const nome = () => new CriptografiaDadosSensiveis().criptografar('Pessoa Sintetica');
      const pedido = () => solicitacao(a, {
        ...futura, status: 'pendente', expira_em: new Date('2030-01-09T13:00:00Z'), nome_criptografado: nome(), contato_criptografado: contato()
      });
      const aprovar = (p: string, id: string, depoisDeCriar: () => Promise<unknown>, exec = executor) => {
        const servicoAgenda = {
          criarConsulta: async () => { const nova = await consulta(a, p, 'agendada', futura); await depoisDeCriar(); return { id: nova }; },
          desfazerConsultaCriada: jest.fn(async () => { throw new NotFoundException('Consulta nao encontrada.'); })
        };
        const servico = new ServicoAgendamentoPublico(exec, runtime, new CriptografiaDadosSensiveis(), {} as never, servicoAgenda as never);
        return servico.aprovarSolicitacao(a.tenantId, id, { pacienteId: p }, gestor(a));
      };
      const situacao = (id: string) => um('select status, paciente_id, consulta_id from agenda_solicitacoes where id=$1', [id]);

      it.each(['true', undefined])('com a chave em %p, o pedido sai com a ficha e a resposta é 404', async (valor) => {
        ligar(valor);
        const p = await ficha(a, null), id = await pedido();
        await expect(aprovar(p, id, () => eliminar(a, p))).rejects.toBeInstanceOf(NotFoundException);
        expect(await situacao(id)).toBeUndefined();
      });

      it('eliminação que começa durante a associação espera e leva o pedido já associado', async () => {
        const p = await ficha(a, null), id = await pedido();
        let eliminacao: Promise<unknown> | undefined, chamadas = 0;
        const pausado = {
          executar: (tenant: string, operacao: (g: EntityManager) => Promise<unknown>, nivel?: never) => executor.executar(tenant, async (g) => {
            const resultado = await operacao(g);
            // 1ª reserva, 2ª disponibilidade, 3ª associação: a ficha ainda está travada por ela.
            chamadas += 1;
            if (chamadas === 3) {
              eliminacao = eliminar(a, p);
              const parou = await Promise.race([eliminacao.then(() => 'passou'), new Promise((r) => setTimeout(() => r('esperou'), 400))]);
              expect(parou).toBe('esperou');
            }
            return resultado;
          }, nivel)
        };
        await expect(aprovar(p, id, async () => undefined, pausado as never)).resolves.toMatchObject({ status: 'aprovada' });
        await expect(eliminacao).resolves.toMatchObject({ status: 'DELETED' });
        expect(await situacao(id)).toBeUndefined();
        expect(await ids('agenda_consultas', p)).toEqual([]);
      });

      /** A consulta não chega a existir: a criação falha depois de `antes`, como a agenda faz com a ficha eliminada. */
      const aprovarSemCriar = (paciente: string, id: string, antes: () => Promise<unknown>, erro: Error = new NotFoundException('Paciente nao encontrado.'),
        usuario = gestor(a)) => {
        const servicoAgenda = { criarConsulta: async () => { await antes(); throw erro; }, desfazerConsultaCriada: jest.fn() };
        const servico = new ServicoAgendamentoPublico(executor, runtime, new CriptografiaDadosSensiveis(), {} as never, servicoAgenda as never);
        return servico.aprovarSolicitacao(a.tenantId, id, { pacienteId: paciente }, usuario);
      };

      it('R4-758-03: ficha eliminada entre a reserva e a criação leva o pedido, só o da mesma reivindicação', async () => {
        const p = await ficha(a, null), id = await pedido(), outro = await pedido();
        await expect(aprovarSemCriar(p, id, () => eliminar(a, p))).rejects.toBeInstanceOf(NotFoundException);
        expect(await situacao(id)).toBeUndefined();
        expect(await situacao(outro)).toMatchObject({ status: 'pendente' });

        // Reserva retomada por outra pessoa: quem perdeu a reivindicação não apaga nada.
        const q = await ficha(a, null), retomado = await pedido();
        await expect(aprovarSemCriar(q, retomado, async () => {
          await eliminar(a, q);
          await owner.query(`update agenda_solicitacoes set decidida_em = decidida_em + interval '1 minute' where id=$1`, [retomado]);
        })).rejects.toBeInstanceOf(NotFoundException);
        expect(await situacao(retomado)).toMatchObject({ status: 'processando' });
      });

      it('R4-758-03: a devolução espera a eliminação em andamento antes de decidir', async () => {
        const p = await ficha(a, null), id = await pedido();
        const eliminacao = owner.createQueryRunner();
        await eliminacao.connect();
        try {
          const aprovacao = aprovarSemCriar(p, id, async () => {
            await eliminacao.startTransaction();
            await eliminacao.query(`update pacientes set status_ciclo_vida='DELETED' where id=$1`, [p]);
          }).catch((erro: unknown) => erro);
          await expect(Promise.race([aprovacao, new Promise((r) => setTimeout(() => r('esperou'), 400))])).resolves.toBe('esperou');
          await eliminacao.commitTransaction();
          expect(await aprovacao).toBeInstanceOf(NotFoundException);
        } finally {
          if (eliminacao.isTransactionActive) await eliminacao.rollbackTransaction();
          await eliminacao.release();
        }
        expect(await situacao(id)).toBeUndefined();
      });

      it('R4-758-03: ficha ativa e outra falha: o pedido volta à fila', async () => {
        const id = await pedido();
        await expect(aprovarSemCriar(await ficha(a, null), id, async () => undefined, new Error('falha sintetica'))).rejects.toThrow('falha sintetica');
        expect(await situacao(id)).toEqual({ status: 'pendente', paciente_id: null, consulta_id: null });
      });

      it('R4-758-04: ficha que o usuário não pode escolher não reserva nem apaga o pedido', async () => {
        const usuarioId = (await um(`insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,$3,'sintetica','Professional') returning id`,
          [a.tenantId, randomUUID(), bytes('email-sintetico')])).id;
        const colega = { ...a, usuarioId, profissionalId: (await um('insert into profissionais(tenant_id,usuario_id,nome_criptografado) values($1,$2,$3) returning id',
          [a.tenantId, usuarioId, nome()])).id };
        const profissional = { ...gestor(a), papel: 'Professional' } as UsuarioAutenticado;
        const eliminada = async (c: Clinica) => { const p = await ficha(c, null); await eliminar(c, p); return p; };
        const casos: Array<[string, string, UsuarioAutenticado]> = [
          ['eliminada, de outra carteira', await eliminada(colega), profissional],
          ['ativa, de outra carteira', await ficha(colega, null), profissional],
          ['da carteira, já eliminada antes do pedido ser aprovado', await eliminada(a), profissional],
          ['já eliminada, escolhida pela gestão', await eliminada(a), gestor(a)],
          ['de outra clínica', await eliminada(b), gestor(a)],
          ['arquivada', await ficha(a), gestor(a)],
          ['em eliminação', await ficha(a, null, 'DELETION_PENDING'), gestor(a)],
          ['inexistente', randomUUID(), gestor(a)]
        ];
        for (const [caso, paciente, usuario] of casos) {
          const id = await pedido(), criar = jest.fn();
          await expect(aprovarSemCriar(paciente, id, criar, undefined, usuario)).rejects.toMatchObject({ status: caso === 'em eliminação' ? 409 : 404 });
          expect([caso, criar.mock.calls.length, await situacao(id)]).toEqual([caso, 0, { status: 'pendente', paciente_id: null, consulta_id: null }]);
        }
      });

      it('R4-758-04: reserva abandonada só é retomada com uma ficha que o usuário pode escolher', async () => {
        const id = await pedido(), p = await ficha(a, null);
        await owner.query(`update agenda_solicitacoes set status='processando', decidida_em=now() - interval '1 hour', decidida_por_usuario_id=$2 where id=$1`, [id, a.usuarioId]);
        await eliminar(a, p);
        await expect(aprovarSemCriar(p, id, async () => undefined)).rejects.toBeInstanceOf(NotFoundException);
        expect(await situacao(id)).toMatchObject({ status: 'processando' });
        const outra = await ficha(a, null);
        await expect(aprovar(outra, id, async () => undefined)).resolves.toMatchObject({ status: 'aprovada', pacienteId: outra });
      });

      it('ficha ativa: a aprovação associa o pedido como antes', async () => {
        const p = await ficha(a, null), id = await pedido();
        await expect(aprovar(p, id, async () => undefined)).resolves.toMatchObject({ status: 'aprovada' });
        expect(await situacao(id)).toMatchObject({ status: 'aprovada', paciente_id: p });
      });
    });

    describe('aprovação do pedido público com a agenda de verdade', () => {
      const cripto = new CriptografiaDadosSensiveis();
      const pedido = () => solicitacao(a, {
        ...futura, status: 'pendente', expira_em: new Date('2030-01-09T13:00:00Z'), nome_criptografado: cripto.criptografar('Pessoa Sintetica'),
        contato_criptografado: cripto.criptografar(JSON.stringify({ email: 'pessoa@example.test' }))
      });
      const fichaAtiva = async () => {
        const p = await ficha(a, null);
        await owner.query('update pacientes set nome_criptografado=$2 where id=$1', [p, cripto.criptografar('Paciente Sintetico')]);
        return p;
      };
      const novaAgenda = () => new ServicoAgenda(
        executor, cripto,
        Object.fromEntries(['criarEvento', 'cancelarEvento', 'cancelarEventoDaConsultaSemVinculo'].map((nome) => [nome, async () => ({ sincronizado: false, motivo: 'configuracao_ausente' })])) as never,
        { listarCanais: async () => [], listarTemplates: async () => [] } as never, { obterConexaoAtiva: async () => undefined } as never, { reconciliarConsultaNaTransacao: async () => undefined } as never
      );
      const aprovar = (id: string, p: string, agenda = novaAgenda(), exec = executor) =>
        new ServicoAgendamentoPublico(exec, runtime, cripto, {} as never, agenda).aprovarSolicitacao(a.tenantId, id, { pacienteId: p }, gestor(a));
      const situacao = (id: string) => um('select status, paciente_id, consulta_id from agenda_solicitacoes where id=$1', [id]);
      const consultas = () => owner.query('select id, paciente_id, status from agenda_consultas order by criado_em');
      const vencerReserva = (id: string) => owner.query(`update agenda_solicitacoes set decidida_em = decidida_em - interval '10 minutes' where id=$1`, [id]);
      /** 1ª reserva, 2ª preparação, 3ª associação. */
      const falhaNaAssociacao = () => {
        let chamadas = 0;
        return { executar: (tenant: string, operacao: (g: EntityManager) => Promise<unknown>) => {
          chamadas += 1;
          return chamadas === 3 ? Promise.reject(new Error('falha sintetica')) : executor.executar(tenant, operacao);
        } } as never;
      };
      const naFila = { status: 'pendente', paciente_id: null, consulta_id: null };

      const recusar = (id: string, exec = executor) =>
        new ServicoAgendamentoPublico(exec, runtime, cripto, {} as never, novaAgenda()).recusarSolicitacao(a.tenantId, id, {} as never, gestor(a));
      const esperarBloqueio = async () => {
        for (let i = 0; i < 200; i += 1) {
          const { n } = await um(`select count(*)::int n from pg_stat_activity where usename='limpeza_agenda_runtime' and wait_event_type='Lock'`);
          if (n) return;
          await new Promise((resolver) => setTimeout(resolver, 25));
        }
        throw new Error('ninguém esperou a trava');
      };

      it('recusa durante uma aprovação espera por ela e não desfaz o que foi aprovado', async () => {
        const p = await fichaAtiva(), id = await pedido();
        const c = await consulta(a, p, 'agendada', futura);
        const aprovacao = owner.createQueryRunner();
        await aprovacao.startTransaction();
        let recusa: Promise<unknown>;
        try {
          await aprovacao.query(`update agenda_solicitacoes set status='processando', decidida_em=now(), decidida_por_usuario_id=$2 where id=$1`, [id, a.usuarioId]);
          recusa = recusar(id).then(() => 'recusou', (erro: Error) => erro.message);
          await esperarBloqueio();
          await aprovacao.query(`update agenda_solicitacoes set status='aprovada', paciente_id=$2, consulta_id=$3 where id=$1`, [id, p, c]);
          await aprovacao.commitTransaction();
        } finally {
          if (aprovacao.isTransactionActive) await aprovacao.rollbackTransaction();
          await aprovacao.release();
        }
        expect(await recusa).toBe('Solicitacao ja decidida.');
        expect(await situacao(id)).toEqual({ status: 'aprovada', paciente_id: p, consulta_id: c });
      });

      it('aprovação durante uma recusa espera por ela e não cria consulta', async () => {
        const p = await fichaAtiva(), id = await pedido();
        let soltar: () => void = () => undefined;
        const pausa = new Promise<void>((resolver) => { soltar = resolver; });
        let gravou: () => void = () => undefined;
        const gravada = new Promise<void>((resolver) => { gravou = resolver; });
        const lento = { executar: (tenant: string, operacao: (g: EntityManager) => Promise<unknown>) => executor.executar(tenant, async (g) => {
          const resultado = await operacao(g);
          gravou();
          await pausa;
          return resultado;
        }) } as never;
        const recusa = recusar(id, lento);
        await gravada;
        const aprovacao = aprovar(id, p).then(() => 'aprovou', (erro: Error) => erro.message);
        await esperarBloqueio().finally(soltar);
        await expect(recusa).resolves.toMatchObject({ status: 'recusada' });
        expect(await aprovacao).toBe('Solicitacao ja decidida.');
        expect(await consultas()).toEqual([]);
        expect(await situacao(id)).toEqual({ ...naFila, status: 'recusada' });
      });

      it('R4-758-05: tentativa vencida não cancela a consulta que a nova tentativa confirmou', async () => {
        const p = await fichaAtiva(), id = await pedido(), agenda = novaAgenda();
        const criar = agenda.criarConsulta.bind(agenda);
        let nova: { consultaId?: string | null } | undefined;
        jest.spyOn(agenda, 'criarConsulta').mockImplementationOnce(async (...entrada) => {
          await vencerReserva(id);
          nova = await aprovar(id, p);
          return criar(...entrada);
        });
        await expect(aprovar(id, p, agenda)).rejects.toThrow('Solicitacao em processamento.');
        expect(await consultas()).toEqual([{ id: nova?.consultaId, paciente_id: p, status: 'agendada' }]);
        expect(await situacao(id)).toEqual({ status: 'aprovada', paciente_id: p, consulta_id: nova?.consultaId });
      });

      it('R4-758-05: a reserva retomada e aprovada entre a falha e o cancelamento também é respeitada', async () => {
        const p = await fichaAtiva(), id = await pedido(), agenda = novaAgenda();
        const desfazer = agenda.desfazerConsultaCriada.bind(agenda);
        jest.spyOn(agenda, 'desfazerConsultaCriada').mockImplementationOnce(async (...entrada) => {
          await vencerReserva(id);
          await aprovar(id, p);
          return desfazer(...entrada);
        });
        await expect(aprovar(id, p, agenda, falhaNaAssociacao())).rejects.toThrow('falha sintetica');
        const [unica, ...outras] = await consultas();
        expect([unica, outras]).toEqual([{ id: expect.any(String), paciente_id: p, status: 'agendada' }, []]);
        expect(await situacao(id)).toEqual({ status: 'aprovada', paciente_id: p, consulta_id: unica.id });
      });

      it('R4-758-05: o cancelamento segura o pedido: a nova tentativa espera e cria outra consulta', async () => {
        const p = await fichaAtiva(), id = await pedido(), agenda = novaAgenda();
        const desfazer = agenda.desfazerConsultaCriada.bind(agenda);
        let nova: Promise<unknown> | undefined;
        jest.spyOn(agenda, 'desfazerConsultaCriada').mockImplementationOnce((tenant, consultaId, usuario, aindaCabe) => desfazer(tenant, consultaId, usuario, async (g) => {
          const cabe = await aindaCabe(g);
          nova = vencerReserva(id);
          await expect(Promise.race([nova.then(() => 'passou'), new Promise((r) => setTimeout(() => r('esperou'), 400))])).resolves.toBe('esperou');
          return cabe;
        }));
        await expect(aprovar(id, p, agenda, falhaNaAssociacao())).rejects.toThrow('falha sintetica');
        await nova;
        expect((await consultas()).map((c: { status: string }) => c.status)).toEqual(['cancelada']);
      });

      it.each([['outra ficha', true], ['a mesma ficha', false]])('R4-758-06: depois de cancelada, a retomada com %s cria a consulta da ficha escolhida', async (_caso, trocar) => {
        const primeira = await fichaAtiva(), escolhida = trocar ? await fichaAtiva() : primeira, id = await pedido();
        await expect(aprovar(id, primeira, novaAgenda(), falhaNaAssociacao())).rejects.toThrow('falha sintetica');
        const [cancelada] = await consultas();
        expect(cancelada).toMatchObject({ paciente_id: primeira, status: 'cancelada' });
        expect(await situacao(id)).toEqual(naFila);

        const { consultaId } = await aprovar(id, escolhida);
        expect(await consultas()).toEqual([cancelada, { id: consultaId, paciente_id: escolhida, status: 'agendada' }]);
        expect(await situacao(id)).toEqual({ status: 'aprovada', paciente_id: escolhida, consulta_id: consultaId });
      });

      it('R4-758-06: consulta marcada por tentativa interrompida só serve à mesma ficha', async () => {
        const primeira = await fichaAtiva(), outra = await fichaAtiva(), id = await pedido();
        const interrompida = novaAgenda();
        // O processo cai depois de criar: a reserva fica presa e a consulta, sem pedido.
        jest.spyOn(interrompida, 'desfazerConsultaCriada').mockRejectedValueOnce(new Error('caiu'));
        await expect(aprovar(id, primeira, interrompida, falhaNaAssociacao())).rejects.toThrow('falha sintetica');
        const antes = await consultas();
        expect(antes).toEqual([{ id: expect.any(String), paciente_id: primeira, status: 'agendada' }]);

        await vencerReserva(id);
        await expect(aprovar(id, outra)).rejects.toMatchObject({ status: 400, message: expect.stringContaining('outra ficha') });
        expect([await consultas(), await situacao(id)]).toEqual([antes, naFila]);

        await expect(aprovar(id, primeira)).resolves.toMatchObject({ status: 'aprovada', pacienteId: primeira, consultaId: antes[0].id });
        expect(await consultas()).toEqual(antes);
      });

      it.each([['de outra ficha', 'agendada'], ['já cancelada', 'cancelada']])(
        'R4-758-06: consulta %s que aparece no meio da aprovação não é associada nem cancelada', async (caso, status) => {
          const p = await fichaAtiva(), dona = caso === 'já cancelada' ? p : await fichaAtiva(), id = await pedido(), agenda = novaAgenda();
          const criar = agenda.criarConsulta.bind(agenda);
          jest.spyOn(agenda, 'criarConsulta').mockImplementationOnce(async (...entrada) => {
            await consulta(a, dona, status, { ...futura, referencia_externa: `agenda-publica:${id}` });
            return criar(...entrada);
          });
          const desfazer = jest.spyOn(agenda, 'desfazerConsultaCriada');
          await expect(aprovar(id, p, agenda)).rejects.toMatchObject({ status: 400 });
          expect(desfazer).not.toHaveBeenCalled();
          expect(await consultas()).toEqual([{ id: expect.any(String), paciente_id: dona, status }]);
          expect(await situacao(id)).toEqual(naFila);
        });

      it.each([['', []], [' e referências parecidas escritas à mão', [':manual', ':1:2']]])('R4-758-07: com só a segunda cancelada na agenda%s, a retomada não repete a referência dela', async (_caso, parecidas) => {
        const p = await fichaAtiva(), id = await pedido();
        const referencias = async () => (await owner.query('select referencia_externa as r, status from agenda_consultas order by criado_em'))
          .map((c: { r: string; status: string }) => [c.r.replace(`agenda-publica:${id}`, ''), c.status]);
        for (let i = 0; i < 2; i += 1) await expect(aprovar(id, p, novaAgenda(), falhaNaAssociacao())).rejects.toThrow('falha sintetica');
        expect(await referencias()).toEqual([['', 'cancelada'], [':1', 'cancelada']]);
        // A limpeza da agenda apaga a primeira; o pedido, ainda sem consulta ligada, fica.
        await owner.query('delete from agenda_consultas where referencia_externa=$1', [`agenda-publica:${id}`]);
        for (const sufixo of parecidas) await consulta(a, p, 'cancelada', { ...futura, referencia_externa: `agenda-publica:${id}${sufixo}` });

        const { consultaId } = await aprovar(id, p);
        expect(await referencias()).toEqual([[':1', 'cancelada'], ...parecidas.map((sufixo) => [sufixo, 'cancelada']), [':2', 'agendada']]);
        expect(await situacao(id)).toEqual({ status: 'aprovada', paciente_id: p, consulta_id: consultaId });
      });

      const outroProfissional = async () => {
        const usuarioId = (await um(`insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,$3,'sintetica','Professional') returning id`,
          [a.tenantId, randomUUID(), bytes('email-sintetico')])).id;
        return (await um('insert into profissionais(tenant_id,usuario_id,nome_criptografado) values($1,$2,$3) returning id', [a.tenantId, usuarioId, cripto.criptografar('Outro Profissional Sintetico')])).id as string;
      };
      const outraMarcacao: Array<[string, () => Promise<Record<string, unknown>>]> = [
        ['outro início', async () => ({ inicio_em: new Date('2030-01-10T12:30:00Z') })],
        ['outro fim', async () => ({ fim_em: new Date('2030-01-10T14:30:00Z') })],
        ['outro profissional', async () => ({ profissional_id: await outroProfissional() })]
      ];
      it.each(outraMarcacao)('R4-758-09: consulta da mesma ficha com a referência do pedido, mas %s, não é aproveitada', async (_caso, diferenca) => {
        const p = await fichaAtiva(), id = await pedido();
        await consulta(a, p, 'agendada', { ...futura, referencia_externa: `agenda-publica:${id}`, ...await diferenca() });
        const antes = await consultas();
        await expect(aprovar(id, p)).rejects.toMatchObject({ status: 400, message: expect.stringContaining('outro horario ou outro profissional') });
        expect([await consultas(), await situacao(id)]).toEqual([antes, naFila]);
      });

      it.each(outraMarcacao)('R4-758-09: consulta que passa a ter %s antes da associação não é ligada nem cancelada', async (_caso, diferenca) => {
        const p = await fichaAtiva(), id = await pedido(), agenda = novaAgenda();
        const criar = agenda.criarConsulta.bind(agenda);
        jest.spyOn(agenda, 'criarConsulta').mockImplementationOnce(async (...entrada) => {
          const criada = await criar(...entrada);
          const [[coluna, valor]] = Object.entries(await diferenca());
          await owner.query(`update agenda_consultas set ${coluna}=$2 where id=$1`, [criada.id, valor]);
          return criada;
        });
        await expect(aprovar(id, p, agenda)).rejects.toMatchObject({ status: 400, message: expect.stringContaining('mudou durante a aprovacao') });
        expect(await consultas()).toEqual([{ id: expect.any(String), paciente_id: p, status: 'agendada' }]);
        expect(await situacao(id)).toEqual(naFila);
      });

      it.each(['agenda-publica:', '  agenda-publica:'])('R4-758-09: a tela e a API não marcam consulta com a referência reservada (%p)', async (prefixo) => {
        const p = await fichaAtiva(), id = await pedido();
        await expect(novaAgenda().criarConsulta(a.tenantId, {
          pacienteId: p, profissionalId: a.profissionalId, inicioEm: '2030-02-10T13:00:00.000Z', fimEm: '2030-02-10T14:00:00.000Z', referenciaExterna: `${prefixo}${id}`
        }, gestor(a))).rejects.toMatchObject({ status: 400 });
        expect(await consultas()).toEqual([]);
      });

      it('R4-758-08: reserva perdida entre a preparação e a gravação não cria consulta, e a nova tentativa segue com outra ficha', async () => {
        const antiga = await fichaAtiva(), escolhida = await fichaAtiva(), id = await pedido(), agenda = novaAgenda(), segunda = novaAgenda();
        const criarAntiga = agenda.criarConsulta.bind(agenda), criarSegunda = segunda.criarConsulta.bind(segunda);
        let nova: { consultaId?: string | null } | undefined;
        jest.spyOn(agenda, 'criarConsulta').mockImplementationOnce(async (...daAntiga) => {
          await vencerReserva(id);
          // As duas já se prepararam. A antiga grava primeiro.
          let recusa: unknown;
          jest.spyOn(segunda, 'criarConsulta').mockImplementationOnce(async (...daSegunda) => {
            recusa = await criarAntiga(...daAntiga).catch((erro: unknown) => erro);
            return criarSegunda(...daSegunda);
          });
          nova = await aprovar(id, escolhida, segunda);
          if (recusa instanceof Error) throw recusa;
          return recusa as never;
        });
        await expect(aprovar(id, antiga, agenda)).rejects.toThrow('Solicitacao em processamento.');
        expect(await consultas()).toEqual([{ id: nova?.consultaId, paciente_id: escolhida, status: 'agendada' }]);
        expect(await situacao(id)).toEqual({ status: 'aprovada', paciente_id: escolhida, consulta_id: nova?.consultaId });
      });

      it('R4-758-08: a criação segura o pedido até gravar: ninguém o retoma no meio', async () => {
        const p = await fichaAtiva(), id = await pedido(), agenda = novaAgenda();
        const followups = (agenda as unknown as { followups: { reconciliarConsultaNaTransacao: () => Promise<void> } }).followups;
        let retomada: Promise<unknown> | undefined;
        jest.spyOn(followups, 'reconciliarConsultaNaTransacao').mockImplementationOnce(async () => {
          retomada = vencerReserva(id);
          await expect(Promise.race([retomada.then(() => 'passou'), new Promise((r) => setTimeout(() => r('esperou'), 400))])).resolves.toBe('esperou');
        });
        // A retomada só vale depois da consulta gravada; esta tentativa perde a reserva e não mexe em mais nada.
        await aprovar(id, p, agenda).catch(() => undefined);
        await retomada;
        expect((await consultas()).map((c: { status: string }) => c.status)).toEqual(['agendada']);
      });

      it('R4-758-05: reserva perdida antes de criar não marca consulta', async () => {
        const p = await fichaAtiva(), id = await pedido(), agenda = novaAgenda(), criar = jest.spyOn(agenda, 'criarConsulta');
        let chamadas = 0;
        const exec = { executar: async (tenant: string, operacao: (g: EntityManager) => Promise<unknown>) => {
          if ((chamadas += 1) === 2) await vencerReserva(id);
          return executor.executar(tenant, operacao);
        } } as never;
        await expect(aprovar(id, p, agenda, exec)).rejects.toThrow('Solicitacao em processamento.');
        expect(criar).not.toHaveBeenCalled();
        expect(await consultas()).toEqual([]);
      });
    });

    it('apaga agenda e pacotes, inclusive o que ainda não aconteceu, e copia o dinheiro antes', async () => {
      const p = await ficha(a, null), colega = await ficha(a, null);
      const ativo = await pacote(a, p, { valor_total_centavos: 90000, forma_pagamento: 'pix', status_pagamento: 'pago', pago_em: consultaEm, titulo: 'Pacote privado', criado_em: consultaEm });
      await pacote(a, p, { valor_total_centavos: 700, cancelado_em: consultaEm, criado_em: consultaEm });
      await pacote(a, p);
      await consulta(a, p, 'agendada', futura);
      await consulta(a, p, 'agendada', pago);
      await consulta(a, p, 'cancelada', { recorrencia_id: await serie(a, p) });
      const falta = await consulta(a, p, 'falta', { ...doPacote, pacote_id: ativo });
      await solicitacao(a, { decidida_em: consultaEm, decidida_por_usuario_id: a.usuarioId, status: 'aprovada', paciente_id: p, consulta_id: falta });
      const doColega = [await consulta(a, colega, 'cancelada'), await pacote(a, colega), await serie(a, colega)];

      await expect(eliminar(a, p)).resolves.toMatchObject({ status: 'DELETED' });

      for (const tabela of ['agenda_consultas', 'pacotes_sessao', 'agenda_recorrencias', 'agenda_solicitacoes']) expect([tabela, await ids(tabela, p)]).toEqual([tabela, []]);
      expect([...await ids('agenda_consultas', colega), ...await ids('pacotes_sessao', colega), ...await ids('agenda_recorrencias', colega)]).toEqual(doColega);
      const copias = await registros(a);
      const codigo = new CriptografiaDadosSensiveis().gerarCodigoPagador(a.tenantId, p);
      expect(copias).toHaveLength(3);
      expect(copias).toEqual(expect.arrayContaining([
        { origem: 'pacote', situacao: 'ativo', referencia_em: consultaEm, profissional_id: a.profissionalId, codigo_pagador: codigo,
          valor_centavos: 90000, forma_pagamento: 'pix', status_pagamento: 'pago', pago_em: consultaEm },
        expect.objectContaining({ origem: 'pacote', situacao: 'cancelado', valor_centavos: 700, status_pagamento: 'pendente' }),
        expect.objectContaining({ origem: 'consulta', situacao: 'agendada', valor_centavos: 18000, status_pagamento: 'pago' })
      ]));
      const cru = JSON.stringify(await owner.query('select * from registros_financeiros'));
      expect(cru).not.toContain(p);
      expect(cru).not.toContain('privado');
    });

    it('o relatório de recebimentos dá os mesmos valores antes e depois', async () => {
      const p = await ficha(a, null);
      await consulta(a, p, 'falta', pago);
      await consulta(a, p, 'agendada', { valor_centavos: 7000 });
      await pacote(a, p, { valor_total_centavos: 90000, forma_pagamento: 'pix', status_pagamento: 'pago', pago_em: consultaEm, criado_em: consultaEm });
      await pacote(a, p, { valor_total_centavos: 400, criado_em: consultaEm });
      await pacote(a, p, { valor_total_centavos: 700, cancelado_em: consultaEm, criado_em: consultaEm });
      const ler = () => new ServicoFinanceiroAgenda(executor, new CriptografiaDadosSensiveis(), {} as never)
        .resumoRecebimentos(a.tenantId, { inicioEm: '2025-06-01T00:00:00.000Z', fimEm: '2025-06-30T23:59:59.999Z' }, gestor(a));
      const antes = await ler();
      expect(antes).toMatchObject({ recebidoCentavos: 18000, pendenteCentavos: 7000, pacotesRecebidoCentavos: 90000, pacotesPendenteCentavos: 400 });
      await eliminar(a, p);
      expect(await ler()).toEqual(antes);
    });

    it('mantém a consulta com evento possível no Google e a do prontuário, sem o pacote nem a série', async () => {
      const p = await ficha(a, null);
      const antiga = new Date('1999-03-01T13:00:00Z');
      const datas = { criado_em: antiga, payload: JSON.stringify({ historico: [{ acao: 'desfecho_registrado', status: 'concluida', registradoEm: antiga.toISOString() }] }) };
      const usado = await pacote(a, p);
      const grupo = await serie(a, p);
      const naAgenda = await consulta(a, p, 'agendada', { ...futura, ...doPacote, pacote_id: usado, recorrencia_id: grupo, google_calendar_id: 'cal', google_event_id: 'evt' });
      const concluida = await consulta(a, p, 'concluida', { ...datas, ...doPacote, pacote_id: usado, inicio_em: antiga, fim_em: new Date(antiga.getTime() + 60_000) });
      const ligada = await consulta(a, p, 'falta');
      await evolucao(a, p, ligada, antiga);

      await expect(eliminar(a, p)).resolves.toMatchObject({ status: 'DELETED' });

      expect(await ids('agenda_consultas', p)).toEqual([naAgenda, concluida, ligada].sort());
      expect(await owner.query('select 1 from agenda_consultas where paciente_id=$1 and (pacote_id is not null or recorrencia_id is not null)', [p])).toEqual([]);
      expect(await ids('pacotes_sessao', p)).toEqual([]);
      expect(await ids('agenda_recorrencias', p)).toEqual([]);
    });

    it('com prontuário em guarda (RETENTION_HELD), agenda e pacotes ficam', async () => {
      const p = await ficha(a, null);
      await evolucao(a, p, null, new Date());
      await consulta(a, p, 'cancelada', pago);
      await pacote(a, p);
      await serie(a, p);
      await expect(eliminar(a, p)).resolves.toMatchObject({ status: 'RETENTION_HELD' });
      for (const tabela of ['agenda_consultas', 'pacotes_sessao', 'agenda_recorrencias']) expect([tabela, await ids(tabela, p)]).toEqual([tabela, [expect.any(String)]]);
      expect(await registros(a)).toEqual([]);
    });

    it('falha ao apagar o pacote desfaz a eliminação inteira, sem cópia sobrando', async () => {
      const p = await ficha(a, null);
      await consulta(a, p, 'falta', pago);
      await pacote(a, p, { valor_total_centavos: 100 });
      await owner.query(`create function falhar_pacote() returns trigger language plpgsql as $$ begin raise exception 'pacote sintetico'; end; $$;
        create trigger falhar_pacote before delete on pacotes_sessao for each row execute function falhar_pacote()`);
      try { await expect(eliminar(a, p)).rejects.toThrow('pacote sintetico'); }
      finally { await owner.query('drop trigger falhar_pacote on pacotes_sessao; drop function falhar_pacote()'); }
      expect(await ids('agenda_consultas', p)).toHaveLength(1);
      expect(await ids('pacotes_sessao', p)).toHaveLength(1);
      expect(await registros(a)).toEqual([]);
      expect(await um('select status_ciclo_vida from pacientes where id=$1', [p])).toEqual({ status_ciclo_vida: 'ACTIVE' });
    });

    it('cancelar o pacote durante a eliminação espera e responde 404, sem recriar a linha', async () => {
      const p = await ficha(a, null);
      const id = await pacote(a, p, { valor_total_centavos: 100 });
      const financeiro = new ServicoFinanceiroAgenda(executor, new CriptografiaDadosSensiveis(), {} as never);
      let cancelamento: Promise<unknown> | undefined;
      const instrumentado = {
        executar: (tenant: string, operacao: (g: unknown) => Promise<unknown>, isolamento?: never) => executor.executar(tenant, async (g) => {
          const resultado = await operacao(g);
          cancelamento = financeiro.cancelarPacote(a.tenantId, id, gestor(a));
          cancelamento.catch(() => undefined);
          await new Promise((r) => setTimeout(r, 300));
          return resultado;
        }, isolamento)
      };
      await new ServicoPacientes(instrumentado as never, new CriptografiaDadosSensiveis(), {} as never).solicitarEliminacaoDadosLgpd(a.tenantId, p, gestor(a));
      await expect(cancelamento).rejects.toMatchObject({ status: 404 });
      expect(await ids('pacotes_sessao', p)).toEqual([]);
      expect(await registros(a)).toEqual([expect.objectContaining({ origem: 'pacote', situacao: 'ativo', valor_centavos: 100 })]);
    });

    describe('CV-04 fatia 3a: eventos do Google a apagar', () => {
      const evento = { google_calendar_id: 'cal', google_event_id: 'evt' };
      const resumo = (valor: object, seqResumo: number, seqEscrita: number) => ({ google_resumo: JSON.stringify(valor), google_resumo_seq: seqResumo, google_escrita_seq: seqEscrita });
      const tarefas = async (c: Clinica) => (await owner.query('select consulta_id from agenda_remocoes_google where tenant_id=$1', [c.tenantId]))
        .map((l: { consulta_id: string }) => l.consulta_id).sort();
      const situacao = async (id: string) => (await um('select status_ciclo_vida from pacientes where id=$1', [id])).status_ciclo_vida;
      const agenda = () => new ServicoAgenda(executor, new CriptografiaDadosSensiveis(), {} as never, {} as never, {} as never, {} as never);
      /** Roda `durante` com a transação da eliminação aberta, já com tudo gravado e antes do commit. */
      const eliminarCom = (c: Clinica, id: string, durante: () => Promise<void>) => new ServicoPacientes({
        executar: (tenant: string, operacao: (g: EntityManager) => Promise<unknown>, isolamento?: never) => executor.executar(tenant, async (g) => {
          const resultado = await operacao(g);
          await durante();
          return resultado;
        }, isolamento)
      } as never, new CriptografiaDadosSensiveis(), {} as never).solicitarEliminacaoDadosLgpd(c.tenantId, id, gestor(c));

      it.each([undefined, 'true'])('com a limpeza em %p, grava uma tarefa por consulta que ainda pode ter evento, passada ou futura', async (valor) => {
        ligar(valor);
        const p = await ficha(a, null), colega = await ficha(a, null), deOutraClinica = await ficha(b, null);
        const velha = new Date('1999-03-01T13:00:00Z');
        const datas = { criado_em: velha, inicio_em: velha, fim_em: new Date(velha.getTime() + 60_000), payload: JSON.stringify({ historico: [{ acao: 'desfecho_registrado', status: 'concluida', registradoEm: velha.toISOString() }] }) };
        const comTarefa = [
          await consulta(a, p, 'agendada', { ...futura, ...evento, ...resumo({ sincronizado: true }, 1, 1) }),
          await consulta(a, p, 'concluida', { ...datas, ...evento, ...resumo({ sincronizado: true }, 1, 1) }),
          await consulta(a, p, 'falta', { ...evento, ...resumo({ sincronizado: true }, 1, 1) }),
          // R4-779-01: criação confirmada, e o cancelamento veio de outra agenda.
          await consulta(a, p, 'cancelada', { ...evento, ...resumo({ sincronizado: true }, 1, 1) }),
          // Cancelada aqui, sem a confirmação do Google.
          await consulta(a, p, 'cancelada', { ...evento, ...resumo({ sincronizado: false, motivo: 'falha_google_calendar' }, 2, 2) }),
          // Sem vínculo: envio de resposta perdida, criação ainda em curso e consulta anterior à 1096.
          await consulta(a, p, 'falta', resumo({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO, envioIncertoEm: '2025-06-10T13:00:00Z' }, 1, 1)),
          await consulta(a, p, 'cancelada', { google_escrita_seq: 1, google_resumo_seq: 0, google_resumo: null }),
          await consulta(a, p, 'falta', antiga)
        ].sort();
        // Provadamente sem evento: nunca houve, ou o Google confirmou que saiu.
        await consulta(a, p, 'cancelada');
        await consulta(a, p, 'cancelada', { ...evento, ...resumo({ sincronizado: true }, 2, 2), google_destinos: [], google_vinculo_registrado: true });
        await consulta(a, p, 'falta', { ...resumo({ sincronizado: false, motivo: 'evento_google_cancelado' }, 1, 1), google_destinos: [] });
        // R4-779-09: a eliminação chegou antes da decisão que autorizaria o envio.
        await consulta(a, p, 'agendada', { ...futura, inicio_em: new Date('2030-03-10T13:00:00Z'), fim_em: new Date('2030-03-10T14:00:00Z'), google_escrita_seq: 1, google_resumo_seq: 0, google_resumo: null, google_destinos: [] });
        await consulta(a, colega, 'agendada', { ...futura, ...evento, inicio_em: new Date('2030-02-10T13:00:00Z'), fim_em: new Date('2030-02-10T14:00:00Z') });
        await consulta(b, deOutraClinica, 'agendada', { ...futura, ...evento });

        await expect(eliminar(a, p)).resolves.toMatchObject({ status: 'DELETED' });

        expect(await tarefas(a)).toEqual(comTarefa);
        expect(await tarefas(b)).toEqual([]);
        expect(await owner.query('select distinct estado, tentativas, ultimo_erro from agenda_remocoes_google')).toEqual(
          [{ estado: 'pendente', tentativas: 0, ultimo_erro: null }]);
        // A rotina que termina a ficha eliminada passa de novo pelas mesmas consultas.
        ligar('true');
        await expect(processador.limpar(agora)).resolves.toMatchObject({ completa: true });
        expect(await tarefas(a)).toEqual(comTarefa);
      });

      it('se a tarefa não puder ser gravada, nada é eliminado', async () => {
        const p = await ficha(a, null);
        await consulta(a, p, 'agendada', { ...futura, ...evento });
        await owner.query(`create function falhar_remocao() returns trigger language plpgsql as $$ begin raise exception 'tarefa sintetica'; end; $$;
          create trigger falhar_remocao before insert on agenda_remocoes_google for each row execute function falhar_remocao()`);
        try { await expect(eliminar(a, p)).rejects.toThrow('tarefa sintetica'); }
        finally { await owner.query('drop trigger falhar_remocao on agenda_remocoes_google; drop function falhar_remocao()'); }
        expect(await situacao(p)).toBe('ACTIVE');
        expect(await tarefas(a)).toEqual([]);
      });

      it('com prontuário em guarda (RETENTION_HELD) não cria tarefa', async () => {
        const p = await ficha(a, null);
        await evolucao(a, p, null, new Date());
        await consulta(a, p, 'agendada', { ...futura, ...evento });
        await expect(eliminar(a, p)).resolves.toMatchObject({ status: 'RETENTION_HELD' });
        expect(await tarefas(a)).toEqual([]);
      });

      it('adoção em curso: a eliminação espera, e a consulta que ganhou o evento tem tarefa', async () => {
        const p = await ficha(a, null);
        const id = await consulta(a, p, 'agendada', futura);
        let eliminacao: Promise<unknown> | undefined, terminou = false, liberada: Date | undefined;
        await executor.executar(a.tenantId, async (g) => {
          const daAdocao = Object.assign(Object.create(executor), { executar: (_: string, operacao: (g: EntityManager) => Promise<unknown>) => operacao(g) });
          await expect(new ServicoAgenda(daAdocao, new CriptografiaDadosSensiveis(), {} as never, {} as never, {} as never, {} as never)
            .adotarEventoGoogleComoSistema(a.tenantId, id, a.profissionalId, 'evt-adotado', 'cal', 'escrita')).resolves.toBe(true);
          eliminacao = eliminar(a, p).finally(() => { terminou = true; });
          eliminacao.catch(() => undefined);
          await new Promise((r) => setTimeout(r, 400));
          expect(terminou).toBe(false);
          liberada = (await um('select clock_timestamp() as t')).t;
        });
        await expect(eliminacao).resolves.toMatchObject({ status: 'DELETED' });
        expect(await tarefas(a)).toEqual([id]);
        // R4-779-06: a espera da rotina conta desde a ficha travada, não desde o início da transação que esperou por ela.
        const { criado_em: criadaEm } = await um('select criado_em from agenda_remocoes_google where consulta_id=$1', [id]);
        expect(criadaEm.getTime()).toBeGreaterThanOrEqual(liberada!.getTime());
        expect(await um('select google_event_id from agenda_consultas where id=$1', [id])).toEqual({ google_event_id: 'evt-adotado' });
      });

      it('eliminação em curso: a adoção espera e não vincula; a tarefa da consulta sem vínculo já existe', async () => {
        const p = await ficha(a, null);
        const id = await consulta(a, p, 'agendada', { ...futura, ...antiga });
        let adocao: Promise<boolean> | undefined, terminou = false;
        await eliminarCom(a, p, async () => {
          adocao = agenda().adotarEventoGoogleComoSistema(a.tenantId, id, a.profissionalId, 'evt-adotado', 'cal', 'escrita').finally(() => { terminou = true; });
          adocao.catch(() => undefined);
          await new Promise((r) => setTimeout(r, 400));
          expect(terminou).toBe(false);
        });
        await expect(adocao).resolves.toBe(false);
        expect(await tarefas(a)).toEqual([id]);
        expect(await um('select google_event_id from agenda_consultas where id=$1', [id])).toEqual({ google_event_id: null });
      });

      /** Grava o resultado da criação e chama `noInstante` logo antes de a gravação travar a primeira ou a segunda linha. */
      const gravarResultado = (c: Clinica, id: string, trava: 1 | 2, noInstante: () => Promise<void>) => {
        let travas = 0;
        const comPausa = Object.assign(Object.create(executor), { executar: (tenant: string, operacao: (g: EntityManager) => Promise<unknown>) =>
          executor.executar(tenant, (g) => operacao(new Proxy(g, { get: (alvo, nome) => nome !== 'getRepository' ? Reflect.get(alvo, nome) : (tabela: never) => {
            const repositorio = alvo.getRepository(tabela) as never as { findOne(o: { lock?: unknown }): Promise<unknown> };
            return Object.assign(Object.create(repositorio), { findOne: async (opcoes: { lock?: unknown }) => {
              if (opcoes.lock && (travas += 1) === trava) await noInstante();
              return repositorio.findOne(opcoes);
            } });
          } }))) });
        const servico = new ServicoAgenda(comPausa, new CriptografiaDadosSensiveis(), {} as never, {} as never, {} as never, {} as never);
        return (servico as never as { persistirResultadoIntegracoes(...v: unknown[]): Promise<{ gravado: boolean; consulta?: { id: string } }> }).persistirResultadoIntegracoes(
          c.tenantId, id, { sincronizado: true, calendarId: 'cal', eventId: 'evt-criado' },
          { tipo: 'agendamento', versao: 'versao', canais: { email: { status: 'pendente' }, whatsapp: { status: 'pendente' } } }, { seq: '1', tipo: 'evento', chave: 'conteudo', projetar: () => 'conteudo' });
      };
      const esperar = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

      it.each([[undefined, 1], [undefined, 2], ['true', 1], ['true', 2]] as const)(
        'R4-778-01: resultado da criação e eliminação ao mesmo tempo não se travam (limpeza em %p, pausa na trava %i)', async (valor, trava) => {
          ligar(valor);
          const p = await ficha(a, null);
          const id = await consulta(a, p, 'agendada', { ...futura, google_escrita_seq: 1, google_resumo_seq: 0, google_resumo: null });
          let eliminacao: Promise<unknown> | undefined;
          const gravacao = gravarResultado(a, id, trava, async () => {
            eliminacao = eliminar(a, p);
            eliminacao.catch(() => undefined);
            // A eliminação termina ou fica esperando a trava que a gravação já tem.
            await Promise.race([eliminacao, esperar(600)]);
          });
          const gravado = await gravacao;
          await expect(eliminacao).resolves.toMatchObject({ status: 'DELETED' });
          // Antes da ficha travada, a eliminação passa na frente, nada é gravado e a consulta eliminada não volta; depois, o
          // vínculo entra. Sempre há tarefa.
          expect({ gravado: gravado.gravado, id: gravado.consulta?.id }).toEqual(trava === 2 ? { gravado: true, id } : { gravado: false, id: undefined });
          expect(await um('select google_event_id e, google_resumo_seq::int n from agenda_consultas where id=$1', [id]))
            .toEqual(trava === 2 ? { e: 'evt-criado', n: 1 } : { e: null, n: 0 });
          expect(await tarefas(a)).toEqual([id]);
        });

      it('a tarefa não cruza clínica, não guarda texto livre e segura a consulta', async () => {
        const p = await ficha(a, null);
        const id = await consulta(a, p, 'agendada', { ...futura, ...evento });
        await eliminar(a, p);
        await executor.executar(b.tenantId, async (g) => {
          expect(await g.query('select id from agenda_remocoes_google')).toEqual([]);
          expect((await g.query('update agenda_remocoes_google set tentativas=9 returning id'))[1]).toBe(0);
          expect((await g.query('delete from agenda_remocoes_google returning id'))[1]).toBe(0);
        });
        await expect(executor.executar(b.tenantId, (g) => g.query(
          'insert into agenda_remocoes_google(tenant_id,consulta_id) values($1,$2)', [a.tenantId, id]))).rejects.toThrow(/row-level security/);
        await expect(executor.executar(b.tenantId, (g) => g.query(
          'insert into agenda_remocoes_google(tenant_id,consulta_id) values($1,$2)', [b.tenantId, id]))).rejects.toThrow(/foreign key/);
        await expect(executor.executar(a.tenantId, (g) => g.query(
          `update agenda_remocoes_google set ultimo_erro='Falha: Ana <ana@exemplo.test>'`))).rejects.toThrow(/check constraint/);
        await expect(executor.executar(a.tenantId, (g) => g.query('delete from agenda_consultas where id=$1', [id]))).rejects.toThrow(/foreign key/);
        const colunas = await owner.query(`select column_name::text as c from information_schema.columns where table_name='agenda_remocoes_google' order by 1`);
        expect(colunas.map((l: { c: string }) => l.c)).toEqual(
          ['atualizado_em', 'bloqueio', 'conexao_vista', 'consulta_id', 'criado_em', 'estado', 'id', 'proxima_tentativa_em', 'reserva', 'tenant_id', 'tentativas', 'ultimo_erro']);
      });

      it('a migration só volta atrás sem evento por apagar', async () => {
        const voltar = async () => {
          const q = owner.createQueryRunner();
          await q.connect();
          await q.startTransaction();
          try { await new RemocoesGoogleAgenda1720000001097().down(q); return (await q.query(`select to_regclass('agenda_remocoes_google') as t`))[0].t; }
          finally { await q.rollbackTransaction(); await q.release(); }
        };
        expect(await voltar()).toBeNull();
        const p = await ficha(a, null);
        await consulta(a, p, 'agendada', { ...futura, ...evento });
        await eliminar(a, p);
        for (const estado of ['pendente', 'bloqueada']) {
          await owner.query('update agenda_remocoes_google set estado=$1', [estado]);
          await expect(voltar()).rejects.toThrow('ha eventos do Google por apagar');
        }
      });
    });
  });

  it('a lista de tabelas clínicas cobre toda chave que aponta para a consulta', async () => {
    const chaves = await owner.query(`select conrelid::regclass::text as tabela from pg_constraint
      where contype='f' and confrelid='agenda_consultas'::regclass and confdeltype <> 'c' order by 1`);
    expect(chaves.map((l: { tabela: string }) => l.tabela)).toEqual([...TABELAS_CLINICAS_DA_CONSULTA, 'agenda_solicitacoes', 'agenda_remocoes_google'].sort());
  });

  it('R4-756-04 e 05: toda data ligada à ficha, a qualquer distância, é prova do dia ou tem motivo declarado para não ser', async () => {
    // Tabela sozinha vale para todas as datas dela; `tabela.coluna`, só para a data.
    const semProva: Record<string, string[]> = {
      'agenda, mensagens e cobrança: não provam atendimento': [
        'agenda_consultas', 'agenda_recorrencias', 'agenda_remocoes_google', 'agenda_solicitacoes', 'ocorrencias_followup_agenda', 'politicas_followup_agenda', 'pacotes_sessao',
        'conversas_portal_paciente', 'mensagens_portal_paciente', 'mensagens_notificacao', 'notificacoes', 'execucoes_regra'
      ],
      'escrito pelo paciente; a leitura pelo profissional conta onde existe': [
        'respostas_checkin', 'evolucoes_fotograficas_arquivos', 'plano_alimentar_escolhas_paciente', 'logs_diario_rapido.registrado_em',
        'envios_questionario.respondido_em', 'envios_questionario.rascunho_atualizado_em'
      ],
      'estado atual: cada ato do profissional está na revisão, na versão ou no evento': [
        'restricoes_pacientes', 'avaliacoes_restricoes_pacientes', 'planos_alimentares.criado_em', 'planos_alimentares.atualizado_em',
        'condutas_terapeuticas.criado_em', 'condutas_terapeuticas.atualizado_em'
      ],
      'salvo junto com a versão do plano, que já conta': ['plano_alimentar_refeicoes', 'plano_alimentar_itens', 'plano_alimentar_substituicoes'],
      'prazo ou validade, não um ato': [
        'avaliacoes_restricoes_revisoes.vence_em', 'reconfirmacoes_restricoes.vence_em', 'condutas_terapeuticas_versoes.validade_inicio',
        'condutas_terapeuticas_versoes.validade_fim', 'envios_questionario.expira_em'
      ],
      'mesmo ato de outra data que já conta': ['documentos_emitidos.criado_em', 'reconfirmacoes_restricoes.criado_em'],
      'reserva do envio, e exclusão que o paciente ou a rotina também fazem': ['arquivos_midia.criado_em', 'arquivos_midia.excluido_em'],
      'envio e acompanhamento, inclusive programados': [
        'acompanhamento_tarefas', 'agendamentos_questionario', 'envios_material_paciente', 'compartilhamentos_receita_nutricional',
        'entregas_compartilhamento_receita', 'preferencias_compartilhamento_receita', 'paciente_badges', 'envios_questionario.enviado_em'
      ],
      'acesso, consentimento e cadastro': [
        'acompanhantes', 'consentimentos_conquistas', 'consentimentos_evolucao_fotografica', 'consentimentos_gestacao', 'convites_paciente_acesso',
        'pacientes_perfis', 'sincronizacoes_mobile', 'subscriptions_push_paciente', 'vinculos_representacao_paciente'
      ],
      'comunidade': [
        'comentarios_comunidade', 'curtidas_comunidade', 'denuncias_comunidade', 'membros_circulo', 'moderacoes_post', 'posts_comunidade', 'revisoes_publicacao'
      ],
      'calculado ou gerado pelo sistema; o que o profissional aceita vira registro próprio': [
        'ai_sentiment_analysis', 'comandos_ia318', 'eventos_timeline', 'food_recognition_cache', 'metricas_temporais',
        'prioridades_acompanhamento_historico', 'prioridades_acompanhamento_paciente', 'proveniencias_ia318', 'transcricoes_midia'
      ]
    };
    const provas = PROVAS_DO_DIA.flatMap(({ origem, instantes = [], dias = [], periodos = [] }) => {
      const apelidos = new Map([...origem.matchAll(/(?:^|join |from )([a-z_]+)(?: where .*\))? ([a-z])\b/g)].map(([, tabela, apelido]) => [apelido, tabela]));
      return [...instantes, ...dias, ...periodos.flat()].flatMap((sql) =>
        [...sql.matchAll(/\b([a-z])\.([a-z_]+_em)\b/g)].map(([, apelido, coluna]) => `${apelidos.get(apelido)}.${coluna}`));
    });
    const existentes: Array<{ tabela: string; coluna: string }> = await owner.query(`with recursive ligadas as (
        select c.table_name::text as tabela from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
        where c.table_schema = 'public' and c.column_name = 'paciente_id' and t.table_type = 'BASE TABLE'
        union select f.conrelid::regclass::text from pg_constraint f join ligadas l on f.confrelid = to_regclass(l.tabela) where f.contype = 'f')
      select l.tabela, c.column_name::text as coluna from ligadas l join information_schema.columns c on c.table_schema = 'public' and c.table_name = l.tabela
      where c.data_type = 'date' or c.data_type like 'timestamp%' order by 1, 2`);
    const motivos = Object.values(semProva).flat();
    const datas = existentes.map(({ tabela, coluna }) => `${tabela}.${coluna}`);
    expect(datas.filter((data) => !provas.includes(data) && !motivos.includes(data) && !motivos.includes(data.split('.')[0]))).toEqual([]);
    // Nada declarado dos dois lados, nem o que o banco não tem.
    expect(motivos.filter((motivo) => provas.includes(motivo) || provas.some((prova) => prova.split('.')[0] === motivo))).toEqual([]);
    expect([...motivos, ...provas].filter((nome) => !datas.some((data) => data === nome || data.split('.')[0] === nome))).toEqual([]);
  });

  it('a migration dos destinos só volta atrás sem destino gravado e, reaplicada, deixa toda consulta sem destino conhecido', async () => {
    const p = await ficha(a);
    const id = await consulta(a, p, 'falta');
    await consulta(a, p, 'falta', { ...antiga });
    const q = owner.createQueryRunner();
    await q.connect();
    await q.startTransaction();
    try {
      // Nem a lista vazia: ela afirma que nada foi enviado, e isso se perderia.
      await q.query(`update agenda_consultas set google_destinos = case when id = $1 then '{}'::text[] end`, [id]);
      await expect(new DestinosGoogleConsulta1720000001098().down(q)).rejects.toThrow('ha destinos do Google gravados');
      expect(await q.query('select google_destinos as d from agenda_consultas where id=$1', [id])).toEqual([{ d: [] }]);
      await q.query('update agenda_consultas set google_destinos = null');
      await new DestinosGoogleConsulta1720000001098().down(q);
      await new DestinosGoogleConsulta1720000001098().up(q);
      expect(await q.query('select distinct google_destinos as d, google_destinos_seq as s, google_vinculo_registrado as v from agenda_consultas')).toEqual([{ d: null, s: null, v: null }]);
    } finally { await q.rollbackTransaction(); await q.release(); }
    const semTransacao = owner.createQueryRunner();
    await expect(new DestinosGoogleConsulta1720000001098().down(semTransacao)).rejects.toThrow('execute em transacao');
    await semTransacao.release();
  });

  it('R4-779-10: a migration dos destinos não esconde as consultas de uma leitura que já estava aberta', async () => {
    const p = await ficha(a);
    const id = await consulta(a, p, 'falta', antiga);
    const migration = new DestinosGoogleConsulta1720000001098();
    const aplicar = (passo: 'up' | 'down') => owner.transaction((g) => migration[passo](g.queryRunner!));
    const arquivo = async () => (await um(`select pg_relation_filenode('agenda_consultas') as f`)).f;
    await aplicar('down');
    const leitura = owner.createQueryRunner();
    await leitura.connect();
    await leitura.startTransaction('REPEATABLE READ');
    let aplicada = false;
    try {
      await leitura.query('select 1 from pacientes where id=$1', [p]);
      const antes = await arquivo();
      await aplicar('up');
      aplicada = true;
      expect(await leitura.query('select id from agenda_consultas where paciente_id=$1', [p])).toEqual([{ id }]);
      expect(await arquivo()).toBe(antes);
    } finally {
      await leitura.rollbackTransaction();
      await leitura.release();
      if (!aplicada) await aplicar('up');
    }
  });

  it('a migration volta atrás só com a tabela vazia', async () => {
    const migration = new RegistrosFinanceiros1720000001096();
    const voltar = async () => {
      const q = owner.createQueryRunner();
      await q.connect();
      await q.startTransaction();
      try { await migration.down(q); return (await q.query(`select to_regclass('registros_financeiros') as t`))[0].t; }
      finally { await q.rollbackTransaction(); await q.release(); }
    };
    expect(await voltar()).toBeNull();
    const p = await ficha(a);
    await consulta(a, p, 'falta', pago);
    await processador.limpar(agora);
    await expect(voltar()).rejects.toThrow('preservar os registros financeiros');
  });
});
