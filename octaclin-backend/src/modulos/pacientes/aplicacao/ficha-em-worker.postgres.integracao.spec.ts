import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { Client } from 'pg';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { ProcessadorFollowupsAgenda } from '../../agenda/aplicacao/processador-followups-agenda';
import { ProcessadorReagendamentoAposFalta } from '../../agenda/aplicacao/processador-reagendamento-apos-falta';
import { ServicoFollowupsAgenda } from '../../agenda/aplicacao/servico-followups-agenda';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { OcorrenciaFollowupAgendaOrm } from '../../agenda/infraestrutura/ocorrencia-followup-agenda.orm';
import { PoliticaFollowupAgendaOrm } from '../../agenda/infraestrutura/politica-followup-agenda.orm';
import { ServicoLembretesAgenda } from '../../automacoes/aplicacao/servico-lembretes-agenda';
import { ProcessadorLembretesMateriais } from '../../comunicacoes/aplicacao/processador-lembretes-materiais';
import { ServicoComunicacoes } from '../../comunicacoes/aplicacao/servico-comunicacoes';
import { CanalNotificacaoOrm } from '../../comunicacoes/infraestrutura/canal-notificacao.orm';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { TemplateMensagemOrm } from '../../comunicacoes/infraestrutura/template-mensagem.orm';
import { EnvioMaterialPacienteOrm } from '../../materiais/infraestrutura/envio-material-paciente.orm';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { estadoFichaAceitaEscrita } from './ficha-em-worker';

let tenantDaRodada = '';
jest.mock('../../../infraestrutura/processamento/rodada-por-tenant', () => ({
  ...jest.requireActual('../../../infraestrutura/processamento/rodada-por-tenant'),
  executarPorTenantAtivo: jest.fn(async (_fonte, _logger, _nome, executar) => executar(tenantDaRodada))
}));

/**
 * CV-04 fatia 2: o SQL dos filtros e a disputa com a eliminação só existem no banco. As tabelas vêm das entidades
 * (`synchronize`) e a conexão é a do dono: isolamento por tenant e RLS têm prova própria nas suítes de RLS.
 */
