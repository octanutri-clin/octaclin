import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { DataSource, DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { RegistrosFinanceiros1720000001096 } from '../../../infraestrutura/banco-dados/migracoes/1720000001096-RegistrosFinanceiros';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ServicoPacientes } from '../../pacientes/aplicacao/servico-pacientes';
import { ERRO_EVENTO_GOOGLE_INCERTO } from './escrita-google';
import { TABELAS_CLINICAS_DA_CONSULTA } from './limpar-agenda-ficha';
import { ProcessadorLimpezaAgenda } from './processador-limpeza-agenda';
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

  let minuto = 0;
  async function consulta(c: Clinica, pacienteId: string, status: string, extra: Record<string, unknown> = {}): Promise<string> {
    // Horários diferentes: o banco recusa duas consultas abertas do profissional no mesmo horário.
    const inicio = new Date(consultaEm.getTime() + (minuto += 1) * 60_000);
    const linha = {
      tenant_id: c.tenantId, paciente_id: pacienteId, profissional_id: c.profissionalId, titulo: 'Consulta sintetica',
      inicio_em: inicio, fim_em: new Date(inicio.getTime() + 60_000), status, ...extra
    };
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
    `insert into evolucoes_clinicas(tenant_id,paciente_id,autor_usuario_id,conteudo_criptografado,consulta_id,criado_em) values($1,$2,$3,$4,$5,$6)`,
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
    await consulta(a, p, 'cancelada', { ...evento, ...resumo({ sincronizado: true }, 2, 2) });
    await consulta(a, p, 'falta', resumo({ sincronizado: false, motivo: 'evento_google_cancelado' }, 1, 1));
    const ficam = [
      await consulta(a, p, 'cancelada', evento),
      await consulta(a, p, 'cancelada', { ...evento, ...resumo({ sincronizado: true }, 1, 2) }),
      await consulta(a, p, 'cancelada', { ...evento, ...resumo({ sincronizado: false, motivo: 'falha_google_calendar' }, 2, 2) }),
      await consulta(a, p, 'falta', { ...evento, ...resumo({ sincronizado: true }, 1, 1) }),
      // Envio sem resposta: o evento pode existir mesmo sem vínculo gravado.
      await consulta(a, p, 'falta', resumo({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO, envioIncertoEm: '2025-06-10T13:00:00Z' }, 1, 1)),
      // Escrita alocada e resultado nunca gravado.
      await consulta(a, p, 'cancelada', { google_escrita_seq: 1 }),
      // Falha antiga, de antes da numeração das escritas.
      await consulta(a, p, 'falta', { notificacoes: JSON.stringify({ googleCalendar: { sincronizado: false, motivo: 'falha_google_calendar' } }) })
    ];
    const resultado = await processador.limpar(agora);
    expect(await ids('agenda_consultas', p)).toEqual(ficam.sort());
    expect(resultado).toMatchObject({ consultasApagadas: 2, consultasMantidas: 7 });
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
  });

  it('a lista de tabelas clínicas cobre toda chave que aponta para a consulta', async () => {
    const chaves = await owner.query(`select conrelid::regclass::text as tabela from pg_constraint
      where contype='f' and confrelid='agenda_consultas'::regclass and confdeltype <> 'c' order by 1`);
    expect(chaves.map((l: { tabela: string }) => l.tabela)).toEqual([...TABELAS_CLINICAS_DA_CONSULTA, 'agenda_solicitacoes'].sort());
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
