import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource } from 'typeorm';
import { UserActionLogOrm } from '../../../infraestrutura/auditoria/user-action-log.orm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { ServicoAgenda } from '../../agenda/aplicacao/servico-agenda';
import { ServicoFinanceiroAgenda } from '../../agenda/aplicacao/servico-financeiro-agenda';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { ExecucaoRegraOrm } from '../../automacoes/infraestrutura/execucao-regra.orm';
import { RegraAutomacaoOrm } from '../../automacoes/infraestrutura/regra-automacao.orm';
import { WebhookAssinaturaOrm } from '../../integracoes/infraestrutura/webhook-assinatura.orm';
import { WebhookEntregaOrm } from '../../integracoes/infraestrutura/webhook-entrega.orm';
import { ArquivoMidiaOrm } from '../../mobile/infraestrutura/arquivo-midia.orm';
import { LogDiarioRapidoOrm } from '../../mobile/infraestrutura/log-diario-rapido.orm';
import { NotificacaoOrm } from '../../notificacoes/infraestrutura/notificacao.orm';
import { PreferenciaNotificacaoUsuarioOrm } from '../../notificacoes/infraestrutura/preferencia-notificacao-usuario.orm';
import { ServicoPlanosAlimentares } from '../../planos-alimentares/aplicacao/servico-planos-alimentares';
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
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { ServicoQuestionarios } from '../../questionarios/aplicacao/servico-questionarios';
import { EnvioQuestionarioOrm } from '../../questionarios/infraestrutura/envio-questionario.orm';
import { RespostaCheckinOrm } from '../../questionarios/infraestrutura/resposta-checkin.orm';
import { RespostaValorOrm } from '../../questionarios/infraestrutura/resposta-valor.orm';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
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
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { ReferenciaGestacaoOrm } from '../infraestrutura/referencia-gestacao.orm';
import { LIMITE_CONCLUSAO_SEM_DATA, obterDataUltimoRegistroProntuario } from './ultimo-registro-prontuario';

/**
 * CV-03 D1: cada família do prontuário, sozinha, precisa segurar a ficha. As tabelas vêm das entidades, sem as
 * colunas obrigatórias que a consulta não lê. A conexão é a do dono: RLS e grants têm prova na suíte de RLS.
 */
const ENTIDADES = [
  AgendaConsultaOrm, AvaliacaoAntropometricaOrm, AvaliacaoRestricoesPacienteOrm, ColetaExameLaboratorialOrm, CondutaTerapeuticaOrm,
  CondutaTerapeuticaVersaoOrm, ConsentimentoGestacaoOrm, ConversaPortalPacienteOrm, DocumentoEmitidoOrm, EnvioQuestionarioOrm,
  EvolucaoClinicaOrm, EvolucaoFotograficaOrm, GestacaoPacienteOrm, MensagemPortalPacienteOrm, PlanoAlimentarEscolhaPacienteOrm,
  PlanoAlimentarOrm, PlanoAlimentarVersaoOrm, ReconfirmacaoRestricoesOrm, ReferenciaGestacaoOrm, RegistroAnaliseFactualOrm,
  RespostaCheckinOrm, RestricaoPacienteOrm, RevisaoAvaliacaoRestricoesOrm, RevisaoRestricaoPacienteOrm, SolicitacaoRestricaoPacienteOrm,
  ArquivoMidiaOrm, LogDiarioRapidoOrm, PacienteOrm, ProfissionalOrm, UsuarioOrm, RespostaValorOrm, UserActionLogOrm, OutboxEventoOrm,
  NotificacaoOrm, PreferenciaNotificacaoUsuarioOrm, WebhookAssinaturaOrm, WebhookEntregaOrm, RegraAutomacaoOrm, ExecucaoRegraOrm
];
const ANTIGA = '2001-03-10T12:00:00.000Z';
const RECENTE = '2026-03-10T00:00:00.000Z';
const comDesfecho = (...registradoEm: unknown[]) => JSON.stringify({
  historico: registradoEm.map((data) => ({ acao: 'desfecho_registrado', status: 'concluida', registradoEm: data }))
});
/** Conclusão datada e antiga: isola as demais datas da consulta. */
const DESFECHO_ANTIGO = comDesfecho(ANTIGA);