const executar = process.env.RLS_TESTCONTAINERS === 'true';
(executar ? describe : describe.skip)('Ficha em worker (PostgreSQL descartável)', () => {
  const ESTADOS = ['ACTIVE', 'ARCHIVED', 'RETENTION_HELD', 'DELETION_PENDING', 'DELETED'] as const;
  const ACEITOS = ['ACTIVE', 'ARCHIVED', 'RETENTION_HELD'];
  const criptografia = new CriptografiaDadosSensiveis();
  const DIA = 86_400_000;
  let container: StartedTestContainer;
  let outra: Client;
  let fonte: DataSource;
  let executor: ExecutorTenant;
  let tenantId: string;
  let canalId: string;
  let templateId: string;
  let fichas: Record<string, string>;

  beforeAll(async () => {
    container = await new GenericContainer('postgres:15-alpine')
      .withEnvironment({ POSTGRES_USER: 'owner', POSTGRES_PASSWORD: 'owner-synthetic', POSTGRES_DB: 'ficha_worker_test' })
      .withExposedPorts(5432)
      .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/i, 2))
      .start();
    const conexao = { host: container.getHost(), port: container.getMappedPort(5432), database: 'ficha_worker_test' };
    outra = new Client({ ...conexao, user: 'owner', password: 'owner-synthetic' });
    await outra.connect();
    fonte = new DataSource({
      type: 'postgres', ...conexao, username: 'owner', password: 'owner-synthetic', synchronize: true, logging: false,
      entities: [PacienteOrm, AgendaConsultaOrm, OcorrenciaFollowupAgendaOrm, PoliticaFollowupAgendaOrm, EnvioMaterialPacienteOrm,
        MensagemNotificacaoOrm, CanalNotificacaoOrm, TemplateMensagemOrm, OutboxEventoOrm],
      extra: { max: 4, statement_timeout: 5000 }
    });
    await fonte.initialize();
    await outra.query('create unique index uq_ocorrencia_chave on ocorrencias_followup_agenda (tenant_id, chave_idempotencia)');
    executor = new ExecutorTenant(fonte);
  }, 60000);

  afterAll(async () => {
    if (fonte?.isInitialized) await fonte.destroy();
    await outra?.end();
    await container?.stop();
  }, 30000);

  beforeEach(async () => {
    tenantId = randomUUID();
    tenantDaRodada = tenantId;
    const contato = criptografia.criptografar(JSON.stringify({ email: 'paciente@example.com', preferencias: {
      email: true, whatsapp: false, canalPreferido: 'qualquer', horarioPermitido: { inicio: '00:00', fim: '23:59', timezone: 'UTC' } } }));
    fichas = {};
    for (const estado of ESTADOS) {
      const ficha = await fonte.getRepository(PacienteOrm).save({
        id: randomUUID(), tenantId, profissionalResponsavelId: randomUUID(), nomeCriptografado: criptografia.criptografar('Ficha sintética'),
        contatoCriptografado: contato, statusCicloVida: estado, buscaHashes: [], statusAdesao: 'ativo'
      } as never) as unknown as PacienteOrm;
      fichas[estado] = ficha.id;
    }
    canalId = randomUUID();
    templateId = randomUUID();
    await fonte.getRepository(CanalNotificacaoOrm).save({ id: canalId, tenantId, tipo: 'email', nome: 'Canal sintético', ativo: true, configuracao: {} } as never);
    await fonte.getRepository(TemplateMensagemOrm).save({ id: templateId, tenantId, canal: 'email', nome: 'Modelo sintético', aprovado: true,
      codigoExterno: 'octaclin_inicial_material_nao_visualizado', conteudo: { evento: 'agenda.consulta.reagendamento_proativo' } } as never);
  });

  const comunicacoes = (exec: unknown = executor) => new ServicoComunicacoes(exec as ExecutorTenant, {} as never, criptografia);
  const estadosDe = (ids: Array<string | null | undefined>) => ESTADOS.filter((estado) => ids.includes(fichas[estado]));
  async function criarConsultas(dados: Record<string, unknown>) {
    const consultas: Record<string, string> = {};
    for (const estado of ESTADOS) {
      consultas[estado] = randomUUID();
      await fonte.getRepository(AgendaConsultaOrm).save({ id: consultas[estado], tenantId, pacienteId: fichas[estado], titulo: 'Consulta sintética', ...dados } as never);
    }
    return consultas;
  }
  const estadosPorConsulta = (consultas: Record<string, string>, ids: string[]) => ESTADOS.filter((estado) => ids.includes(consultas[estado]));

  it('filtro direto na tabela de pacientes devolve só os três estados aceitos', async () => {
    const achadas = await fonte.getRepository(PacienteOrm).find({ where: { tenantId, statusCicloVida: estadoFichaAceitaEscrita() } });
    expect(estadosDe(achadas.map((ficha) => ficha.id))).toEqual(ACEITOS);
  });

  it('mensagem de sistema e de automação só nascem para ficha aceita', async () => {
    for (const estado of ESTADOS) {
      const aceita = ACEITOS.includes(estado);
      const base = { pacienteId: fichas[estado], canalId, templateId, payload: {} };
      const sistema = await comunicacoes().dispararMensagemSistema(tenantId, { ...base, chaveIdempotencia: `sistema:${estado}` });
      expect(sistema !== null).toBe(aceita);
      await expect(comunicacoes().enfileirarMensagemAutomacao(tenantId, {
        pacienteId: fichas[estado], canalId, templateId, intervaloMinimoHoras: 0, chaveIdempotencia: `automacao:${estado}`
      })).resolves.toMatchObject(aceita ? { status: 'enfileirada' } : { status: 'ignorada', motivo: 'ficha_indisponivel' });
    }
    const mensagens = await fonte.getRepository(MensagemNotificacaoOrm).find({ where: { tenantId } });
    expect(mensagens).toHaveLength(6);
    expect(estadosDe(mensagens.map((mensagem) => mensagem.pacienteId))).toEqual(ACEITOS);
    expect(await fonte.getRepository(OutboxEventoOrm).count({ where: { tenantId } })).toBe(6);
  });

  it('lembrete de material: o agendador só emite evento, e o portal só recebe aviso, para ficha aceita', async () => {
    const envios: Record<string, string> = {};
    for (const estado of ESTADOS) {
      envios[estado] = randomUUID();
      await fonte.getRepository(EnvioMaterialPacienteOrm).save({ id: envios[estado], tenantId, pacienteId: fichas[estado], materialId: randomUUID(),
        status: 'enviado', proximoLembreteEm: new Date(Date.now() - 1000), enviadoPorUsuarioId: randomUUID() } as never);
    }
    await new ProcessadorLembretesMateriais({} as never, executor).agendarPendentes();
    const eventos = await fonte.getRepository(OutboxEventoOrm).find({ where: { tenantId } });
    const agendados = eventos.map((evento) => (evento.payload as { envioId: string }).envioId);
    expect(estadosPorConsulta(envios, agendados)).toEqual(ACEITOS);
    for (const estado of ESTADOS) {
      await comunicacoes().processarLembreteMaterialNaoVisualizado(tenantId, { envioId: envios[estado], chaveIdempotencia: `material:${estado}` });
    }
    const mensagens = await fonte.getRepository(MensagemNotificacaoOrm).find({ where: { tenantId } });
    expect(estadosDe(mensagens.map((mensagem) => mensagem.pacienteId))).toEqual(ACEITOS);
  });

  it('follow-up: reconcilia e reivindica só ocorrência de ficha aceita', async () => {
    const consultas = await criarConsultas({ status: 'agendada', inicioEm: new Date(Date.now() + 5 * DIA), fimEm: new Date(Date.now() + 5 * DIA + 3600_000) });
    await fonte.getRepository(PoliticaFollowupAgendaOrm).save({ id: randomUUID(), tenantId, consultaId: null, ativo: true, versao: 1,
      etapas: [{ unidade: 'hora', valor: 24, condicao: 'sempre' }] } as never);
    await expect(new ServicoFollowupsAgenda(executor, criptografia).reconciliarPendentes(tenantId)).resolves.toBe(3);
    const repo = fonte.getRepository(OcorrenciaFollowupAgendaOrm);
    expect(estadosPorConsulta(consultas, (await repo.find({ where: { tenantId } })).map((item) => item.consultaId))).toEqual(ACEITOS);

    // Ocorrência antiga de uma ficha que entrou em eliminação depois: fica parada, sem ser reivindicada.
    const [modelo] = await repo.find({ where: { tenantId } });
    for (const estado of ['DELETION_PENDING', 'DELETED']) {
      await repo.save({ ...modelo, id: randomUUID(), consultaId: consultas[estado], chaveIdempotencia: `antiga:${estado}` });
    }
    await repo.update({ tenantId }, { disponivelEm: new Date(Date.now() - 1000) });
    const processador = new ProcessadorFollowupsAgenda({} as never, executor, new ServicoFollowupsAgenda(executor, criptografia), comunicacoes(), criptografia);
    await processador.processarTenant(tenantId);
    const reivindicadas = (await repo.find({ where: { tenantId } })).filter((item) => item.reivindicadoEm).map((item) => item.consultaId);
    expect(estadosPorConsulta(consultas, reivindicadas)).toEqual(ACEITOS);
  });

  it('reagendamento após falta: só ficha aceita recebe mensagem e muda de estado', async () => {
    const consultas = await criarConsultas({ status: 'falta', inicioEm: new Date(Date.now() - DIA - 3600_000), fimEm: new Date(Date.now() - DIA),
      payload: { reagendamentoAposFalta: { estado: 'aprovado', registradoEm: new Date(Date.now() - DIA).toISOString() } } });
    await new ProcessadorReagendamentoAposFalta({} as never, executor, comunicacoes(), criptografia).processarTenant(tenantId);
    const gravadas = await fonte.getRepository(AgendaConsultaOrm).find({ where: { tenantId } });
    const enfileiradas = gravadas.filter((consulta) => (consulta.payload.reagendamentoAposFalta as { estado: string }).estado === 'enfileirado');
    expect(estadosPorConsulta(consultas, enfileiradas.map((consulta) => consulta.id))).toEqual(ACEITOS);
    const mensagens = await fonte.getRepository(MensagemNotificacaoOrm).find({ where: { tenantId } });
    expect(estadosDe(mensagens.map((mensagem) => mensagem.pacienteId))).toEqual(ACEITOS);
  });

  it('lembrete legado da agenda: a busca só traz consulta de ficha aceita', async () => {
    const agora = new Date();
    await criarConsultas({ status: 'agendada', inicioEm: new Date(agora.getTime() + DIA), fimEm: new Date(agora.getTime() + DIA + 3600_000) });
    const servico = new ServicoLembretesAgenda(executor, comunicacoes(), criptografia as never);
    await expect(servico.processarLembretesConsulta(tenantId, agora)).resolves.toMatchObject({ consultasAvaliadas: 3 });
  });

  it('eliminação em andamento: o worker espera o lock da ficha e, com DELETED, não grava nada', async () => {
    const pacienteId = fichas.ACTIVE;
    await outra.query('begin');
    await outra.query('select id from pacientes where id = $1 for update', [pacienteId]);
    await outra.query("update pacientes set status_ciclo_vida = 'DELETED' where id = $1", [pacienteId]);
    const disparo = comunicacoes().dispararMensagemSistema(tenantId, { pacienteId, canalId, templateId, payload: {} });
    try {
      await esperarBloqueio();
    } finally {
      await outra.query('commit');
    }
    await expect(disparo).resolves.toBeNull();
    expect(await fonte.getRepository(MensagemNotificacaoOrm).count({ where: { tenantId } })).toBe(0);
    expect(await fonte.getRepository(OutboxEventoOrm).count({ where: { tenantId } })).toBe(0);
  }, 15000);

  it('worker em andamento: a eliminação não pega a ficha antes do commit da mensagem', async () => {
    const pacienteId = fichas.ACTIVE;
    let disputa: unknown;
    const comDisputa = { executar: <T>(tenant: string, operacao: (gerenciador: EntityManager) => Promise<T>) =>
      executor.executar(tenant, async (gerenciador) => {
        const resultado = await operacao(gerenciador);
        disputa = await outra.query('select id from pacientes where id = $1 for update nowait', [pacienteId]).catch((erro) => erro);
        return resultado;
      }) };
    await expect(comunicacoes(comDisputa).enfileirarMensagemAutomacao(tenantId, {
      pacienteId, canalId, templateId, intervaloMinimoHoras: 0, chaveIdempotencia: 'disputa'
    })).resolves.toMatchObject({ status: 'enfileirada' });
    expect(disputa).toMatchObject({ code: '55P03' });
  }, 15000);

  it('R4-741-02: eliminação confirmada durante o agendamento do material não deixa evento nem adia o lembrete', async () => {
    const envioId = randomUUID();
    const vencimento = new Date(Date.now() - 1000);
    await fonte.getRepository(EnvioMaterialPacienteOrm).save({ id: envioId, tenantId, pacienteId: fichas.ACTIVE, materialId: randomUUID(),
      status: 'enviado', proximoLembreteEm: vencimento, enviadoPorUsuarioId: randomUUID() } as never);
    await outra.query('begin');
    await outra.query("update pacientes set status_ciclo_vida = 'DELETED' where id = $1", [fichas.ACTIVE]);
    const rodada = new ProcessadorLembretesMateriais({} as never, executor).agendarPendentes();
    try {
      await esperarBloqueio();
      // O worker espera a ficha sem segurar o envio: quem tem a ficha ainda consegue mexer no envio.
      await outra.query('select id from envios_material_paciente where id = $1 for update nowait', [envioId]);
    } finally {
      await outra.query('commit');
      await rodada;
    }
    expect(await fonte.getRepository(OutboxEventoOrm).count({ where: { tenantId } })).toBe(0);
    expect((await fonte.getRepository(EnvioMaterialPacienteOrm).findOneByOrFail({ id: envioId })).proximoLembreteEm).toEqual(vencimento);
  }, 15000);

  it('R4-741-02: material visto enquanto o worker esperava a ficha não gera lembrete', async () => {
    const envioId = randomUUID();
    await fonte.getRepository(EnvioMaterialPacienteOrm).save({ id: envioId, tenantId, pacienteId: fichas.ACTIVE, materialId: randomUUID(),
      status: 'enviado', proximoLembreteEm: new Date(Date.now() - 1000), enviadoPorUsuarioId: randomUUID() } as never);
    await outra.query('begin');
    await outra.query('select id from pacientes where id = $1 for update', [fichas.ACTIVE]);
    const rodada = new ProcessadorLembretesMateriais({} as never, executor).agendarPendentes();
    try {
      await esperarBloqueio();
      await outra.query('update envios_material_paciente set visualizado_em = now() where id = $1', [envioId]);
    } finally {
      await outra.query('commit');
      await rodada;
    }
    expect(await fonte.getRepository(OutboxEventoOrm).count({ where: { tenantId } })).toBe(0);
  }, 15000);

  async function followupReconciliado() {
    const consultas = await criarConsultas({ status: 'agendada', inicioEm: new Date(Date.now() + 5 * DIA), fimEm: new Date(Date.now() + 5 * DIA + 3600_000) });
    await fonte.getRepository(PoliticaFollowupAgendaOrm).save({ id: randomUUID(), tenantId, consultaId: null, ativo: true, versao: 1,
      etapas: [{ unidade: 'hora', valor: 24, condicao: 'sempre' }] } as never);
    const servico = new ServicoFollowupsAgenda(executor, criptografia);
    await servico.reconciliarPendentes(tenantId);
    return { consultas, servico, repo: fonte.getRepository(OcorrenciaFollowupAgendaOrm) };
  }

  it('R4-741-03: quem já tem a consulta altera a ocorrência sem deadlock com a reconciliação', async () => {
    const { consultas, servico, repo } = await followupReconciliado();
    await fonte.getRepository(PoliticaFollowupAgendaOrm).update({ tenantId }, { versao: 2 });
    await outra.query('begin');
    await outra.query('select id from pacientes where id = $1 for share', [fichas.ACTIVE]);
    await outra.query('select id from agenda_consultas where id = $1 for update', [consultas.ACTIVE]);
    const rodada = servico.reconciliarPendentes(tenantId).then(() => undefined, (erro) => erro);
    let conflito: unknown;
    try {
      await esperarBloqueio();
      conflito = await outra.query('update ocorrencias_followup_agenda set politica_versao = 2 where consulta_id = $1', [consultas.ACTIVE]).then(() => undefined, (erro) => erro);
    } finally {
      await outra.query(conflito ? 'rollback' : 'commit');
    }
    expect([conflito, await rodada]).toEqual([undefined, undefined]);
    expect((await repo.findOneByOrFail({ tenantId, consultaId: consultas.ACTIVE })).politicaVersao).toBe(2);
  }, 15000);

  it('R4-741-03: consulta remarcada enquanto o worker esperava é reconciliada pelo horário novo', async () => {
    const consultas = await criarConsultas({ status: 'agendada', inicioEm: new Date(Date.now() + 5 * DIA), fimEm: new Date(Date.now() + 5 * DIA + 3600_000) });
    await fonte.getRepository(PoliticaFollowupAgendaOrm).save({ id: randomUUID(), tenantId, consultaId: null, ativo: true, versao: 1,
      etapas: [{ unidade: 'hora', valor: 24, condicao: 'sempre' }] } as never);
    const novoInicio = new Date(Date.now() + 9 * DIA);
    await outra.query('begin');
    await outra.query('update agenda_consultas set inicio_em = $2 where id = $1', [consultas.ACTIVE, novoInicio]);
    await outra.query("update agenda_consultas set status = 'cancelada' where id = $1", [consultas.ARCHIVED]);
    const rodada = new ServicoFollowupsAgenda(executor, criptografia).reconciliarPendentes(tenantId);
    try {
      await esperarBloqueio();
    } finally {
      await outra.query('commit');
    }
    await expect(rodada).resolves.toBe(2);
    const ocorrencias = await fonte.getRepository(OcorrenciaFollowupAgendaOrm).find({ where: { tenantId } });
    expect(ocorrencias.find((item) => item.consultaId === consultas.ACTIVE)?.inicioConsultaEm).toEqual(novoInicio);
    expect(estadosPorConsulta(consultas, ocorrencias.map((item) => item.consultaId))).toEqual(['ACTIVE', 'RETENTION_HELD']);
  }, 15000);

  it('R4-741-04: reivindicação vencida de ficha bloqueada sai de "processando" sem criar entrega', async () => {
    const { consultas, repo } = await followupReconciliado();
    const modelo = await repo.findOneByOrFail({ tenantId, consultaId: consultas.ACTIVE });
    await repo.delete({ tenantId });
    const agora = new Date();
    const vencida = new Date(agora.getTime() - 6 * 60_000);
    const criar = (consultaId: string, chave: string, reivindicadoEm: Date) => repo.save({ ...modelo, id: randomUUID(), consultaId,
      chaveIdempotencia: chave, status: 'processando' as const, reivindicadoEm, disponivelEm: vencida });
    const pendente = await criar(consultas.DELETION_PENDING, 'presa:pendente', vencida);
    const eliminada = await criar(consultas.DELETED, 'presa:eliminada', vencida);
    const comMensagem = await criar(consultas.DELETION_PENDING, 'presa:mensagem', vencida);
    const recente = await criar(consultas.DELETION_PENDING, 'recente', agora);
    const mensagemId = randomUUID();
    await fonte.getRepository(MensagemNotificacaoOrm).save({ id: mensagemId, tenantId, pacienteId: fichas.DELETION_PENDING, canalId, templateId,
      status: 'pendente', chaveIdempotencia: 'presa:mensagem', payload: {} } as never);
    const processador = new ProcessadorFollowupsAgenda({} as never, executor, new ServicoFollowupsAgenda(executor, criptografia), comunicacoes(), criptografia);
    await processador.processarTenant(tenantId, agora);
    const ler = (id: string) => repo.findOneByOrFail({ id });
    for (const { id } of [pendente, eliminada]) await expect(ler(id)).resolves.toMatchObject({ status: 'suprimida', motivo: 'ficha_indisponivel', mensagemId: null });
    // A mensagem já existia: a ocorrência aponta para ela, e a última milha cancela o envio.
    await expect(ler(comMensagem.id)).resolves.toMatchObject({ status: 'enfileirada', mensagemId });
    await expect(ler(recente.id)).resolves.toMatchObject({ status: 'processando' });
    expect(await fonte.getRepository(MensagemNotificacaoOrm).count({ where: { tenantId } })).toBe(1);
  }, 15000);

  /** Agenda uma única consulta para o lembrete legado e devolve o serviço com um gancho entre o envio e o registro. */
  async function lembreteLegado(depoisDoEnvio: (consultaId: string) => Promise<unknown>) {
    const agora = new Date();
    const consultaId = randomUUID();
    const repo = fonte.getRepository(AgendaConsultaOrm);
    await repo.save({ id: consultaId, tenantId, pacienteId: fichas.ACTIVE, titulo: 'Consulta sintética', status: 'agendada',
      inicioEm: new Date(agora.getTime() + DIA), fimEm: new Date(agora.getTime() + DIA + 3600_000) } as never);
    await fonte.getRepository(TemplateMensagemOrm).update({ tenantId }, { conteudo: { evento: 'agenda.consulta.lembrete' } });
    const canal = comunicacoes();
    const disparar = canal.dispararMensagemSistema.bind(canal);
    jest.spyOn(canal, 'publicarEventoNotificacao').mockResolvedValue(undefined as never);
    const envio = jest.spyOn(canal, 'dispararMensagemSistema').mockImplementation(async (tenant, dados) => {
      const mensagem = await disparar(tenant, dados);
      await depoisDoEnvio(consultaId);
      return mensagem;
    });
    return { agora, consultaId, envio, ler: () => repo.findOneByOrFail({ id: consultaId }), servico: new ServicoLembretesAgenda(executor, canal, criptografia) };
  }

  it('R4-741-06: consulta cancelada ou remarcada pela equipe durante o lembrete não volta ao estado antigo', async () => {
    const novoInicio = new Date(Date.now() + 9 * DIA);
    for (const alteracao of [
      { status: 'cancelada' as const, payload: { motivo: 'sintético' } },
      { status: 'agendada' as const, inicioEm: novoInicio, fimEm: new Date(novoInicio.getTime() + 3600_000), payload: { historico: ['remarcada'] } }
    ]) {
      const { agora, consultaId, ler, servico } = await lembreteLegado((id) => fonte.getRepository(AgendaConsultaOrm).update({ id }, alteracao));
      await expect(servico.processarLembretesConsulta(tenantId, agora)).resolves.toEqual({ consultasAvaliadas: 1, lembretesProcessados: 0, lembretesIgnorados: 1 });
      const gravada = await ler();
      expect(gravada).toMatchObject(alteracao);
      expect(gravada.notificacoes?.lembrete24h).toBeUndefined();
      await fonte.getRepository(AgendaConsultaOrm).delete({ id: consultaId });
    }
  }, 15000);

  it('R4-741-06: o registro do lembrete preserva o que a equipe gravou na mesma consulta', async () => {
    const { agora, ler, servico } = await lembreteLegado((id) => fonte.getRepository(AgendaConsultaOrm).update({ id }, {
      titulo: 'Título novo', payload: { anotacao: 'da equipe' }, notificacoes: { confirmacaoPaciente: { status: 'confirmada' } }
    }));
    await expect(servico.processarLembretesConsulta(tenantId, agora)).resolves.toMatchObject({ lembretesProcessados: 1 });
    await expect(ler()).resolves.toMatchObject({
      titulo: 'Título novo', status: 'agendada',
      payload: { anotacao: 'da equipe', automacoes: [{ tipo: 'agenda.consulta.lembrete', status: 'processado' }] },
      notificacoes: { confirmacaoPaciente: { status: 'confirmada' }, lembrete24h: { status: 'processado' } }
    });
  }, 15000);

  it('R4-741-06: cancelamento confirmado depois da seleção do lote impede o envio', async () => {
    const { agora, consultaId, envio, servico } = await lembreteLegado(async () => undefined);
    const interno = servico as unknown as { comunicacoes: ServicoComunicacoes };
    const listar = interno.comunicacoes.listarCanais.bind(interno.comunicacoes);
    jest.spyOn(interno.comunicacoes, 'listarCanais').mockImplementation(async (tenant) => {
      await fonte.getRepository(AgendaConsultaOrm).update({ id: consultaId }, { status: 'cancelada' });
      return listar(tenant);
    });
    await expect(servico.processarLembretesConsulta(tenantId, agora)).resolves.toMatchObject({ lembretesProcessados: 0, lembretesIgnorados: 1 });
    expect(envio).not.toHaveBeenCalled();
  }, 15000);

  /** Ocorrência pronta para envio, e um gancho que roda quando o worker lê os canais, já com a reivindicação feita. */
  async function followupComPausa(durante: (id: string, repo: Repository<OcorrenciaFollowupAgendaOrm>) => Promise<unknown>) {
    const { consultas, repo } = await followupReconciliado();
    const { id } = await repo.findOneByOrFail({ tenantId, consultaId: consultas.ACTIVE });
    await repo.update({ id }, { disponivelEm: new Date(Date.now() - 10 * 60_000) });
    await fonte.getRepository(TemplateMensagemOrm).update({ tenantId }, { conteudo: { evento: 'agenda.consulta.lembrete' } });
    const canal = comunicacoes();
    const listar = canal.listarCanais.bind(canal);
    jest.spyOn(canal, 'listarCanais').mockImplementation(async (tenant) => { await durante(id, repo); return listar(tenant); });
    const processador = new ProcessadorFollowupsAgenda({} as never, executor, new ServicoFollowupsAgenda(executor, criptografia), canal, criptografia);
    return { canal, processador, ler: () => repo.findOneByOrFail({ id }) };
  }

  it('R4-741-07: worker lento não reabre nem envia a ocorrência que a varredura encerrou', async () => {
    const encerrar = (id: string, repo: Repository<OcorrenciaFollowupAgendaOrm>) => repo.update({ id }, { status: 'suprimida', motivo: 'ficha_indisponivel' });
    for (const falhar of [false, true]) {
      const { canal, processador, ler } = await followupComPausa(encerrar);
      if (falhar) jest.spyOn(canal, 'listarTemplates').mockRejectedValue(new Error('falha sintética'));
      await processador.processarTenant(tenantId);
      await expect(ler()).resolves.toMatchObject({ status: 'suprimida', motivo: 'ficha_indisponivel', tentativas: 0 });
      expect(await fonte.getRepository(MensagemNotificacaoOrm).count({ where: { tenantId } })).toBe(0);
      await fonte.getRepository(OcorrenciaFollowupAgendaOrm).delete({ tenantId });
      await fonte.getRepository(PoliticaFollowupAgendaOrm).delete({ tenantId });
      await fonte.getRepository(AgendaConsultaOrm).delete({ tenantId });
    }
  }, 15000);

  it.each([['com sucesso', false, false], ['com falha', true, false], ['sem canal', false, true]])(
    'R4-741-07: reivindicação refeita por outro worker não é alterada pelo antigo que termina %s', async (_caso, falhar, semCanal) => {
      const nova = new Date(Date.now() + 1);
      const { canal, processador, ler } = await followupComPausa((id, repo) => repo.update({ id }, { status: 'processando', reivindicadoEm: nova }));
      if (falhar) jest.spyOn(canal, 'listarTemplates').mockRejectedValue(new Error('falha sintética'));
      if (semCanal) await fonte.getRepository(CanalNotificacaoOrm).update({ tenantId }, { ativo: false });
      await processador.processarTenant(tenantId, new Date(nova.getTime() - 60_000));
      await expect(ler()).resolves.toMatchObject({ status: 'processando', reivindicadoEm: nova, tentativas: 0, mensagemId: null });
      expect(await fonte.getRepository(MensagemNotificacaoOrm).count({ where: { tenantId } })).toBe(0);
    }, 15000);

  it('R4-741-08: um envio de material defeituoso não impede os seguintes', async () => {
    const criar = async (estado: string, atraso: number) => {
      const id = randomUUID();
      await fonte.getRepository(EnvioMaterialPacienteOrm).save({ id, tenantId, pacienteId: fichas[estado], materialId: randomUUID(),
        status: 'enviado', proximoLembreteEm: new Date(Date.now() - atraso), enviadoPorUsuarioId: randomUUID() } as never);
      return id;
    };
    const defeituoso = await criar('ACTIVE', 9000);
    const bom = await criar('ARCHIVED', 1000);
    // A restrição faz o banco recusar só o primeiro candidato, já dentro da transação dele.
    await outra.query(`alter table outbox_eventos add constraint ck_defeito_sintetico check (payload ->> 'envioId' <> '${defeituoso}')`);
    const aviso = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      await new ProcessadorLembretesMateriais({} as never, executor).agendarPendentes();
      const textos = aviso.mock.calls.map((chamada) => String(chamada[0])).join('\n');
      expect(textos).toContain('1 de 2');
      expect(textos).not.toContain(defeituoso);
      expect(textos).not.toContain(fichas.ACTIVE);
    } finally {
      aviso.mockRestore();
      await outra.query('alter table outbox_eventos drop constraint ck_defeito_sintetico');
    }
    const eventos = await fonte.getRepository(OutboxEventoOrm).find({ where: { tenantId } });
    expect(eventos.map((evento) => (evento.payload as { envioId: string }).envioId)).toEqual([bom]);
    // O rollback do candidato defeituoso não adia o prazo: ele volta na próxima rodada.
    expect((await fonte.getRepository(EnvioMaterialPacienteOrm).findOneByOrFail({ id: defeituoso })).proximoLembreteEm!.getTime()).toBeLessThan(Date.now());
  }, 15000);

  /** Só segue quando o banco mostra uma sessão esperando a conexão que segura a ficha. */
  async function esperarBloqueio() {
    const { rows: [{ pid }] } = await outra.query('select pg_backend_pid() as pid');
    for (let tentativa = 0; tentativa < 100; tentativa++) {
      const [{ total }] = await fonte.query(
        'select count(*)::int as total from pg_stat_activity where $1 = any(pg_blocking_pids(pid))', [pid]);
      if (total > 0) return;
      await new Promise((resolver) => setTimeout(resolver, 20));
    }
    throw new Error('O worker não esperou o lock da ficha.');
  }
});
