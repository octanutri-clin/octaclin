import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource } from 'typeorm';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { AvaliacaoRestricoesPacienteOrm } from '../../planos-alimentares/infraestrutura/avaliacao-restricoes-paciente.orm';
import { PlanoAlimentarEscolhaPacienteOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-escolha-paciente.orm';
import { PlanoAlimentarVersaoOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-versao.orm';
import { PlanoAlimentarOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar.orm';
import { ReconfirmacaoRestricoesOrm } from '../../planos-alimentares/infraestrutura/reconfirmacao-restricoes.orm';
import { RegistroAnaliseFactualOrm } from '../../planos-alimentares/infraestrutura/registro-analise-factual.orm';
import { RestricaoPacienteOrm } from '../../planos-alimentares/infraestrutura/restricao-paciente.orm';
import { RevisaoAvaliacaoRestricoesOrm } from '../../planos-alimentares/infraestrutura/revisao-avaliacao-restricoes.orm';
import { RevisaoRestricaoPacienteOrm } from '../../planos-alimentares/infraestrutura/revisao-restricao-paciente.orm';
import { SolicitacaoRestricaoPacienteOrm } from '../../planos-alimentares/infraestrutura/solicitacao-restricao-paciente.orm';
import { EnvioQuestionarioOrm } from '../../questionarios/infraestrutura/envio-questionario.orm';
import { RespostaCheckinOrm } from '../../questionarios/infraestrutura/resposta-checkin.orm';
import { AvaliacaoAntropometricaOrm } from '../infraestrutura/avaliacao-antropometrica.orm';
import { ColetaExameLaboratorialOrm } from '../infraestrutura/coleta-exame-laboratorial.orm';
import { CondutaTerapeuticaVersaoOrm } from '../infraestrutura/conduta-terapeutica-versao.orm';
import { CondutaTerapeuticaOrm } from '../infraestrutura/conduta-terapeutica.orm';
import { ConsentimentoGestacaoOrm } from '../infraestrutura/consentimento-gestacao.orm';
import { ConversaPortalPacienteOrm, MensagemPortalPacienteOrm } from '../infraestrutura/conversa-portal-paciente.orm';
import { DocumentoEmitidoOrm } from '../infraestrutura/documento-emitido.orm';
import { EvolucaoClinicaOrm } from '../infraestrutura/evolucao-clinica.orm';
import { EvolucaoFotograficaOrm } from '../infraestrutura/evolucao-fotografica.orm';
import { GestacaoPacienteOrm } from '../infraestrutura/gestacao-paciente.orm';
import { ReferenciaGestacaoOrm } from '../infraestrutura/referencia-gestacao.orm';
import { obterDataUltimoRegistroProntuario } from './ultimo-registro-prontuario';

/**
 * CV-03 D1: cada família do prontuário, sozinha, precisa segurar a ficha. As tabelas vêm das entidades, sem as
 * colunas obrigatórias que a consulta não lê. A conexão é a do dono: RLS e grants têm prova na suíte de RLS.
 */
const ENTIDADES = [
  AgendaConsultaOrm, AvaliacaoAntropometricaOrm, AvaliacaoRestricoesPacienteOrm, ColetaExameLaboratorialOrm, CondutaTerapeuticaOrm,
  CondutaTerapeuticaVersaoOrm, ConsentimentoGestacaoOrm, ConversaPortalPacienteOrm, DocumentoEmitidoOrm, EnvioQuestionarioOrm,
  EvolucaoClinicaOrm, EvolucaoFotograficaOrm, GestacaoPacienteOrm, MensagemPortalPacienteOrm, PlanoAlimentarEscolhaPacienteOrm,
  PlanoAlimentarOrm, PlanoAlimentarVersaoOrm, ReconfirmacaoRestricoesOrm, ReferenciaGestacaoOrm, RegistroAnaliseFactualOrm,
  RespostaCheckinOrm, RestricaoPacienteOrm, RevisaoAvaliacaoRestricoesOrm, RevisaoRestricaoPacienteOrm, SolicitacaoRestricaoPacienteOrm
];
const ANTIGA = '2001-03-10T12:00:00.000Z';
const RECENTE = '2026-03-10T00:00:00.000Z';

/** Tabela, coluna que carrega a data recente e colunas extras. As demais datas da linha ficam antigas. */
const FONTES: Array<[tabela: string, coluna: string, extras?: Record<string, string>]> = [
  ['evolucoes_clinicas', 'criado_em'],
  ['avaliacoes_antropometricas', 'avaliada_em'],
  ['documentos_emitidos', 'emitido_em'],
  ['agenda_consultas', 'inicio_em', { status: 'concluida' }],
  ['coletas_exames_laboratoriais', 'coletada_em'],
  ['evolucoes_fotograficas', 'capturada_em'],
  ['condutas_terapeuticas', 'criado_em'],
  ['planos_alimentares', 'criado_em'],
  ['registros_analises_factuais', 'criado_em'],
  ['restricoes_pacientes', 'atualizado_em'],
  ['restricoes_pacientes_revisoes', 'criado_em'],
  ['avaliacoes_restricoes_pacientes', 'atualizado_em'],
  ['avaliacoes_restricoes_revisoes', 'criado_em'],
  ['reconfirmacoes_restricoes', 'criado_em'],
  ['solicitacoes_restricoes_pacientes', 'atualizado_em'],
  ['gestacoes_pacientes', 'atualizado_em'],
  ['referencias_gestacao', 'criado_em'],
  ['consentimentos_gestacao', 'aceito_em'],
  ['respostas_checkin', 'criado_em'],
  ['respostas_checkin', 'finalizado_em']
];

const executar = process.env.RLS_TESTCONTAINERS === 'true';
(executar ? describe : describe.skip)('Último registro do prontuário (PostgreSQL descartável)', () => {
  let container: StartedTestContainer;
  let fonte: DataSource;
  let tenantId: string;
  let pacienteId: string;

  beforeAll(async () => {
    container = await new GenericContainer('postgres:15-alpine')
      .withEnvironment({ POSTGRES_USER: 'owner', POSTGRES_PASSWORD: 'owner-synthetic', POSTGRES_DB: 'ultimo_registro_test' })
      .withExposedPorts(5432)
      .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/i, 2))
      .start();
    fonte = new DataSource({
      type: 'postgres', host: container.getHost(), port: container.getMappedPort(5432), database: 'ultimo_registro_test',
      username: 'owner', password: 'owner-synthetic', synchronize: true, logging: false, entities: ENTIDADES
    });
    await fonte.initialize();
    await fonte.query(`do $$ declare c record; begin
      for c in select table_name, column_name from information_schema.columns
        where table_schema = 'public' and is_nullable = 'NO' and column_name <> 'id'
      loop execute format('alter table %I alter column %I drop not null', c.table_name, c.column_name); end loop; end $$`);
  }, 60000);

  afterAll(async () => {
    if (fonte?.isInitialized) await fonte.destroy();
    await container?.stop();
  }, 30000);

  beforeEach(() => {
    tenantId = randomUUID();
    pacienteId = randomUUID();
  });

  async function inserir(tabela: string, campos: Record<string, string>): Promise<string> {
    const colunas: Array<{ column_name: string }> = await fonte.query(
      `select column_name from information_schema.columns where table_name = $1 and column_name in ('criado_em', 'atualizado_em')`, [tabela]);
    const linha: Record<string, string> = {
      id: randomUUID(), tenant_id: tenantId, ...Object.fromEntries(colunas.map((c) => [c.column_name, ANTIGA])), ...campos
    };
    const nomes = Object.keys(linha);
    await fonte.query(`insert into ${tabela} (${nomes.join(', ')}) values (${nomes.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(linha));
    return linha.id;
  }
  const ultimo = (tenant = tenantId, paciente = pacienteId) => obterDataUltimoRegistroProntuario(fonte.manager, tenant, paciente);
  const recente = () => new Date(RECENTE);

  it('não encontra data quando a ficha não tem registro', async () => {
    await expect(ultimo()).resolves.toBeNull();
  });

  it.each(FONTES)('%s.%s segura a ficha sozinha, sem vazar para outra ficha ou outro tenant', async (tabela, coluna, extras = {}) => {
    await inserir(tabela, { paciente_id: pacienteId, ...extras, [coluna]: RECENTE });
    await expect(ultimo()).resolves.toEqual(recente());
    await expect(ultimo(tenantId, randomUUID())).resolves.toBeNull();
    await expect(ultimo(randomUUID(), pacienteId)).resolves.toBeNull();
  });

  it.each([
    ['condutas_terapeuticas', 'condutas_terapeuticas_versoes', 'conduta_terapeutica_id', 'atualizado_em'],
    ['planos_alimentares', 'plano_alimentar_versoes', 'plano_id', 'atualizado_em'],
    ['conversas_portal_paciente', 'mensagens_portal_paciente', 'conversa_id', 'criado_em']
  ])('%s antiga com linha recente em %s segura a ficha', async (pai, filha, chave, coluna) => {
    const paiId = await inserir(pai, { paciente_id: pacienteId });
    await inserir(filha, { [chave]: paiId, [coluna]: RECENTE });
    await expect(ultimo()).resolves.toEqual(recente());
    await expect(ultimo(tenantId, randomUUID())).resolves.toBeNull();
  });

  it('a troca escolhida pelo paciente em plano antigo segura a ficha', async () => {
    const plano = await inserir('planos_alimentares', { paciente_id: pacienteId });
    const versao = await inserir('plano_alimentar_versoes', { plano_id: plano });
    await inserir('plano_alimentar_escolhas_paciente', { versao_id: versao, criado_em: RECENTE });
    await expect(ultimo()).resolves.toEqual(recente());
  });

  it.each([
    ['condutas_terapeuticas', { arquivada_em: RECENTE, atualizado_em: RECENTE }],
    ['planos_alimentares', { arquivado_em: RECENTE, atualizado_em: RECENTE }],
    ['consentimentos_gestacao', { aceito_em: ANTIGA, revogado_em: RECENTE }]
  ])('mudança administrativa em %s não reinicia o prazo (política v1)', async (tabela, campos) => {
    await inserir(tabela, { paciente_id: pacienteId, ...campos });
    await expect(ultimo()).resolves.toEqual(new Date(ANTIGA));
  });

  it.each([
    ['avaliacoes_antropometricas', 'avaliada_em', {}],
    ['documentos_emitidos', 'emitido_em', {}],
    ['agenda_consultas', 'inicio_em', { status: 'concluida' }],
    ['coletas_exames_laboratoriais', 'coletada_em', {}],
    ['evolucoes_fotograficas', 'capturada_em', {}]
  ])('%s antigo lançado agora segura a ficha pela data do lançamento', async (tabela, coluna, extras) => {
    await inserir(tabela, { paciente_id: pacienteId, ...extras, [coluna]: ANTIGA, criado_em: RECENTE });
    await expect(ultimo()).resolves.toEqual(recente());
  });

  it('usa a data mais recente entre famílias diferentes', async () => {
    await inserir('evolucoes_clinicas', { paciente_id: pacienteId });
    await inserir('restricoes_pacientes', { paciente_id: pacienteId, atualizado_em: RECENTE });
    await inserir('respostas_checkin', { paciente_id: pacienteId });
    await expect(ultimo()).resolves.toEqual(recente());
  });

  it('consulta não concluída e questionário enviado sem resposta não são registro do prontuário', async () => {
    await inserir('agenda_consultas', { paciente_id: pacienteId, status: 'cancelada', inicio_em: RECENTE });
    await inserir('envios_questionario', { paciente_id: pacienteId, enviado_em: RECENTE });
    await expect(ultimo()).resolves.toBeNull();
  });
});