/** Tabela, coluna que carrega a data recente e colunas extras. As demais datas da linha ficam antigas. */
const FONTES: Array<[tabela: string, coluna: string, extras?: Record<string, string>]> = [
  ['evolucoes_clinicas', 'criado_em'],
  ['avaliacoes_antropometricas', 'avaliada_em'],
  ['documentos_emitidos', 'emitido_em'],
  ['agenda_consultas', 'inicio_em', { status: 'concluida', payload: DESFECHO_ANTIGO }],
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
  ['solicitacoes_restricoes_pacientes', 'criado_em'],
  ['solicitacoes_restricoes_pacientes', 'decidido_em'],
  ['gestacoes_pacientes', 'criado_em'],
  ['logs_diario_rapido', 'registrado_em'],
  ...['exame', 'documento', 'foto', 'diario'].map((categoria): [string, string, Record<string, string>] =>
    ['arquivos_midia', 'confirmado_em', { categoria, status: 'confirmado' }]),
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
  let executor: ExecutorTenant;
  const criptografia = new CriptografiaDadosSensiveis();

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
    executor = new ExecutorTenant(fonte);
    await fonte.query(`do $$ declare c record; begin
      for c in select table_name, column_name from information_schema.columns
        where table_schema = 'public' and is_nullable = 'NO' and column_name <> 'id'
          and (table_name, column_name) not in (select table_name, column_name from information_schema.key_column_usage where table_schema = 'public')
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
    ['condutas_terapeuticas', 'condutas_terapeuticas_versoes', 'conduta_terapeutica_id', 'publicada_em'],
    ['planos_alimentares', 'plano_alimentar_versoes', 'plano_id', 'publicada_em'],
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
    ['consentimentos_gestacao', { aceito_em: ANTIGA, revogado_em: RECENTE }],
    ['gestacoes_pacientes', { compartilhada_em: RECENTE, atualizado_em: RECENTE }],
    ['solicitacoes_restricoes_pacientes', { estado: 'em_analise', atualizado_em: RECENTE }],
    ['solicitacoes_restricoes_pacientes', { estado: 'cancelada', atualizado_em: RECENTE }],
    ['logs_diario_rapido', { registrado_em: ANTIGA, revisado_em: RECENTE }],
    ['agenda_consultas', { status: 'concluida', inicio_em: ANTIGA, atualizado_em: RECENTE,
      payload: DESFECHO_ANTIGO }]
  ])('mudança administrativa em %s não reinicia o prazo (política v1)', async (tabela, campos) => {
    await inserir(tabela, { paciente_id: pacienteId, ...campos });
    await expect(ultimo()).resolves.toEqual(new Date(ANTIGA));
  });

  it.each([
    ['avaliacoes_antropometricas', 'avaliada_em', {}],
    ['documentos_emitidos', 'emitido_em', {}],
    ['agenda_consultas', 'inicio_em', { status: 'concluida', payload: DESFECHO_ANTIGO }],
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

  it('anexo não confirmado, temporário, de exportação ou administrativo não é registro do prontuário', async () => {
    await inserir('arquivos_midia', { paciente_id: pacienteId, categoria: 'documento', status: 'pendente', criado_em: RECENTE });
    for (const categoria of ['temporario', 'exportacao', 'administrativo']) {
      await inserir('arquivos_midia', { paciente_id: pacienteId, categoria, status: 'confirmado', confirmado_em: RECENTE });
    }
    await expect(ultimo()).resolves.toBeNull();
  });

  it.each([
    ['condutas_terapeuticas', 'condutas_terapeuticas_versoes', 'conduta_terapeutica_id'],
    ['planos_alimentares', 'plano_alimentar_versoes', 'plano_id']
  ])('%s: rascunho só clonado da versão anterior não reinicia o prazo', async (pai, filha, chave) => {
    const paiId = await inserir(pai, { paciente_id: pacienteId });
    await inserir(filha, { [chave]: paiId, criado_em: RECENTE, atualizado_em: RECENTE });
    await expect(ultimo()).resolves.toEqual(new Date(ANTIGA));
  });

  const profissional = (usuarioId: string) => ({ tenantId, usuarioId, papel: 'Professional', emailHash: 'sintetico',
    permissoes: ['planos_alimentares.gerenciar', 'planos_alimentares.ler'] }) as never;
  async function criarFichaComProfissional() {
    const usuarioId = randomUUID();
    const profissionalId = await inserir('profissionais', { usuario_id: usuarioId });
    await fonte.getRepository(PacienteOrm).save({ id: pacienteId, tenantId, profissionalResponsavelId: profissionalId,
      nomeCriptografado: criptografia.criptografar('Ficha sintética'), statusCicloVida: 'ACTIVE', buscaHashes: [], statusAdesao: 'ativo' } as never);
    return { usuarioId, profissionalId };
  }

  it.each([
    ['editado há pouco tempo conta pela edição', '2020-05-05T10:00:00.000Z'],
    ['clonado e nunca editado não conta', undefined]
  ])('R4-744-04: arquivar plano descarta o rascunho sem virar registro novo: %s', async (_nome, editadoEm) => {
    const { usuarioId } = await criarFichaComProfissional();
    const plano = await inserir('planos_alimentares', { paciente_id: pacienteId });
    const versao = await inserir('plano_alimentar_versoes', { plano_id: plano, ...(editadoEm ? { atualizado_em: editadoEm } : {}) });
    const servico = new ServicoPlanosAlimentares(executor, criptografia);
    await servico.arquivar(tenantId, pacienteId, plano, profissional(usuarioId));
    const [gravada] = await fonte.query('select descartada_em from plano_alimentar_versoes where id = $1', [versao]);
    expect(gravada.descartada_em).toBeInstanceOf(Date);
    await expect(ultimo()).resolves.toEqual(new Date(editadoEm ?? ANTIGA));
  });

  it('R4-744-03: concluir agora uma consulta antiga conta pela data do desfecho', async () => {
    const { usuarioId, profissionalId } = await criarFichaComProfissional();
    const consulta = await inserir('agenda_consultas', { paciente_id: pacienteId, profissional_id: profissionalId, status: 'confirmada', inicio_em: ANTIGA, fim_em: ANTIGA, payload: '{}' });
    const antes = Date.now();
    const agenda = new ServicoAgenda(executor, criptografia, {} as never, {} as never, {} as never, { reconciliarConsultaNaTransacao: async () => undefined } as never);
    await agenda.registrarDesfecho(tenantId, consulta, { status: 'concluida' }, profissional(usuarioId));
    await fonte.query('update agenda_consultas set atualizado_em = $2 where id = $1', [consulta, ANTIGA]);
    expect((await ultimo())?.getTime()).toBeGreaterThanOrEqual(antes);
  });

  it.each([
    ['sem histórico', '{}'],
    ['histórico inválido', '{"historico":"invalido"}'],
    ['data sem formato', comDesfecho('ontem')],
    ['data nula ou de outro tipo', comDesfecho(null, 5, { a: 1 })],
    ['30 de fevereiro', comDesfecho('2026-02-30T10:00:00.000Z')],
    ['29 de fevereiro em ano comum', comDesfecho('2100-02-29T10:00:00.000Z')],
    ['31 de abril', comDesfecho('2026-04-31T10:00:00.000Z')],
    ['mês 13', comDesfecho('2026-13-01T10:00:00.000Z')],
    ['dia zero', comDesfecho('2026-01-00T10:00:00.000Z')],
    ['hora 25', comDesfecho('2026-01-01T25:00:00.000Z')],
    ['minuto 60', comDesfecho('2026-01-01T10:60:00.000Z')],
    ['ano zero', comDesfecho('0000-01-01T10:00:00.000Z')]
  ])('R4-744-04/05: consulta concluída sem desfecho datado válido (%s) usa o limite fixo do legado', async (_nome, payload) => {
    await inserir('agenda_consultas', { paciente_id: pacienteId, status: 'concluida', inicio_em: ANTIGA, payload });
    await expect(ultimo()).resolves.toEqual(LIMITE_CONCLUSAO_SEM_DATA);
  });

  it('R4-744-05: desfecho inválido não esconde o válido, inclusive em 29 de fevereiro de ano bissexto', async () => {
    await inserir('agenda_consultas', { paciente_id: pacienteId, status: 'concluida', inicio_em: ANTIGA,
      payload: comDesfecho('2026-02-30T10:00:00.000Z', '2024-02-29T10:00:00.000Z', ANTIGA) });
    await expect(ultimo()).resolves.toEqual(new Date('2024-02-29T10:00:00.000Z'));
  });

  it('R4-744-04: registrar pagamento em consulta legada não muda o prazo', async () => {
    const { usuarioId, profissionalId } = await criarFichaComProfissional();
    const consulta = await inserir('agenda_consultas', { paciente_id: pacienteId, profissional_id: profissionalId, status: 'concluida',
      titulo: 'Consulta sintética', inicio_em: ANTIGA, fim_em: ANTIGA, payload: '{}' });
    const antes = await ultimo();
    const agenda = new ServicoAgenda(executor, criptografia, {} as never, {} as never, {} as never, {} as never);
    await new ServicoFinanceiroAgenda(executor, criptografia, agenda).registrarPagamento(tenantId, consulta,
      { statusPagamento: 'pago', valorCentavos: 100, formaPagamento: 'pix' } as never, profissional(usuarioId));
    const [gravada] = await fonte.query('select status_pagamento, atualizado_em from agenda_consultas where id = $1', [consulta]);
    expect(gravada.status_pagamento).toBe('pago');
    expect(gravada.atualizado_em.getTime()).toBeGreaterThan(LIMITE_CONCLUSAO_SEM_DATA.getTime());
    await expect(ultimo()).resolves.toEqual(antes);
  });

  it('R4-744-04: revisão humana do rascunho conta pela data em que a nutricionista revisou', async () => {
    const plano = await inserir('planos_alimentares', { paciente_id: pacienteId });
    await inserir('plano_alimentar_versoes', { plano_id: plano, revisada_em: RECENTE });
    await expect(ultimo()).resolves.toEqual(recente());
  });

  it('R4-744-02: a eliminação que chega durante a conclusão do formulário espera e enxerga a resposta', async () => {
    await criarFichaComProfissional();
    const envioId = randomUUID();
    await fonte.getRepository(EnvioQuestionarioOrm).save({ id: envioId, tenantId, questionarioId: randomUUID(), pacienteId, status: 'enviado',
      rascunhoVersao: 0, snapshotEstrutura: { perguntas: [] } } as never);
    let eliminacao: Promise<Date | null> | undefined;
    // A eliminação chega logo antes de a resposta ser gravada: sem a trava da ficha no início, ela não veria a resposta.
    const comEliminacao = { executar: (tenant: string, operacao: (gerenciador: unknown) => Promise<unknown>) => executor.executar(tenant, async (gerenciador) => {
      const [{ pid }] = await gerenciador.query('select pg_backend_pid() as pid');
      const eliminar = async () => {
        let terminou = false;
        // A mesma ordem de `solicitarEliminacaoDadosLgpd`: trava a ficha e só então lê o último registro.
        eliminacao = fonte.transaction(async (outro) => {
          await outro.query('select id from pacientes where id = $1 for update', [pacienteId]);
          return obterDataUltimoRegistroProntuario(outro, tenantId, pacienteId);
        }).finally(() => { terminou = true; });
        for (let tentativa = 0; tentativa < 100 && !terminou; tentativa++) {
          const [{ total }] = await fonte.query('select count(*)::int as total from pg_stat_activity where $1 = any(pg_blocking_pids(pid))', [pid]);
          if (total > 0) return;
          await new Promise((resolver) => setTimeout(resolver, 20));
        }
      };
      return operacao(new Proxy(gerenciador, { get: (alvo, chave) => {
        if (chave !== 'getRepository') return Reflect.get(alvo, chave, alvo);
        return (entidade: never) => {
          const repositorio = alvo.getRepository(entidade);
          if (entidade !== (RespostaCheckinOrm as never)) return repositorio;
          return { create: repositorio.create.bind(repositorio), save: async (linha: never) => { await eliminar(); return repositorio.save(linha); } };
        };
      } }));
    }) };
    const antes = Date.now();
    const questionarios = new ServicoQuestionarios(comEliminacao as never);
    await questionarios.finalizarFormularioPaciente(questionarios.gerarTokenFormularioPaciente(tenantId, envioId), { respostas: [] });
    expect((await eliminacao)?.getTime()).toBeGreaterThanOrEqual(antes);
  }, 15000);
});
