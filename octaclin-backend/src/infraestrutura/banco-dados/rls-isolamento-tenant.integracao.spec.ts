import { ServicoSenhas } from '../seguranca/servico-senhas';
import { AcompanhamentoTarefaOrm } from '../../modulos/pacientes/infraestrutura/acompanhamento-tarefa.orm';
import { CondutaTerapeuticaOrm } from '../../modulos/pacientes/infraestrutura/conduta-terapeutica.orm';
import { CondutaTerapeuticaVersaoOrm } from '../../modulos/pacientes/infraestrutura/conduta-terapeutica-versao.orm';
import { EvolucaoClinicaOrm } from '../../modulos/pacientes/infraestrutura/evolucao-clinica.orm';
import { PrioridadeAcompanhamentoHistoricoOrm } from '../../modulos/pacientes/infraestrutura/prioridade-acompanhamento-historico.orm';
import { PrioridadeAcompanhamentoPacienteOrm } from '../../modulos/pacientes/infraestrutura/prioridade-acompanhamento-paciente.orm';
import { EnvioQuestionarioOrm } from '../../modulos/questionarios/infraestrutura/envio-questionario.orm';
import { QuestionarioOrm } from '../../modulos/questionarios/infraestrutura/questionario.orm';
import { RespostaCheckinOrm } from '../../modulos/questionarios/infraestrutura/resposta-checkin.orm';
import { RespostaValorOrm } from '../../modulos/questionarios/infraestrutura/resposta-valor.orm';
import { LogDiarioRapidoOrm } from '../../modulos/mobile/infraestrutura/log-diario-rapido.orm';
import { ReceitaNutricionalOrm } from '../../modulos/planos-alimentares/infraestrutura/receita-nutricional.orm';
import { ServicoReceitasNutricionais } from '../../modulos/planos-alimentares/aplicacao/servico-receitas-nutricionais';
import { conferenciaPortalDisponivel } from '../../modulos/planos-alimentares/aplicacao/conferencia-portal-disponivel';
import { porcionarReceita } from '../../modulos/planos-alimentares/dominio/porcionamento-receita';
import { ServicoEquivalenciasPlano } from '../../modulos/planos-alimentares/aplicacao/servico-equivalencias-plano';
import { ServicoRegistrosAnaliseFactual } from '../../modulos/planos-alimentares/aplicacao/servico-registros-analise-factual';
import { RegistroAnaliseFactualOrm } from '../../modulos/planos-alimentares/infraestrutura/registro-analise-factual.orm';
import { ServicoPreferenciasEquivalencia } from '../../modulos/planos-alimentares/aplicacao/servico-preferencias-equivalencia';
import { PREFERENCIAS_EQUIVALENCIA_PADRAO } from '../../modulos/planos-alimentares/dominio/preferencias-equivalencia';
import { ServicoGruposSubstituicoes } from '../../modulos/planos-alimentares/aplicacao/servico-grupos-substituicoes';
import { FontesGruposSubstituicoes } from '../../modulos/planos-alimentares/aplicacao/fontes-grupos-substituicoes';
import { GrupoSubstituicoesOrm, FavoritoGrupoSubstituicoesOrm } from '../../modulos/planos-alimentares/infraestrutura/grupo-substituicoes.orm';
import { ServicoAlimentosPersonalizados } from '../../modulos/planos-alimentares/aplicacao/servico-alimentos-personalizados';
import { AlimentoPersonalizadoOrm } from '../../modulos/planos-alimentares/infraestrutura/alimento-personalizado.orm';
import { FavoritoAlimentoOrm } from '../../modulos/planos-alimentares/infraestrutura/favorito-alimento.orm';
import { AlimentoComposicaoOrm } from '../../modulos/planos-alimentares/infraestrutura/alimento-composicao.orm';
import { FonteComposicaoAlimentoOrm } from '../../modulos/planos-alimentares/infraestrutura/fonte-composicao-alimento.orm';
import { ServicoMedidasCaseiras } from '../../modulos/planos-alimentares/aplicacao/servico-medidas-caseiras';
import { MedidaCaseiraOrm } from '../../modulos/planos-alimentares/infraestrutura/medida-caseira.orm';
import { ServicoPortalPaciente } from '../../modulos/pacientes/aplicacao/servico-portal-paciente';
import { PlanoAlimentarEscolhaPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar-escolha-paciente.orm';
import 'reflect-metadata';
import { converterEdicaoParaRascunho } from '../../modulos/planos-alimentares/aplicacao/dtos-edicao-plano';
import { MensagemNotificacaoOrm } from '../../modulos/comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { PlanoAlimentarItemOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar-item.orm';
import { PlanoAlimentarRefeicaoOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar-refeicao.orm';
import { PlanoAlimentarSubstituicaoOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar-substituicao.orm';
import { OutboxEventoOrm } from '../outbox/outbox-evento.orm';
import { ProtegerRetencaoAvaliacoes1720000001069 } from './migracoes/1720000001069-ProtegerRetencaoAvaliacoes';
import { PerfilCadastroPacienteOrm } from '../../modulos/pacientes/infraestrutura/perfil-cadastro-paciente.orm';
import { PacienteOrm } from '../../modulos/pacientes/infraestrutura/paciente.orm';
import { AgendaConsultaOrm } from '../../modulos/agenda/infraestrutura/agenda-consulta.orm';
import { PacoteSessaoOrm } from '../../modulos/agenda/infraestrutura/pacote-sessao.orm';
import { RegistroFinanceiroOrm } from '../../modulos/agenda/infraestrutura/registro-financeiro.orm';
import { AvaliacaoAntropometricaOrm } from '../../modulos/pacientes/infraestrutura/avaliacao-antropometrica.orm';
import { ConsentimentoGestacaoOrm } from '../../modulos/pacientes/infraestrutura/consentimento-gestacao.orm';
import { ReferenciaGestacaoOrm } from '../../modulos/pacientes/infraestrutura/referencia-gestacao.orm';
import { GestacaoPacienteOrm } from '../../modulos/pacientes/infraestrutura/gestacao-paciente.orm';
import { AcompanhamentoGestacional1720000001068 } from './migracoes/1720000001068-AcompanhamentoGestacional';
import { ServicoGestacoesPaciente } from '../../modulos/pacientes/aplicacao/servico-gestacoes-paciente';
import { ServicoPacientes } from '../../modulos/pacientes/aplicacao/servico-pacientes';
import { ServicoCondutasTerapeuticas } from '../../modulos/pacientes/aplicacao/servico-condutas-terapeuticas';
import { ServicoConsentimentosEvolucaoFotografica } from '../../modulos/pacientes/aplicacao/servico-consentimentos-evolucao-fotografica';
import { ServicoDocumentosClinicos } from '../../modulos/pacientes/aplicacao/servico-documentos-clinicos';
import { ServicoEvolucoesFotograficas } from '../../modulos/pacientes/aplicacao/servico-evolucoes-fotograficas';
import { ServicoExamesLaboratoriais } from '../../modulos/pacientes/aplicacao/servico-exames-laboratoriais';
import { ColetaExameLaboratorialOrm } from '../../modulos/pacientes/infraestrutura/coleta-exame-laboratorial.orm';
import { MarcadorExameLaboratorialOrm } from '../../modulos/pacientes/infraestrutura/marcador-exame-laboratorial.orm';
import { ConsentimentoEvolucaoFotograficaOrm } from '../../modulos/pacientes/infraestrutura/consentimento-evolucao-fotografica.orm';
import { EvolucaoFotograficaOrm } from '../../modulos/pacientes/infraestrutura/evolucao-fotografica.orm';
import { DocumentoEmitidoOrm } from '../../modulos/pacientes/infraestrutura/documento-emitido.orm';
import { ServicoPortalCliente } from '../../modulos/clientes/aplicacao/servico-portal-cliente';
import { UsuarioAutenticado } from '../../modulos/auth/dominio/usuario-autenticado';
import { TERMO_GESTACAO } from '../../modulos/pacientes/dominio/contexto-gestacional';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource, DataSourceOptions, EntityManager, QueryRunner } from 'typeorm';
import { UserActionLogOrm } from '../auditoria/user-action-log.orm';
import { ExecutorTenant } from './executor-tenant';
import { ServicoPainelOperacao } from '../../modulos/clientes/aplicacao/servico-painel-operacao';
import { ServicoAuditoriaCliente } from '../../modulos/clientes/aplicacao/servico-auditoria-cliente';
import { ServicoLgpdCliente } from '../../modulos/clientes/aplicacao/servico-lgpd-cliente';
import { ServicoPermissoesIntegracao } from '../../modulos/integracoes/aplicacao/servico-permissoes-integracao';
import { PermissaoIntegracaoProfissionalOrm } from '../../modulos/integracoes/infraestrutura/permissao-integracao-profissional.orm';
import { ServicoOperacoes } from '../../modulos/operacoes/aplicacao/servico-operacoes';
import { ConsentimentoLgpdOrm } from '../lgpd/consentimento-lgpd.orm';
import { CriptografiaDadosSensiveis } from '../seguranca/criptografia-dados-sensiveis';
import type { ServicoProtecaoAbuso } from '../../modulos/auth/aplicacao/servico-protecao-abuso';
/** P3-0b: a cota da busca de representante é provada nos testes unitários e HTTP; aqui ela nunca bloqueia. */
const protecaoSemCota = { consumirTentativa: async () => undefined } as unknown as ServicoProtecaoAbuso;
import { ProfissionalOrm } from '../../modulos/profissionais/infraestrutura/profissional.orm';
import { TenantConfiguracaoOrm } from '../../modulos/tenancy/infraestrutura/tenant-configuracao.orm';
import { TenantOrm } from '../../modulos/tenancy/infraestrutura/tenant.orm';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { UsuarioOrm } from '../../modulos/usuarios/infraestrutura/usuario.orm';
import { TombstoneExclusaoLgpdOrm } from '../lgpd/tombstone-exclusao-lgpd.orm';
import { NotificacaoOrm } from '../../modulos/notificacoes/infraestrutura/notificacao.orm';
import { PreferenciaNotificacaoUsuarioOrm } from '../../modulos/notificacoes/infraestrutura/preferencia-notificacao-usuario.orm';
import { ResumoNotificacaoUsuarioOrm } from '../../modulos/notificacoes/infraestrutura/resumo-notificacao-usuario.orm';
import { ServicoNotificacoes } from '../../modulos/notificacoes/aplicacao/servico-notificacoes';
import { MaterialEducativoOrm } from '../../modulos/materiais/infraestrutura/material-educativo.orm';
import { CHAVE_KIT_INICIAL_CLINICA } from '../../modulos/tenancy/kit-inicial-clinica';
import { instalarKitInicialClinica } from '../../modulos/tenancy/aplicacao/kit-inicial-clinica';
import { ServicoKitInicialClinica } from '../../modulos/tenancy/aplicacao/servico-kit-inicial-clinica';
import { CONSULTA_DISPONIBILIDADE_CATALOGOS, ServicoDisponibilidadeCatalogos } from '../../modulos/operacoes/aplicacao/servico-disponibilidade-catalogos';
import { criarOpcoesTypeOrm } from './opcoes-typeorm';
import { AdicionarEncaminhamentoDocumento1720000001067 } from './migracoes/1720000001067-AdicionarEncaminhamentoDocumento';
import { PlanoAlimentarOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar.orm';
import { PlanoAlimentarVersaoOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar-versao.orm';
import { ServicoPlanosAlimentares } from '../../modulos/planos-alimentares/aplicacao/servico-planos-alimentares';
import { autorizarRestricaoClinica } from '../../modulos/planos-alimentares/aplicacao/autorizacao-restricao-clinica';
import { autorizarPendenciaRestricao } from '../../modulos/planos-alimentares/aplicacao/autorizacao-pendencia-restricao';
import { ServicoConcessoesPermissao } from '../../modulos/auth/aplicacao/servico-concessoes-permissao';
import { ConcessaoPermissaoUsuarioOrm } from '../../modulos/auth/infraestrutura/concessao-permissao-usuario.orm';
import { ServicoConfirmacaoRestricao } from '../../modulos/planos-alimentares/aplicacao/servico-confirmacao-restricao';
import { ServicoRegistroPendenciaRestricao } from '../../modulos/planos-alimentares/aplicacao/servico-registro-pendencia-restricao';
import { ServicoReconfirmacaoRestricao } from '../../modulos/planos-alimentares/aplicacao/servico-reconfirmacao-restricao';
import { ServicoLeituraRestricao } from '../../modulos/planos-alimentares/aplicacao/servico-leitura-restricao';
import { RestricaoPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/restricao-paciente.orm';
import { RevisaoRestricaoPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/revisao-restricao-paciente.orm';
import { AvaliacaoRestricoesPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/avaliacao-restricoes-paciente.orm';
import { RevisaoAvaliacaoRestricoesOrm } from '../../modulos/planos-alimentares/infraestrutura/revisao-avaliacao-restricoes.orm';
import { ReconfirmacaoRestricoesOrm } from '../../modulos/planos-alimentares/infraestrutura/reconfirmacao-restricoes.orm';
import { SolicitacaoRestricaoPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/solicitacao-restricao-paciente.orm';
import { ServicoProfissionais } from '../../modulos/profissionais/aplicacao/servico-profissionais';
import { RefreshTokenOrm } from '../../modulos/auth/infraestrutura/refresh-token.orm';
import { SessaoUsuarioOrm } from '../../modulos/auth/infraestrutura/sessao-usuario.orm';
import { DelegacaoCarteiraProfissionalOrm } from '../../modulos/profissionais/infraestrutura/delegacao-carteira-profissional.orm';
import { VinculoRepresentacaoPacienteOrm } from '../../modulos/pacientes/infraestrutura/vinculo-representacao-paciente.orm';
import { revogarVinculosPorAlteracaoAcesso, ServicoVinculosRepresentacao } from '../../modulos/pacientes/aplicacao/servico-vinculos-representacao';
import { autorizarPacientePortal } from '../../modulos/planos-alimentares/aplicacao/autorizacao-paciente-portal';
import { ServicoPortalRestricoes } from '../../modulos/planos-alimentares/aplicacao/servico-portal-restricoes';
import { ServicoPendenciasCarteiraRestricoes } from '../../modulos/planos-alimentares/aplicacao/servico-pendencias-carteira-restricoes';
import { revogarDelegacoesPorAlteracaoAcesso, ServicoDelegacoesCarteira } from '../../modulos/profissionais/aplicacao/servico-delegacoes-carteira';
import { cifrarConteudoRestricao, decifrarConteudoRestricao, cifrarCampo, decifrarCampo } from '../../modulos/planos-alimentares/infraestrutura/codec-conteudo-restricao';
import { ConflictException, ExecutionContext, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AddressInfo } from 'node:net';
import { GuardaJwt } from '../../modulos/auth/apresentacao/guarda-jwt';
import { ServicoAuditoria } from '../auditoria/servico-auditoria';
import { criarPipeValidacaoHttp } from '../http/pipe-validacao-http';
import { middlewareErroRestricoesClinicas, middlewareRestricoesClinicas } from '../http/middleware-restricoes-clinicas';
import { ControladorRestricoesClinicas } from '../../modulos/planos-alimentares/apresentacao/controlador-restricoes-clinicas';
import { ServicoFeatureFlags } from '../feature-flags/servico-feature-flags';
import { ConferenciaRestricoesPublicacao } from '../../modulos/planos-alimentares/aplicacao/conferencia-restricoes-publicacao';
import { ServicoSolicitacoesRestricao } from '../../modulos/planos-alimentares/aplicacao/servico-solicitacoes-restricao';
import { projetarSolicitacaoPortal } from '../../modulos/planos-alimentares/dominio/projecao-portal-solicitacao';
import { GuardaFeatureFlag } from '../feature-flags/guarda-feature-flag';

/**
 * Prova integral de isolamento por tenant em Postgres real (PR 43).
 *
 * O inventario nasce do catalogo do banco: toda tabela publica que possui
 * `tenant_id` entra automaticamente no gate. A conexao de prova usa o mesmo
 * perfil da role runtime (DML, sem ownership e sem BYPASSRLS); a role owner e
 * usada somente para migrations no banco descartavel.
 *
 * No CI comum, usa as envs RLS_PROVA_BANCO_* e o service container ja migrado.
 * Com RLS_TESTCONTAINERS=true, sobe Timescale/Postgres descartavel, aplica as
 * migrations reais e provisiona a role de prova. Sem nenhum dos dois modos,
 * o describe e pulado para nao tornar a suite local dependente de Docker.
 */
const usarTestcontainers = process.env.RLS_TESTCONTAINERS === 'true';
const configuracaoExterna = {
  host: process.env.RLS_PROVA_BANCO_HOST,
  porta: process.env.RLS_PROVA_BANCO_PORTA,
  usuario: process.env.RLS_PROVA_BANCO_USUARIO,
  senha: process.env.RLS_PROVA_BANCO_SENHA,
  banco: process.env.RLS_PROVA_BANCO_NOME
};

const podeRodarExterno = Boolean(
  configuracaoExterna.host &&
    configuracaoExterna.porta &&
    configuracaoExterna.usuario &&
    configuracaoExterna.senha &&
    configuracaoExterna.banco
);
const podeRodar = usarTestcontainers || podeRodarExterno;
const descrever = podeRodar ? describe : describe.skip;
// DDL rollback is proved only in the disposable container; runtime stays DML-only.
const testarComOwnerDescartavel = usarTestcontainers ? it : it.skip;

type ConfiguracaoConexao = {
  host: string;
  porta: number;
  usuario: string;
  senha: string;
  banco: string;
};

type TabelaTenant = {
  tabela: string;
  relrowsecurity: boolean;
  relforcerowsecurity: boolean;
  dono: string;
};

type PoliticaRls = {
  tabela: string;
  nome: string;
  roles: string[];
  comando: string;
  usando: string | null;
  comVerificacao: string | null;
};

const CHAVES_AMBIENTE_BANCO = [
  'DATABASE_URL',
  'BANCO_HOST',
  'BANCO_PORTA',
  'BANCO_USUARIO',
  'BANCO_SENHA',
  'BANCO_NOME',
  'BANCO_SSL',
  'BANCO_EXECUTAR_MIGRACOES'
] as const;

const TABELAS_REPRESENTATIVAS = [
  { tabela: 'user_action_logs', colunaId: 'id', fronteira: 'auditoria' },
  { tabela: 'outbox_eventos', colunaId: 'id', fronteira: 'job assincrono' },
  { tabela: 'arquivos_midia', colunaId: 'id', fronteira: 'storage metadata' },
  { tabela: 'google_canais_watch', colunaId: 'canal_watch_id', fronteira: 'integracao' },
  { tabela: 'permissoes_integracao_profissional', colunaId: 'id', fronteira: 'autorizacao de integracao' }
] as const;

type TabelaRepresentativa = (typeof TABELAS_REPRESENTATIVAS)[number]['tabela'];
type IdentificadoresRepresentativos = Record<TabelaRepresentativa, string>;

function exigirConfiguracaoExterna(): ConfiguracaoConexao {
  if (!podeRodarExterno) {
    throw new Error('Configuracao externa da prova RLS esta incompleta.');
  }

  return {
    host: configuracaoExterna.host!,
    porta: Number(configuracaoExterna.porta),
    usuario: configuracaoExterna.usuario!,
    senha: configuracaoExterna.senha!,
    banco: configuracaoExterna.banco!
  };
}

function restaurarAmbiente(snapshot: Map<string, string | undefined>) {
  for (const [nome, valor] of snapshot) {
    if (valor === undefined) delete process.env[nome];
    else process.env[nome] = valor;
  }
}

function identificadorSql(valor: string): string {
  return `"${valor.replace(/"/g, '""')}"`;
}

function expressaoIsolaTenant(expressao: string | null): boolean {
  if (!expressao) return false;
  const normalizada = expressao.toLowerCase().replace(/\s+/g, ' ');
  return (
    normalizada.includes('tenant_id') &&
    normalizada.includes("current_setting('app.tenant_id") &&
    normalizada.includes('nullif') &&
    normalizada.includes('uuid')
  );
}

descrever('RLS e isolamento multi-tenant integral em Postgres real', () => {
  let cliente: Client | undefined;
  let container: StartedTestContainer | undefined;
  let fonteDadosAdministrativa: DataSource | undefined;
  // R4-681-04: marca do banco descartavel criada pelo proprio harness (Testcontainers) ou pelo workflow (CI).
  let marcadorBancoDescartavel: string | undefined;
  let fonteDadosRuntime: DataSource | undefined;
  let fonteDadosCatalogos: DataSource | undefined;
  let executorTenant: ExecutorTenant | undefined;
  let snapshotAmbiente: Map<string, string | undefined> | undefined;
  let configuracaoRuntime: ConfiguracaoConexao | undefined;
  let tabelasTenant: TabelaTenant[] = [];
  let tenantA: string;
  let tenantB: string;
  let usuarioIdTenantA: string;
  let superAdminIdTenantA: string;
  let clientIdTenantA: string;
  let usuarioIdTenantB: string;
  let pacienteIdTenantA: string;
  let pacienteIdTenantB: string;
  let profissionalIdTenantA: string;
  let profissionalIdTenantB: string;
  let idsTenantA: IdentificadoresRepresentativos;
  let idsTenantB: IdentificadoresRepresentativos;

  async function comoTenant(tenantId: string | undefined) {
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');
    await cliente.query("select set_config('app.tenant_id', $1, false)", [tenantId ?? '']);
  }

  async function inventariarTabelasTenant(): Promise<TabelaTenant[]> {
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');
    const resultado = await cliente.query<TabelaTenant>(`
      select c.relname as tabela,
             c.relrowsecurity,
             c.relforcerowsecurity,
             pg_get_userbyid(c.relowner) as dono
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        join pg_attribute a on a.attrelid = c.oid
       where n.nspname = 'public'
         and c.relkind in ('r', 'p')
         and a.attname = 'tenant_id'
         and not a.attisdropped
       order by c.relname
    `);
    return resultado.rows;
  }

  async function criarFonteDadosRuntime(configuracao: ConfiguracaoConexao): Promise<DataSource> {
    const fonteDados = new DataSource({
      type: 'postgres',
      host: configuracao.host,
      port: configuracao.porta,
      username: configuracao.usuario,
      password: configuracao.senha,
      database: configuracao.banco,
      ssl: false,
      synchronize: false,
      logging: false,
      entities: [
        // Ciclo de vida A (revisão Codex R4-679-01): o cenário lê registros factuais pela fonte runtime.
        RegistroAnaliseFactualOrm,
        ReceitaNutricionalOrm,
        PerfilCadastroPacienteOrm,
        PacienteOrm,
        // CV-02a: listar pacientes projeta a proxima consulta (agenda_consultas).
        AgendaConsultaOrm, PacoteSessaoOrm, RegistroFinanceiroOrm,
        // CV-02b (lote 1): prontuário clínico (exames, fotos e consentimento, documentos).
        ColetaExameLaboratorialOrm,
        MarcadorExameLaboratorialOrm,
        ConsentimentoEvolucaoFotograficaOrm,
        EvolucaoFotograficaOrm,
        DocumentoEmitidoOrm,
        // CV-02a (R4-684-11): leituras e escritas da ficha usadas pelo caso de escopo comum.
        EvolucaoClinicaOrm,
        AcompanhamentoTarefaOrm,
        CondutaTerapeuticaOrm,
        CondutaTerapeuticaVersaoOrm,
        PrioridadeAcompanhamentoPacienteOrm,
        PrioridadeAcompanhamentoHistoricoOrm,
        QuestionarioOrm,
        EnvioQuestionarioOrm,
        RespostaCheckinOrm,
        RespostaValorOrm,
        LogDiarioRapidoOrm,
        AvaliacaoAntropometricaOrm,
        ConsentimentoGestacaoOrm,
        ReferenciaGestacaoOrm,
        GestacaoPacienteOrm,
        ProfissionalOrm,
        TenantOrm,
        TenantConfiguracaoOrm,
        ConsentimentoLgpdOrm,
        TombstoneExclusaoLgpdOrm,
        UsuarioOrm,
        ConcessaoPermissaoUsuarioOrm,
        RestricaoPacienteOrm,
        RevisaoRestricaoPacienteOrm,
        AvaliacaoRestricoesPacienteOrm,
        RevisaoAvaliacaoRestricoesOrm,
        ReconfirmacaoRestricoesOrm,
        SolicitacaoRestricaoPacienteOrm,
        DelegacaoCarteiraProfissionalOrm,
        VinculoRepresentacaoPacienteOrm,
        RefreshTokenOrm,
        SessaoUsuarioOrm,
        PermissaoIntegracaoProfissionalOrm,
        UserActionLogOrm,
        NotificacaoOrm,
        PreferenciaNotificacaoUsuarioOrm,
        ResumoNotificacaoUsuarioOrm,
        MaterialEducativoOrm,
        MedidaCaseiraOrm,
        AlimentoPersonalizadoOrm,
        GrupoSubstituicoesOrm,
        FavoritoGrupoSubstituicoesOrm,
        FavoritoAlimentoOrm,
        AlimentoComposicaoOrm,
        FonteComposicaoAlimentoOrm,
        PlanoAlimentarOrm,
        PlanoAlimentarVersaoOrm,
        PlanoAlimentarItemOrm,
        PlanoAlimentarEscolhaPacienteOrm,
        PlanoAlimentarRefeicaoOrm,
        PlanoAlimentarSubstituicaoOrm,
        OutboxEventoOrm,
        MensagemNotificacaoOrm
      ],
      extra: { max: 2, connectionTimeoutMillis: 10_000 }
    });
    await fonteDados.initialize();
    return fonteDados;
  }

  async function encerrarRecursos(suprimirErros = false) {
    const erros: unknown[] = [];

    if (fonteDadosCatalogos?.isInitialized) {
      try {
        await fonteDadosCatalogos.destroy();
      } catch (erro) {
        erros.push(erro);
      } finally {
        fonteDadosCatalogos = undefined;
      }
    }

    if (fonteDadosRuntime?.isInitialized) {
      try {
        await fonteDadosRuntime.destroy();
      } catch (erro) {
        erros.push(erro);
      } finally {
        fonteDadosRuntime = undefined;
        executorTenant = undefined;
      }
    }

    if (cliente) {
      try {
        await cliente.end();
      } catch (erro) {
        erros.push(erro);
      } finally {
        cliente = undefined;
      }
    }

    if (fonteDadosAdministrativa?.isInitialized) {
      try {
        await fonteDadosAdministrativa.destroy();
      } catch (erro) {
        erros.push(erro);
      } finally {
        fonteDadosAdministrativa = undefined;
      }
    }

    if (container) {
      try {
        await container.stop();
      } catch (erro) {
        erros.push(erro);
      } finally {
        container = undefined;
      }
    }

    if (snapshotAmbiente) {
      restaurarAmbiente(snapshotAmbiente);
      snapshotAmbiente = undefined;
    }

    if (!suprimirErros && erros.length > 0) throw erros[0];
  }

  async function prepararTestcontainer(): Promise<ConfiguracaoConexao> {
    snapshotAmbiente = new Map(CHAVES_AMBIENTE_BANCO.map((nome) => [nome, process.env[nome]]));

    // A imagem HA registra readiness no initdb e novamente apos o reinicio definitivo.
    // Permite fixar uma tag equivalente em ambientes locais sem alterar o padrão do CI.
    const imagemPostgresTeste = process.env.RLS_TESTCONTAINERS_IMAGE ?? 'timescale/timescaledb-ha:pg15';
    container = await new GenericContainer(imagemPostgresTeste)
      .withEnvironment({
        POSTGRES_USER: 'octaclin',
        POSTGRES_PASSWORD: 'octaclin_testcontainers',
        POSTGRES_DB: 'octaclin'
      })
      .withExposedPorts(5432)
      .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/i, 2))
      .withStartupTimeout(120_000)
      .start();

    const configuracaoAdministrativa: ConfiguracaoConexao = {
      host: container.getHost(),
      porta: container.getMappedPort(5432),
      usuario: 'octaclin',
      senha: 'octaclin_testcontainers',
      banco: 'octaclin'
    };

    delete process.env.DATABASE_URL;
    process.env.BANCO_HOST = configuracaoAdministrativa.host;
    process.env.BANCO_PORTA = String(configuracaoAdministrativa.porta);
    process.env.BANCO_USUARIO = configuracaoAdministrativa.usuario;
    process.env.BANCO_SENHA = configuracaoAdministrativa.senha;
    process.env.BANCO_NOME = configuracaoAdministrativa.banco;
    process.env.BANCO_SSL = 'false';
    process.env.BANCO_EXECUTAR_MIGRACOES = 'false';

    const opcoes = criarOpcoesTypeOrm();
    fonteDadosAdministrativa = new DataSource({
      ...opcoes,
      logging: false,
      migrationsRun: false
    } as DataSourceOptions);
    await fonteDadosAdministrativa.initialize();
    await fonteDadosAdministrativa.runMigrations({ transaction: 'all' });
    marcadorBancoDescartavel = `descartavel-testcontainers-${randomUUID()}`;
    await fonteDadosAdministrativa.query(`comment on database octaclin is '${marcadorBancoDescartavel}'`);
    await fonteDadosAdministrativa.query(`
      create role octaclin_rls_prova
        with login password 'octaclin_rls_prova_testcontainers'
        nosuperuser nocreatedb nocreaterole nobypassrls;
      grant connect on database octaclin to octaclin_rls_prova;
      grant usage on schema public to octaclin_rls_prova;
      grant select, insert, update, delete on all tables in schema public to octaclin_rls_prova;
      grant usage, select on all sequences in schema public to octaclin_rls_prova;
      create role octaclin_catalogos_leitura
        with login password 'octaclin_catalogos_leitura_testcontainers'
        nosuperuser nocreatedb nocreaterole nobypassrls;
      grant connect on database octaclin to octaclin_catalogos_leitura;
      grant usage on schema public to octaclin_catalogos_leitura;
      grant select on catalogos_composicao_alimentos, fontes_composicao_alimentos,
        alimentos_composicao, importacoes_catalogo_composicao,
        eventos_governanca_fontes, tentativas_importacao_catalogo
        to octaclin_catalogos_leitura;
    `);

    return {
      ...configuracaoAdministrativa,
      usuario: 'octaclin_rls_prova',
      senha: 'octaclin_rls_prova_testcontainers'
    };
  }

  async function criarFonteDadosCatalogos(configuracao: ConfiguracaoConexao): Promise<DataSource> {
    const fonteDados = new DataSource({
      type: 'postgres',
      host: configuracao.host,
      port: configuracao.porta,
      username: 'octaclin_catalogos_leitura',
      password: 'octaclin_catalogos_leitura_testcontainers',
      database: configuracao.banco,
      ssl: false,
      synchronize: false,
      logging: false,
      entities: [],
      extra: { max: 1 }
    });
    await fonteDados.initialize();
    return fonteDados;
  }

  async function prepararDadosRepresentativos(
    tenantId: string,
    rotulo: string
  ): Promise<{ usuarioId: string; pacienteId: string; profissionalId: string; ids: IdentificadoresRepresentativos }> {
    await comoTenant(tenantId);
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');

    const usuario = await cliente.query<{ id: string }>(
      `insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
       values ($1, $2, $3, 'prova-rls-senha', 'Professional') returning id`,
      [tenantId, `prova-rls-hash-${rotulo}-${randomUUID()}`, Buffer.from(`usuario-${rotulo}`)]
    );
    const usuarioId = usuario.rows[0].id;

    const profissional = await cliente.query<{ id: string }>(
      `insert into profissionais (tenant_id, usuario_id, nome_criptografado)
       values ($1, $2, $3) returning id`,
      [tenantId, usuarioId, Buffer.from(`profissional-${rotulo}`)]
    );
    const profissionalId = profissional.rows[0].id;

    const paciente = await cliente.query<{ id: string }>(
      `insert into pacientes (tenant_id, profissional_responsavel_id, nome_criptografado)
       values ($1, $2, $3) returning id`,
      [tenantId, profissionalId, Buffer.from(`paciente-${rotulo}`)]
    );
    const pacienteId = paciente.rows[0].id;

    const auditoria = await cliente.query<{ id: string }>(
      `insert into user_action_logs (tenant_id, usuario_id, acao, metadados)
       values ($1, $2, 'prova.rls', '{"origem":"sintetica"}'::jsonb) returning id`,
      [tenantId, usuarioId]
    );
    const outbox = await cliente.query<{ id: string }>(
      `insert into outbox_eventos (tenant_id, tipo, payload)
       values ($1, 'prova.rls', '{"conteudo":"sintetico"}'::jsonb) returning id`,
      [tenantId]
    );
    const arquivo = await cliente.query<{ id: string }>(
      `insert into arquivos_midia
         (tenant_id, paciente_id, tipo, bucket, chave_objeto, mime_type, tamanho_bytes, metadados)
       values ($1, $2, 'imagem', 'bucket-sintetico', $3, 'image/png', 1, '{}'::jsonb)
       returning id`,
      [tenantId, pacienteId, `tenant/${tenantId}/prova-${rotulo}.png`]
    );
    const canalWatchId = `prova-rls-${rotulo}-${randomUUID()}`;
    await cliente.query(
      `insert into google_canais_watch (canal_watch_id, tenant_id, profissional_id, expira_em, token)
       values ($1, $2, $3, now() + interval '1 hour', $4)`,
      [canalWatchId, tenantId, profissionalId, `token-sintetico-${rotulo}`]
    );
    const permissao = await cliente.query<{ id: string }>(
      `insert into permissoes_integracao_profissional
         (tenant_id, usuario_id, tipo, escopos_api, eventos_webhook, concedida_por_usuario_id)
       values ($1, $2, 'api', array['pacientes:ler']::text[], array[]::text[], $2) returning id`,
      [tenantId, usuarioId]
    );

    return {
      usuarioId,
      pacienteId,
      profissionalId,
      ids: {
        user_action_logs: auditoria.rows[0].id,
        outbox_eventos: outbox.rows[0].id,
        arquivos_midia: arquivo.rows[0].id,
        google_canais_watch: canalWatchId,
        permissoes_integracao_profissional: permissao.rows[0].id
      }
    };
  }

  beforeAll(async () => {
    try {
      configuracaoRuntime = usarTestcontainers ? await prepararTestcontainer() : exigirConfiguracaoExterna();
      cliente = new Client({
        host: configuracaoRuntime.host,
        port: configuracaoRuntime.porta,
        user: configuracaoRuntime.usuario,
        password: configuracaoRuntime.senha,
        database: configuracaoRuntime.banco
      });
      await cliente.connect();

      fonteDadosRuntime = await criarFonteDadosRuntime(configuracaoRuntime);
      executorTenant = new ExecutorTenant(fonteDadosRuntime);
      if (usarTestcontainers) fonteDadosCatalogos = await criarFonteDadosCatalogos(configuracaoRuntime);

      tabelasTenant = await inventariarTabelasTenant();
      tenantA = randomUUID();
      tenantB = randomUUID();
      await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3), ($4, $5, $6)', [
        tenantA,
        'Prova RLS Tenant A',
        `prova-rls-a-${tenantA}`,
        tenantB,
        'Prova RLS Tenant B',
        `prova-rls-b-${tenantB}`
      ]);

      const dadosA = await prepararDadosRepresentativos(tenantA, 'a');
      const dadosB = await prepararDadosRepresentativos(tenantB, 'b');
      idsTenantA = dadosA.ids;
      usuarioIdTenantA = dadosA.usuarioId;
      pacienteIdTenantA = dadosA.pacienteId;
      profissionalIdTenantA = dadosA.profissionalId;
      idsTenantB = dadosB.ids;
      usuarioIdTenantB = dadosB.usuarioId;
      pacienteIdTenantB = dadosB.pacienteId;
      profissionalIdTenantB = dadosB.profissionalId;
      await comoTenant(tenantA);
      const superAdmin = await cliente.query<{ id: string }>(
        `insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
         values ($1, $2, $3, 'prova-rls-senha-superadmin', 'SuperAdmin') returning id`,
        [tenantA, `prova-rls-superadmin-${randomUUID()}`, Buffer.from('superadmin-sintetico')]
      );
      superAdminIdTenantA = superAdmin.rows[0].id;
      const client = await cliente.query<{ id: string }>(
        `insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
         values ($1, $2, $3, 'prova-rls-senha-client', 'Client') returning id`,
        [tenantA, `prova-rls-client-${randomUUID()}`, Buffer.from('client-sintetico')]
      );
      clientIdTenantA = client.rows[0].id;
    } catch (erro) {
      await encerrarRecursos(true);
      throw erro;
    }
  }, 180_000);

  afterAll(async () => {
    await encerrarRecursos();
  }, 30_000);

  it('não registra parâmetros sintéticos em consulta PostgreSQL ou erro', async () => {
    if (!configuracaoRuntime) throw new Error('Conexao da prova RLS nao foi inicializada.');
    const saida = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const erros = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const avisos = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fonte = new DataSource({
      ...criarOpcoesTypeOrm(),
      type: 'postgres', host: configuracaoRuntime.host, port: configuracaoRuntime.porta,
      username: configuracaoRuntime.usuario, password: configuracaoRuntime.senha,
      database: configuracaoRuntime.banco, ssl: false, entities: [], migrations: [],
      migrationsRun: false, synchronize: false
    } as DataSourceOptions);
    try {
      await fonte.initialize();
      await fonte.query('SELECT $1::text', ['CANARIO_SINTETICO_SQL']);
      await expect(fonte.query('SELECT $1::integer', ['CANARIO_SINTETICO_SQL'])).rejects.toThrow();
      expect(JSON.stringify([saida.mock.calls, erros.mock.calls, avisos.mock.calls])).not.toContain('CANARIO_SINTETICO_SQL');
    } finally {
      if (fonte.isInitialized) await fonte.destroy();
      saida.mockRestore();
      erros.mockRestore();
      avisos.mockRestore();
    }
  });

  it('usa role runtime restrita, sem ownership, SUPERUSER ou BYPASSRLS', async () => {
    if (!cliente || !configuracaoRuntime) throw new Error('Cliente da prova RLS nao foi inicializado.');
    const papel = await cliente.query<{
      usuario: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
    }>(`
      select current_user as usuario, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole
        from pg_roles
       where rolname = current_user
    `);

    expect(papel.rows).toEqual([
      {
        usuario: configuracaoRuntime.usuario,
        rolsuper: false,
        rolbypassrls: false,
        rolcreatedb: false,
        rolcreaterole: false
      }
    ]);
    expect(tabelasTenant).not.toHaveLength(0);
    expect(tabelasTenant.filter((tabela) => tabela.dono === configuracaoRuntime!.usuario)).toEqual([]);
  });

  it('Fase 312 isola encaminhamentos, deduplica chave e protege o snapshot no Postgres', async () => {
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');
    const id = randomUUID();
    const chave = randomUUID();
    const campos = [id, tenantA, pacienteIdTenantA, profissionalIdTenantA, usuarioIdTenantA, chave];
    await comoTenant(tenantA);
    await cliente.query(`
      insert into documentos_emitidos
        (id, tenant_id, paciente_id, profissional_id, autor_usuario_id, tipo, consulta_id,
         chave_emissao, titulo, corpo_criptografado, cabecalho_criptografado, emitido_em)
      values ($1, $2, $3, $4, $5, 'encaminhamento', null, $6, 'Encaminhamento', $7, $8, now())
    `, [...campos, Buffer.from('corpo sintetico cifrado'), Buffer.from('cabecalho sintetico cifrado')]);

    await expect(cliente.query(`
      insert into documentos_emitidos
        (tenant_id, paciente_id, profissional_id, autor_usuario_id, tipo, chave_emissao,
         titulo, corpo_criptografado, cabecalho_criptografado, emitido_em)
      values ($1, $2, $3, $4, 'encaminhamento', $5, 'Encaminhamento', $6, $7, now())
    `, [tenantA, pacienteIdTenantA, profissionalIdTenantA, usuarioIdTenantA, chave,
      Buffer.from('outro corpo sintetico'), Buffer.from('outro cabecalho sintetico')]))
      .rejects.toMatchObject({ code: '23505' });

    await expect(cliente.query(
      'update documentos_emitidos set corpo_criptografado = $2 where tenant_id = $1 and id = $3',
      [tenantA, Buffer.from('corpo alterado'), id]
    )).rejects.toMatchObject({ code: 'P0001' });
    await expect(cliente.query(
      "update documentos_emitidos set tipo = 'recibo_consulta' where tenant_id = $1 and id = $2",
      [tenantA, id]
    )).rejects.toMatchObject({ code: 'P0001' });

    await cliente.query('update documentos_emitidos set cancelado_em = now() where tenant_id = $1 and id = $2', [tenantA, id]);

    // O rollback precisa falhar fechado mesmo quando executado pela role de
    // prova sem ownership: row_security=off faz o SELECT recusar acesso antes
    // de qualquer DDL. O teste unitário da migration prova a mensagem explícita
    // do guard quando uma conexão administrativa pode inspecionar todas as rows.
    await cliente.query('begin');
    try {
      const queryRunner = {
        query: (sql: string) => cliente!.query(sql)
      } as unknown as QueryRunner;
      await expect(new AdicionarEncaminhamentoDocumento1720000001067().down(queryRunner))
        .rejects.toThrow();
    } finally {
      await cliente.query('rollback');
    }
    const preservado = await cliente.query(
      'select id from documentos_emitidos where tenant_id = $1 and id = $2', [tenantA, id]
    );
    expect(preservado.rows).toHaveLength(1);

    await comoTenant(tenantB);
    const deOutroTenant = await cliente.query('select id from documentos_emitidos where id = $1', [id]);
    expect(deOutroTenant.rows).toHaveLength(0);
  });

  it('Fase 311 une seleções concorrentes por tenant sob lock e mantém tenants independentes', async () => {
    if (!executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const instalar = (tenantId: string, usuarioId: string, itens: Array<'material:registro-habitos' | 'material:duvidas-consulta' | 'estrutura:tres-refeicoes' | 'estrutura:cinco-refeicoes'>) =>
      executorTenant!.executar(tenantId, (manager) => instalarKitInicialClinica(manager, tenantId, usuarioId, itens, 'opt_in_superadmin'));

    await Promise.all([
      instalar(tenantA, usuarioIdTenantA, ['material:registro-habitos', 'estrutura:tres-refeicoes']),
      instalar(tenantA, usuarioIdTenantA, ['material:duvidas-consulta', 'estrutura:tres-refeicoes']),
      instalar(tenantB, usuarioIdTenantB, ['estrutura:cinco-refeicoes'])
    ]);

    const estadoA = await executorTenant.executar(tenantA, (manager) => manager.getRepository(TenantConfiguracaoOrm)
      .findOne({ where: { tenantId: tenantA, chave: CHAVE_KIT_INICIAL_CLINICA } }));
    const estadoB = await executorTenant.executar(tenantB, (manager) => manager.getRepository(TenantConfiguracaoOrm)
      .findOne({ where: { tenantId: tenantB, chave: CHAVE_KIT_INICIAL_CLINICA } }));
    expect(estadoA?.valor.itens).toEqual(['material:registro-habitos', 'material:duvidas-consulta', 'estrutura:tres-refeicoes']);
    expect(estadoB?.valor.itens).toEqual(['estrutura:cinco-refeicoes']);

    const materiaisA = await executorTenant.executar(tenantA, (manager) => manager.getRepository(MaterialEducativoOrm)
      .find({ where: { tenantId: tenantA } }));
    const materiaisB = await executorTenant.executar(tenantB, (manager) => manager.getRepository(MaterialEducativoOrm)
      .find({ where: { tenantId: tenantB } }));
    expect(materiaisA.map((item) => item.titulo).sort()).toEqual(['Como registrar hábitos', 'Prepare suas dúvidas para a consulta'].sort());
    expect(materiaisB).toHaveLength(0);

    await executorTenant.executar(tenantA, async (manager) => {
      await manager.getRepository(TenantConfiguracaoOrm).delete({ tenantId: tenantA, chave: CHAVE_KIT_INICIAL_CLINICA });
      await manager.getRepository(MaterialEducativoOrm).delete({ tenantId: tenantA });
    });
    await executorTenant.executar(tenantB, async (manager) => {
      await manager.getRepository(TenantConfiguracaoOrm).delete({ tenantId: tenantB, chave: CHAVE_KIT_INICIAL_CLINICA });
    });
  });

  it('Fase 311 desfaz materiais e marcador se a transação falha após a instalação', async () => {
    if (!executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    await expect(executorTenant.executar(tenantB, async (manager) => {
      await instalarKitInicialClinica(manager, tenantB, usuarioIdTenantB, ['material:registro-habitos'], 'opt_in_cliente');
      throw new Error('rollback sintetico');
    })).rejects.toThrow('rollback sintetico');
    const marcador = await executorTenant.executar(tenantB, (manager) => manager.getRepository(TenantConfiguracaoOrm)
      .findOne({ where: { tenantId: tenantB, chave: CHAVE_KIT_INICIAL_CLINICA } }));
    const materiais = await executorTenant.executar(tenantB, (manager) => manager.getRepository(MaterialEducativoOrm)
      .find({ where: { tenantId: tenantB } }));
    expect(marcador).toBeNull();
    expect(materiais).toHaveLength(0);
  });

  it('Fase 311 nega Client cruzado e audita SuperAdmin real no tenant de destino', async () => {
    if (!executorTenant || !fonteDadosRuntime) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const servico = new ServicoKitInicialClinica(executorTenant);
    const dto = { confirmacao: true as const, versao: 2 as const, itens: ['material:registro-habitos' as const] };
    await expect(servico.instalar(tenantB, {
      tenantId: tenantA,
      usuarioId: clientIdTenantA,
      papel: 'Client',
      emailHash: 'hash-sintetico',
      permissoes: ['cliente.configuracoes.gerenciar']
    }, dto)).rejects.toThrow(/própria clínica/);

    const resultado = await servico.instalar(tenantB, {
      tenantId: tenantA,
      usuarioId: superAdminIdTenantA,
      papel: 'SuperAdmin',
      emailHash: 'hash-sintetico',
      permissoes: ['operacoes.tenants.gerenciar']
    }, dto);
    expect(resultado.instalacao.itensAdicionados).toEqual(['material:registro-habitos']);

    const prova = await executorTenant.executar(tenantB, async (manager) => ({
      materiais: await manager.getRepository(MaterialEducativoOrm).find({ where: { tenantId: tenantB } }),
      trilha: await manager.getRepository(UserActionLogOrm).find({ where: { tenantId: tenantB, recursoId: tenantB } })
    }));
    expect(prova.materiais).toEqual([expect.objectContaining({ criadoPorUsuarioId: superAdminIdTenantA })]);
    expect(prova.trilha).toEqual([expect.objectContaining({
      usuarioId: superAdminIdTenantA,
      acao: 'operacoes.tenant.kit_inicial.instalar',
      recursoId: tenantB
    })]);

    await executorTenant.executar(tenantB, async (manager) => {
      await manager.getRepository(TenantConfiguracaoOrm).delete({ tenantId: tenantB, chave: CHAVE_KIT_INICIAL_CLINICA });
      await manager.getRepository(MaterialEducativoOrm).delete({ tenantId: tenantB });
    });
  });

  (usarTestcontainers ? it : it.skip)('Fase 311 consulta catálogos com role somente leitura', async () => {
    if (!executorTenant || !fonteDadosCatalogos || !superAdminIdTenantA) throw new Error('Role de catálogo SELECT-only nao foi inicializada.');
    const papeis = await fonteDadosCatalogos.query(`
      select r.rolsuper, r.rolbypassrls,
             has_table_privilege(current_user, 'catalogos_composicao_alimentos', 'SELECT') as pode_ler,
             (has_table_privilege(current_user, 'catalogos_composicao_alimentos', 'INSERT')
              or has_table_privilege(current_user, 'catalogos_composicao_alimentos', 'UPDATE')
              or has_table_privilege(current_user, 'catalogos_composicao_alimentos', 'DELETE')) as pode_escrever
        from pg_roles r where r.rolname = current_user
    `);
    expect(papeis).toEqual([{ rolsuper: false, rolbypassrls: false, pode_ler: true, pode_escrever: false }]);
    await fonteDadosCatalogos.query(CONSULTA_DISPONIBILIDADE_CATALOGOS);

    const servico = new ServicoDisponibilidadeCatalogos(executorTenant, fonteDadosCatalogos);
    const resultado = await servico.obter({
      tenantId: tenantA,
      usuarioId: superAdminIdTenantA,
      papel: 'SuperAdmin',
      emailHash: 'hash-sintetico',
      permissoes: ['operacoes.tenants.gerenciar']
    });
    expect(resultado.itens).toHaveLength(4);
    expect(resultado.itens.every((item) => item.estado === 'ausente')).toBe(true);
    await expect(fonteDadosCatalogos.query("update catalogos_composicao_alimentos set codigo = codigo"))
      .rejects.toThrow(/permission denied/i);
  });

  it('inventaria toda tabela tenant-scoped com ENABLE, FORCE e policy completa', async () => {
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');
    const nomes = tabelasTenant.map((tabela) => tabela.tabela);
    expect(nomes).toEqual(expect.arrayContaining(['politicas_followup_agenda', 'ocorrencias_followup_agenda']));
    for (const representativa of TABELAS_REPRESENTATIVAS) {
      expect(nomes).toContain(representativa.tabela);
    }
    expect(tabelasTenant.filter((tabela) => !tabela.relrowsecurity || !tabela.relforcerowsecurity)).toEqual([]);

    const resultadoPoliticas = await cliente.query<PoliticaRls>(`
      select tablename as tabela,
             policyname as nome,
             roles,
             cmd as comando,
             qual as usando,
             with_check as "comVerificacao"
        from pg_policies
       where schemaname = 'public'
       order by tablename, policyname
    `);

    for (const tabela of tabelasTenant) {
      const politicas = resultadoPoliticas.rows.filter((politica) => politica.tabela === tabela.tabela);
      const policyAll = politicas.some(
        (politica) =>
          politica.comando === 'ALL' &&
          politica.roles.includes('public') &&
          expressaoIsolaTenant(politica.usando) &&
          expressaoIsolaTenant(politica.comVerificacao)
      );
      const politicaPorComando = (comando: string) => politicas.some(p =>
        p.comando === comando && p.roles.includes('public') &&
        (comando === 'INSERT' || expressaoIsolaTenant(p.usando)) &&
        (!['INSERT','UPDATE'].includes(comando) || expressaoIsolaTenant(p.comVerificacao)));
      const comandosSeparados = ['SELECT','INSERT','UPDATE','DELETE'].every(politicaPorComando);
      // Estas tabelas são intencionalmente append-only: exigir ALL abriria UPDATE
      // e DELETE. A lista é nominal e exige exatamente SELECT/INSERT por tenant.
      const appendOnly = ['plano_alimentar_ativacao_eventos', 'registros_analises_factuais',
        // FOOD06 P1b (1083): histórico de restrições, reconfirmações e mapeamento local.
        'restricoes_pacientes_revisoes', 'avaliacoes_restricoes_revisoes', 'reconfirmacoes_restricoes',
        'mapeamentos_alimento_alvo_locais',
        // CV-03 P6 (1096): única cópia do pagamento depois que a consulta sai; não muda nem é apagada.
        'registros_financeiros'].includes(tabela.tabela);
      const eventosAppendOnly = appendOnly && politicas.length === 2 &&
        politicaPorComando('SELECT') && politicaPorComando('INSERT');
      // FOOD06 P1b (1083): estado de restrição nunca é apagado (inativar não exclui). Lista nominal,
      // exatamente SELECT/INSERT/UPDATE por tenant e nenhuma policy de DELETE ou ALL.
      const semExclusao = ['restricoes_pacientes', 'avaliacoes_restricoes_pacientes',
        'solicitacoes_restricoes_pacientes',
        // Auth-1 (1084): revogar preserva a concessão e seu histórico; DELETE é proibido.
        'concessoes_permissao_usuario',
        // FOOD06 P2d-1 (1085): revogar delegação ou vínculo preserva o histórico; DELETE é proibido.
        'delegacoes_carteira_profissional', 'vinculos_representacao_paciente'].includes(tabela.tabela);
      const estadoSemExclusao = semExclusao && politicas.length === 3 &&
        politicaPorComando('SELECT') && politicaPorComando('INSERT') && politicaPorComando('UPDATE');
      const policyCompleta = appendOnly
        ? eventosAppendOnly : semExclusao ? estadoSemExclusao : policyAll || comandosSeparados;
      expect({ tabela: tabela.tabela, policyCompleta, politicas }).toEqual(
        expect.objectContaining({ policyCompleta: true })
      );
    }
  });

  it('P2 exige concessão e carteira na mesma transação com RLS real', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenantP2 = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)',
      [tenantP2, 'Prova P2 sintetica', `prova-p2-${tenantP2}`]);
    const dados = await prepararDadosRepresentativos(tenantP2, `p2-${randomUUID()}`);
    const outro = await prepararDadosRepresentativos(tenantP2, `p2-outro-${randomUUID()}`);
    const usuario: UsuarioAutenticado = {
      tenantId: tenantP2, usuarioId: dados.usuarioId, papel: 'Professional', emailHash: '', permissoes: []
    };
    const concessoes = new ServicoConcessoesPermissao(executorTenant);
    const pendencia = (paciente: string) => executorTenant!.executar(tenantP2, g =>
      autorizarPendenciaRestricao(g, usuario, paciente, 'escrita_clinica'));
    await expect(pendencia(dados.pacienteId)).resolves.toBe('profissional');
    await expect(pendencia(outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(pendencia(pacienteIdTenantB)).rejects.toMatchObject({ status: 403 });
    const crypto = new CriptografiaDadosSensiveis();
    const registro = new ServicoRegistroPendenciaRestricao(executorTenant, crypto);
    const chave = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const conteudo = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'alimento', id: 'alvo-sintetico' } };
    const simultaneos = await Promise.all([
      registro.registrar(usuario, dados.pacienteId, { chaveCriacao: chave, conteudo }),
      registro.registrar(usuario, dados.pacienteId.toUpperCase(), { chaveCriacao: chave.toUpperCase(), conteudo })
    ]);
    expect(simultaneos[0]).toEqual(simultaneos[1]);
    const pendenteId = (simultaneos[0] as { id: string }).id;
    await comoTenant(tenantP2);
    const pendente = await cliente.query('select confirmacao,revisao from restricoes_pacientes where id=$1', [pendenteId]);
    expect(pendente.rows).toEqual([{ confirmacao: 'pendente', revisao: 1 }]);
    expect((await cliente.query('select numero,evento from restricoes_pacientes_revisoes where restricao_id=$1', [pendenteId])).rows)
      .toEqual([{ numero: 1, evento: 'criacao' }]);
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.registrar_pendencia'", [pendenteId])).rows).toHaveLength(1);
    const pacienteAvaliacao = randomUUID();
    await cliente.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
      [pacienteAvaliacao, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
    const avalPendente = await cliente.query<{ id: string }>(`insert into avaliacoes_restricoes_pacientes
      (tenant_id,paciente_id,situacao,confirmado_por_usuario_id,confirmado_em,vence_em)
      values ($1,$2,'sem_restricoes_confirmadas',$3,now(),now() + interval '10 days') returning id`,
      [tenantP2, pacienteAvaliacao, dados.usuarioId]);
    await registro.registrar(usuario, pacienteAvaliacao,
      { chaveCriacao: 'ffffffff-ffff-4fff-8fff-ffffffffffff', conteudo });
    expect((await cliente.query('select situacao,revisao,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avalPendente.rows[0].id])).rows)
      .toEqual([{ situacao: 'nao_informado', revisao: 2, confirmado_em: null, vence_em: null }]);
    expect((await cliente.query('select numero,situacao from avaliacoes_restricoes_revisoes where avaliacao_id=$1', [avalPendente.rows[0].id])).rows)
      .toEqual([{ numero: 2, situacao: 'nao_informado' }]);
    expect((await cliente.query("select metadados from user_action_logs where recurso_id=$1 and acao='restricoes.avaliacao_invalidada'", [avalPendente.rows[0].id])).rows)
      .toEqual([{ metadados: {} }]);
    const outroDaCarteira = randomUUID();
    await cliente.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
      [outroDaCarteira, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
    const chaveConcorrente = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    let liberarChave!: () => void;
    let avisarChave!: () => void;
    const esperarChave = new Promise<void>(resolve => { liberarChave = resolve; });
    const chaveBloqueada = new Promise<void>(resolve => { avisarChave = resolve; });
    const detentorChave = executorTenant.executar(tenantP2, async g => {
      await g.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`registro:${tenantP2}:${dados.usuarioId}:${chaveConcorrente}`]);
      avisarChave(); await esperarChave;
    });
    try {
      await Promise.race([chaveBloqueada, detentorChave.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      const executorPrazo = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
        executorTenant!.executar(t, async g => { await g.query("set local lock_timeout = '200ms'"); return fn(g); }) };
      const registroPrazo = new ServicoRegistroPendenciaRestricao(executorPrazo as ExecutorTenant, crypto);
      await expect(registroPrazo.registrar(usuario, outroDaCarteira, { chaveCriacao: chaveConcorrente.toUpperCase(), conteudo }))
        .rejects.toMatchObject({ status: 409, message: 'Operação concorrente. Tente novamente.' });
    } finally { liberarChave(); await detentorChave; }
    await registro.registrar(usuario, dados.pacienteId, { chaveCriacao: chaveConcorrente, conteudo });
    await expect(registro.registrar(usuario, outroDaCarteira, { chaveCriacao: chaveConcorrente.toUpperCase(), conteudo }))
      .rejects.toMatchObject({ status: 409 });
    expect((await cliente.query('select count(*)::int n from restricoes_pacientes where tenant_id=$1 and autor_usuario_id=$2 and chave_criacao=$3',
      [tenantP2, dados.usuarioId, chaveConcorrente])).rows).toEqual([{ n: 1 }]);
    const conferir = (paciente: string) => executorTenant!.executar(tenantP2, g =>
      autorizarRestricaoClinica(g, concessoes, usuario, paciente, 'escrita_clinica'));
    await expect(conferir(dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    const reconfirmarSemConcessao = new ServicoReconfirmacaoRestricao(executorTenant, crypto, concessoes);
    await expect(new ServicoLeituraRestricao(executorTenant, crypto, concessoes).consultar(usuario, dados.pacienteId, pendenteId))
      .rejects.toMatchObject({ status: 403, message: 'Operação não autorizada.' });
    await expect(reconfirmarSemConcessao.garantirAvaliacaoInicial(usuario, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(reconfirmarSemConcessao.registrarAusenciaDeclarada(usuario, dados.pacienteId,
      { avaliacaoId: randomUUID(), revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true, confirmacaoExplicitaAusencia: true }))
      .rejects.toMatchObject({ status: 403 });
    await expect(reconfirmarSemConcessao.registrarPendencia(usuario, dados.pacienteId,
      { avaliacaoId: randomUUID(), revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true }))
      .rejects.toMatchObject({ status: 403 });
    await comoTenant(tenantP2);
    const linha = await cliente.query<{ id: string }>(`insert into concessoes_permissao_usuario
      (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa') returning id`,
      [tenantP2, dados.usuarioId]);
    await expect(conferir(dados.pacienteId)).resolves.toBeUndefined();
    await expect(conferir(outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(conferir(pacienteIdTenantB)).rejects.toMatchObject({ status: 403 });
    const restricaoId = randomUUID();
    const vinculo = { tenantId: tenantP2, pacienteId: dados.pacienteId, restricaoId, revisao: 1 };
    const cifra = cifrarConteudoRestricao(crypto, conteudo, { ...vinculo, finalidade: 'restricao' });
    await cliente.query(`insert into restricoes_pacientes
      (id, tenant_id, paciente_id, autor_usuario_id, chave_criacao, origem, conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional',$6)`,
      [restricaoId, tenantP2, dados.pacienteId, dados.usuarioId, randomUUID(), cifra]);
    // Como o registro real: linha e histórico de criação com o mesmo conteúdo (revisão R4 da P2a).
    await cliente.query(`insert into restricoes_pacientes_revisoes
      (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
      values ($1,$2,$3,1,'criacao',$4,$5)`, [tenantP2, dados.pacienteId, restricaoId, dados.usuarioId,
      cifrarConteudoRestricao(crypto, conteudo, { ...vinculo, finalidade: 'revisao_restricao' })]);
    const avaliacao = await cliente.query<{ id: string }>(`insert into avaliacoes_restricoes_pacientes
      (tenant_id,paciente_id,situacao,confirmado_por_usuario_id,confirmado_em,vence_em)
      values ($1,$2,'sem_restricoes_confirmadas',$3,now(),now() + interval '10 days') returning id`,
      [tenantP2, dados.pacienteId, dados.usuarioId]);
    await cliente.query(`insert into avaliacoes_restricoes_revisoes
      (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
      select tenant_id,paciente_id,id,1,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`,
      [avaliacao.rows[0].id, dados.usuarioId]);
    const confirmar = new ServicoConfirmacaoRestricao(executorTenant, crypto, concessoes);
    await expect(confirmar.confirmar(usuario, dados.pacienteId, restricaoId, 1)).resolves.toEqual({ id: restricaoId, revisao: 2, confirmacao: 'confirmada' });
    await expect(confirmar.confirmar(usuario, dados.pacienteId, restricaoId, 1)).rejects.toMatchObject({ status: 409 });
    const persistida = await cliente.query<{ revisao: number; conteudo_criptografado: Buffer }>(
      'select revisao, conteudo_criptografado from restricoes_pacientes where id=$1', [restricaoId]);
    expect(persistida.rows[0].revisao).toBe(2);
    expect(decifrarConteudoRestricao(crypto, persistida.rows[0].conteudo_criptografado,
      { ...vinculo, revisao: 2, finalidade: 'restricao' })).toEqual(conteudo);
    const historico = await cliente.query('select numero, evento from restricoes_pacientes_revisoes where restricao_id=$1 order by numero', [restricaoId]);
    expect(historico.rows).toEqual([{ numero: 1, evento: 'criacao' }, { numero: 2, evento: 'confirmacao' }]);
    const avaliada = await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacao.rows[0].id]);
    expect(avaliada.rows).toEqual([{ situacao: 'nao_informado', revisao: 2, confirmado_por_usuario_id: null, confirmado_em: null, vence_em: null }]);
    const historicoAvaliacao = await cliente.query('select numero,situacao from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [avaliacao.rows[0].id]);
    expect(historicoAvaliacao.rows).toEqual([{ numero: 1, situacao: 'sem_restricoes_confirmadas' }, { numero: 2, situacao: 'nao_informado' }]);
    const auditorias = await cliente.query('select acao,usuario_id,tenant_id,metadados from user_action_logs where recurso_id = any($1::uuid[]) order by acao', [[avaliacao.rows[0].id, restricaoId]]);
    expect(auditorias.rows).toEqual([
      { acao: 'restricoes.avaliacao_invalidada', usuario_id: dados.usuarioId, tenant_id: tenantP2, metadados: {} },
      { acao: 'restricoes.confirmar', usuario_id: dados.usuarioId, tenant_id: tenantP2, metadados: {} }
    ]);
    const reconfirmar = new ServicoReconfirmacaoRestricao(executorTenant, crypto, concessoes);
    const pedidoIndividual = { avaliacaoId: avaliacao.rows[0].id, revisaoAvaliacao: 2, restricaoId, revisaoRestricao: 2,
      chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true };
    const individuais = await Promise.all([
      reconfirmar.registrarSemAlteracaoIndividual(usuario, dados.pacienteId, pedidoIndividual),
      reconfirmar.registrarSemAlteracaoIndividual(usuario, dados.pacienteId, pedidoIndividual)
    ]);
    expect(individuais[0]).toEqual(individuais[1]);
    const individual = individuais[0] as { id: string; resultado: string; escopo: string; revisaoAvaliacao: number; revisaoRestricao: number };
    expect(individual).toEqual({ id: expect.any(String), resultado: 'sem_alteracao', escopo: 'restricao_individual', revisaoAvaliacao: 2, revisaoRestricao: 2 });
    const linhaIndividual = await cliente.query('select avaliacao_id,revisao_avaliacao,restricao_id,revisao_restricao,vence_em,resultado_criptografado from reconfirmacoes_restricoes where id=$1', [individual.id]);
    expect(linhaIndividual.rows[0]).toMatchObject({ avaliacao_id: avaliacao.rows[0].id, revisao_avaliacao: 2, restricao_id: restricaoId, revisao_restricao: 2, vence_em: null });
    expect(decifrarCampo(crypto, 'reconfirmacoes_restricoes.resultado_criptografado', linhaIndividual.rows[0].resultado_criptografado,
      { tenantId: tenantP2, pacienteId: dados.pacienteId, registroId: individual.id, revisao: 1 })).toEqual({ resultado: 'sem_alteracao' });
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacao.rows[0].id])).rows).toEqual(avaliada.rows);
    expect((await cliente.query('select revisao,conteudo_criptografado from restricoes_pacientes where id=$1', [restricaoId])).rows).toEqual(persistida.rows);
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.reconfirmacao_individual'", [individual.id])).rows).toHaveLength(1);
    await expect(reconfirmar.registrarSemAlteracao(usuario, dados.pacienteId,
      { avaliacaoId: pedidoIndividual.avaliacaoId, revisaoAvaliacao: 2, chaveIdempotencia: pedidoIndividual.chaveIdempotencia, meio: 'teleconsulta', atestacao: true }))
      .rejects.toMatchObject({ status: 409 });
    await expect(reconfirmar.registrarSemAlteracaoIndividual(usuario, outro.pacienteId, pedidoIndividual)).rejects.toMatchObject({ status: 403 });
    await expect(reconfirmar.registrarSemAlteracaoIndividual(usuario, pacienteIdTenantB, pedidoIndividual)).rejects.toMatchObject({ status: 403 });
    await expect(reconfirmar.registrarSemAlteracaoIndividual(usuario, dados.pacienteId, { ...pedidoIndividual, restricaoId: randomUUID(), chaveIdempotencia: randomUUID() }))
      .rejects.toMatchObject({ status: 409 });
    const restricaoOutroPaciente = randomUUID();
    const cifraOutroPaciente = cifrarConteudoRestricao(crypto, conteudo,
      { tenantId: tenantP2, pacienteId: outroDaCarteira, restricaoId: restricaoOutroPaciente, revisao: 1, finalidade: 'restricao' });
    const historicoOutroPaciente = cifrarConteudoRestricao(crypto, conteudo,
      { tenantId: tenantP2, pacienteId: outroDaCarteira, restricaoId: restricaoOutroPaciente, revisao: 1, finalidade: 'revisao_restricao' });
    await cliente.query(`insert into restricoes_pacientes
      (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,confirmacao,confirmado_por_usuario_id,confirmado_em,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','confirmada',$4,now(),$6)`, [restricaoOutroPaciente, tenantP2, outroDaCarteira, dados.usuarioId, randomUUID(), cifraOutroPaciente]);
    await cliente.query(`insert into restricoes_pacientes_revisoes
      (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
      values ($1,$2,$3,1,'confirmacao',$4,$5)`, [tenantP2, outroDaCarteira, restricaoOutroPaciente, dados.usuarioId, historicoOutroPaciente]);
    await expect(reconfirmar.registrarSemAlteracaoIndividual(usuario, dados.pacienteId,
      { ...pedidoIndividual, restricaoId: restricaoOutroPaciente, revisaoRestricao: 1, chaveIdempotencia: randomUUID() })).rejects.toMatchObject({ status: 409 });
    const restricaoOutroTenant = randomUUID();
    const cifraOutroTenant = cifrarConteudoRestricao(crypto, conteudo,
      { tenantId: tenantB, pacienteId: pacienteIdTenantB, restricaoId: restricaoOutroTenant, revisao: 1, finalidade: 'restricao' });
    const historicoOutroTenant = cifrarConteudoRestricao(crypto, conteudo,
      { tenantId: tenantB, pacienteId: pacienteIdTenantB, restricaoId: restricaoOutroTenant, revisao: 1, finalidade: 'revisao_restricao' });
    await comoTenant(tenantB);
    await cliente.query(`insert into restricoes_pacientes
      (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,confirmacao,confirmado_por_usuario_id,confirmado_em,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','confirmada',$4,now(),$6)`, [restricaoOutroTenant, tenantB, pacienteIdTenantB, usuarioIdTenantB, randomUUID(), cifraOutroTenant]);
    await cliente.query(`insert into restricoes_pacientes_revisoes
      (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
      values ($1,$2,$3,1,'confirmacao',$4,$5)`, [tenantB, pacienteIdTenantB, restricaoOutroTenant, usuarioIdTenantB, historicoOutroTenant]);
    await comoTenant(tenantP2);
    await expect(reconfirmar.registrarSemAlteracaoIndividual(usuario, dados.pacienteId,
      { ...pedidoIndividual, restricaoId: restricaoOutroTenant, revisaoRestricao: 1, chaveIdempotencia: randomUUID() })).rejects.toMatchObject({ status: 409 });
    for (const caso of ['divergente', 'cifra_ilegivel', 'preferencia', 'inativa', 'pendente', 'rejeitada', 'em_reavaliacao', 'evento_inativacao', 'evento_rejeicao', 'evento_confirmacao', 'evento_edicao', 'evento_reavaliacao'] as const) {
      const pacienteCaso = randomUUID(), idCaso = randomUUID();
      await cliente.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
        [pacienteCaso, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
      const avaliacaoCaso = await reconfirmar.garantirAvaliacaoInicial(usuario, pacienteCaso) as { id: string };
      const conteudoAtual = caso === 'preferencia' ? { schemaVersao: 1, natureza: 'preferencia', alvo: { tipo: 'alimento', id: 'sintetico' } } : conteudo;
      const conteudoHistorico = caso === 'divergente' ? { schemaVersao: 1, natureza: 'escolha', alvo: { tipo: 'categoria_escolha', id: 'sem_carne' } } : conteudoAtual;
      const baseCaso = { tenantId: tenantP2, pacienteId: pacienteCaso, restricaoId: idCaso, revisao: 1 };
      const cifraAtual = cifrarConteudoRestricao(crypto, conteudoAtual, { ...baseCaso, finalidade: 'restricao' });
      const cifraHistorica = caso === 'cifra_ilegivel' ? Buffer.alloc(64) : cifrarConteudoRestricao(crypto, conteudoHistorico, { ...baseCaso, finalidade: 'revisao_restricao' });
      const estadoCaso = caso === 'inativa' ? 'inativa' : caso === 'em_reavaliacao' || caso === 'evento_reavaliacao' ? 'em_reavaliacao' : 'ativa';
      const cadeiaOperacional = caso === 'evento_edicao' || caso === 'evento_reavaliacao';
      const confirmacaoCaso = caso === 'pendente' || caso === 'evento_confirmacao' || cadeiaOperacional ? 'pendente' : caso === 'rejeitada' ? 'rejeitada' : 'confirmada';
      await cliente.query(`insert into restricoes_pacientes
        (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,estado,confirmacao,confirmado_por_usuario_id,confirmado_em,conteudo_criptografado)
        values ($1,$2,$3,$4,$5,'profissional',$6,$7,$8,$9,$10)`, [idCaso, tenantP2, pacienteCaso, dados.usuarioId, randomUUID(), cadeiaOperacional ? 'ativa' : estadoCaso, confirmacaoCaso,
          confirmacaoCaso === 'confirmada' ? dados.usuarioId : null, confirmacaoCaso === 'confirmada' ? new Date() : null, cifraAtual]);
      const eventoCaso = caso === 'evento_inativacao' ? 'inativacao' : caso === 'evento_rejeicao' ? 'rejeicao' : caso === 'evento_confirmacao' ? 'confirmacao'
        : caso === 'evento_edicao' ? 'edicao' : caso === 'evento_reavaliacao' ? 'reavaliacao' : 'criacao';
      const justificativaCaso = eventoCaso === 'inativacao' ? cifrarCampo(crypto, 'restricoes_pacientes_revisoes.justificativa_criptografada', 'Justificativa sintética',
        { tenantId: tenantP2, pacienteId: pacienteCaso, registroId: idCaso, revisao: 1 }) : null;
      await cliente.query(`insert into restricoes_pacientes_revisoes
        (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado,motivo_inativacao,confirmacao_dois_passos,justificativa_criptografada)
        values ($1,$2,$3,1,$4,$5,$6,$7,$8,$9)`, [tenantP2, pacienteCaso, idCaso, cadeiaOperacional ? 'criacao' : eventoCaso, dados.usuarioId, cifraHistorica,
          eventoCaso === 'inativacao' ? 'outro' : null, eventoCaso === 'inativacao', justificativaCaso]);
      const chaveCaso = randomUUID();
      if (cadeiaOperacional) {
        await expect(confirmar.confirmar(usuario, pacienteCaso, idCaso, 1)).resolves.toEqual({ id: idCaso, revisao: 2, confirmacao: 'confirmada' });
        const atual3 = cifrarConteudoRestricao(crypto, conteudoAtual, { ...baseCaso, revisao: 3, finalidade: 'restricao' });
        const historico3 = cifrarConteudoRestricao(crypto, conteudoHistorico, { ...baseCaso, revisao: 3, finalidade: 'revisao_restricao' });
        await cliente.query('update restricoes_pacientes set revisao=3,estado=$2,conteudo_criptografado=$3 where id=$1', [idCaso, estadoCaso, atual3]);
        await cliente.query(`insert into restricoes_pacientes_revisoes
          (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
          values ($1,$2,$3,3,$4,$5,$6)`, [tenantP2, pacienteCaso, idCaso, eventoCaso, dados.usuarioId, historico3]);
      }
      if (caso === 'em_reavaliacao' || caso === 'evento_edicao' || caso === 'evento_reavaliacao') {
        await expect(reconfirmar.registrarSemAlteracaoIndividual(usuario, pacienteCaso, { ...pedidoIndividual, avaliacaoId: avaliacaoCaso.id,
          revisaoAvaliacao: 1, restricaoId: idCaso, revisaoRestricao: cadeiaOperacional ? 3 : 1, chaveIdempotencia: chaveCaso }))
          .resolves.toMatchObject({ escopo: 'restricao_individual', resultado: 'sem_alteracao' });
        expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [avaliacaoCaso.id])).rows)
          .toEqual([{ situacao: 'nao_informado', revisao: 1 }]);
        continue;
      }
      const entradaCaso = { ...pedidoIndividual, avaliacaoId: avaliacaoCaso.id, revisaoAvaliacao: 1, restricaoId: idCaso, revisaoRestricao: 1, chaveIdempotencia: chaveCaso };
      const operacaoCaso = caso === 'evento_confirmacao' ? reconfirmar.registrarPendenciaIndividual(usuario, pacienteCaso, entradaCaso)
        : reconfirmar.registrarSemAlteracaoIndividual(usuario, pacienteCaso, entradaCaso);
      await expect(operacaoCaso)
        .rejects.toMatchObject({ status: caso === 'cifra_ilegivel' ? 500 : 409 });
      expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chaveCaso])).rows).toEqual([]);
    }
    const pacienteInicial = randomUUID();
    await cliente.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
      [pacienteInicial, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
    let liberarInicial!: () => void;
    let avisarInicial!: (pid: number) => void;
    let avisarPidInicial!: (pid: number) => void;
    const esperaInicial = new Promise<void>(resolve => { liberarInicial = resolve; });
    const inicialPronta = new Promise<number>(resolve => { avisarInicial = resolve; });
    const pidInicial = new Promise<number>(resolve => { avisarPidInicial = resolve; });
    async function limitarEsperaInicial<T>(promessa: Promise<T>): Promise<T> {
      let prazo: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([promessa, new Promise<never>((_resolve, rejeitar) => {
          prazo = setTimeout(() => rejeitar(new Error('Prazo da prova de avaliação inicial esgotado.')), 15_000);
        })]);
      } finally { if (prazo) clearTimeout(prazo); }
    }
    const executorInicial = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
      executorTenant!.executar(t, async g => { await g.query("set local statement_timeout = '12s'");
        const pid = await g.query('select pg_backend_pid()::int as pid');
        const r = await fn(g); avisarInicial(pid[0].pid as number); await esperaInicial; return r; }) };
    const primeiraInicial = new ServicoReconfirmacaoRestricao(executorInicial as ExecutorTenant, crypto, concessoes)
      .garantirAvaliacaoInicial(usuario, pacienteInicial);
    let segundaInicial: Promise<PromiseSettledResult<unknown>[]> | undefined;
    let primeiroResultado: unknown;
    try {
      const pidEscritor = await limitarEsperaInicial(Promise.race([inicialPronta, primeiraInicial.then(() => { throw new Error('Transação encerrou cedo.'); })]));
      const executorObservadoInicial = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
        executorTenant!.executar(t, async g => { await g.query("set local statement_timeout = '12s'"); await g.query("set local lock_timeout = '10s'");
          const pid = await g.query('select pg_backend_pid()::int as pid'); avisarPidInicial(pid[0].pid as number); return fn(g); }) };
      const aguardandoInicial = new ServicoReconfirmacaoRestricao(executorObservadoInicial as ExecutorTenant, crypto, concessoes)
        .garantirAvaliacaoInicial(usuario, pacienteInicial);
      segundaInicial = Promise.allSettled([aguardandoInicial]);
      const pid = await limitarEsperaInicial(Promise.race([pidInicial, aguardandoInicial.then(() => { throw new Error('Operação encerrou cedo.'); })]));
      await esperarBloqueioReal(pid, pidEscritor);
    } finally {
      liberarInicial();
      const limpezas = await Promise.allSettled([limitarEsperaInicial(primeiraInicial), ...(segundaInicial ? [limitarEsperaInicial(segundaInicial)] : [])]);
      if (limpezas[0].status === 'rejected') throw limpezas[0].reason;
      primeiroResultado = limpezas[0].value;
      if (limpezas[1]?.status === 'rejected') throw limpezas[1].reason;
    }
    const segundoResultado = (await segundaInicial!)[0];
    expect(segundoResultado.status).toBe('fulfilled');
    if (segundoResultado.status !== 'fulfilled') throw new Error('A segunda inicialização deveria suceder.');
    const iniciais = [primeiroResultado, segundoResultado.value];
    expect(iniciais[0]).toEqual(iniciais[1]);
    const inicial = iniciais[0] as { id: string; revisao: number; situacao: string };
    expect(inicial).toEqual({ id: expect.any(String), revisao: 1, situacao: 'nao_informado' });
    expect((await cliente.query('select situacao,revisao,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [inicial.id])).rows)
      .toEqual([{ situacao: 'nao_informado', revisao: 1, confirmado_em: null, vence_em: null }]);
    expect((await cliente.query('select count(*)::int n from avaliacoes_restricoes_pacientes where tenant_id=$1 and paciente_id=$2', [tenantP2, pacienteInicial])).rows).toEqual([{ n: 1 }]);
    expect((await cliente.query('select numero,situacao from avaliacoes_restricoes_revisoes where avaliacao_id=$1', [inicial.id])).rows)
      .toEqual([{ numero: 1, situacao: 'nao_informado' }]);
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.avaliacao_iniciada'", [inicial.id])).rows).toHaveLength(1);
    const pedidoAusenciaInicial = { avaliacaoId: inicial.id, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true, confirmacaoExplicitaAusencia: true };
    await expect(reconfirmar.registrarAusenciaDeclarada(usuario, pacienteInicial, { ...pedidoAusenciaInicial, confirmacaoExplicitaAusencia: false })).rejects.toMatchObject({ status: 400 });
    const declaracoes = await Promise.all([
      reconfirmar.registrarAusenciaDeclarada(usuario, pacienteInicial, pedidoAusenciaInicial),
      reconfirmar.registrarAusenciaDeclarada(usuario, pacienteInicial, pedidoAusenciaInicial)
    ]);
    expect(declaracoes[0]).toEqual(declaracoes[1]);
    const declaracaoInicial = declaracoes[0] as { id: string; resultado: string };
    expect(declaracaoInicial.resultado).toBe('sem_restricoes_declaradas');
    expect((await cliente.query(`select situacao,revisao,extract(epoch from (vence_em-confirmado_em))::int prazo
      from avaliacoes_restricoes_pacientes where id=$1`, [inicial.id])).rows)
      .toEqual([{ situacao: 'sem_restricoes_confirmadas', revisao: 2, prazo: 180 * 86_400 }]);
    expect((await cliente.query('select numero,situacao from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [inicial.id])).rows)
      .toEqual([{ numero: 1, situacao: 'nao_informado' }, { numero: 2, situacao: 'sem_restricoes_confirmadas' }]);
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.reconfirmacao_ausencia'", [declaracaoInicial.id])).rows).toHaveLength(1);
    await expect(reconfirmar.garantirAvaliacaoInicial(usuario, outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(reconfirmar.garantirAvaliacaoInicial(usuario, pacienteIdTenantB)).rejects.toMatchObject({ status: 403 });
    await expect(reconfirmar.registrarAusenciaDeclarada(usuario, outro.pacienteId, pedidoAusenciaInicial)).rejects.toMatchObject({ status: 403 });
    await expect(reconfirmar.registrarAusenciaDeclarada(usuario, pacienteIdTenantB, pedidoAusenciaInicial)).rejects.toMatchObject({ status: 403 });
    const pedidoReconfirmacao = { avaliacaoId: avaliacao.rows[0].id, revisaoAvaliacao: 2, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true };
    const repeticoes = await Promise.all([
      reconfirmar.registrarPendencia(usuario, dados.pacienteId, pedidoReconfirmacao),
      reconfirmar.registrarPendencia(usuario, dados.pacienteId, pedidoReconfirmacao)
    ]);
    expect(repeticoes[0]).toEqual(repeticoes[1]);
    const reconfirmacaoId = (repeticoes[0] as { id: string }).id;
    const reconfirmada = await cliente.query('select revisao_avaliacao,vence_em,resultado_criptografado from reconfirmacoes_restricoes where id=$1', [reconfirmacaoId]);
    expect(reconfirmada.rows).toHaveLength(1);
    expect(reconfirmada.rows[0]).toMatchObject({ revisao_avaliacao: 2, vence_em: null });
    expect(decifrarCampo(crypto, 'reconfirmacoes_restricoes.resultado_criptografado', reconfirmada.rows[0].resultado_criptografado,
      { tenantId: tenantP2, pacienteId: dados.pacienteId, registroId: reconfirmacaoId, revisao: 1 })).toEqual({ resultado: 'pendencia_mantida' });
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacao.rows[0].id])).rows).toEqual(avaliada.rows);
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.reconfirmacao_pendencia'", [reconfirmacaoId])).rows).toHaveLength(1);
    const pedidoAlteracao = { ...pedidoReconfirmacao, chaveIdempotencia: randomUUID() };
    const alteracao = await reconfirmar.registrarAlteracaoInformada(usuario, dados.pacienteId, pedidoAlteracao) as { id: string; resultado: string };
    expect(alteracao.resultado).toBe('alteracao_informada');
    const cifraAlteracao = await cliente.query('select resultado_criptografado,vence_em from reconfirmacoes_restricoes where id=$1', [alteracao.id]);
    expect(cifraAlteracao.rows[0].vence_em).toBeNull();
    expect(decifrarCampo(crypto, 'reconfirmacoes_restricoes.resultado_criptografado', cifraAlteracao.rows[0].resultado_criptografado,
      { tenantId: tenantP2, pacienteId: dados.pacienteId, registroId: alteracao.id, revisao: 1 })).toEqual({ resultado: 'alteracao_informada' });
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.reconfirmacao_alteracao'", [alteracao.id])).rows).toHaveLength(1);
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacao.rows[0].id])).rows).toEqual(avaliada.rows);
    await expect(reconfirmar.registrarPendencia(usuario, dados.pacienteId, pedidoAlteracao)).rejects.toMatchObject({ status: 409 });
    await expect(reconfirmar.registrarPendencia(usuario, outro.pacienteId, pedidoReconfirmacao)).rejects.toMatchObject({ status: 403 });
    await expect(reconfirmar.registrarPendencia(usuario, pacienteIdTenantB, pedidoReconfirmacao)).rejects.toMatchObject({ status: 403 });
    await expect(reconfirmar.registrarPendencia(usuario, outroDaCarteira, pedidoReconfirmacao)).rejects.toMatchObject({ status: 409 });
    const chaveBarreiraRecon = randomUUID();
    let liberarRecon!: () => void;
    let avisarRecon!: () => void;
    const esperaRecon = new Promise<void>(resolve => { liberarRecon = resolve; });
    const bloqueioRecon = new Promise<void>(resolve => { avisarRecon = resolve; });
    const detentorRecon = executorTenant.executar(tenantP2, async g => {
      await g.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`reconfirmacao:${tenantP2}:${dados.usuarioId}:${chaveBarreiraRecon}`]);
      avisarRecon(); await esperaRecon;
    });
    try {
      await Promise.race([bloqueioRecon, detentorRecon.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      const executorPrazoRecon = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
        executorTenant!.executar(t, async g => { await g.query("set local lock_timeout = '200ms'"); return fn(g); }) };
      const comPrazoRecon = new ServicoReconfirmacaoRestricao(executorPrazoRecon as ExecutorTenant, crypto, concessoes);
      await expect(comPrazoRecon.registrarPendencia(usuario, outroDaCarteira, { ...pedidoReconfirmacao, chaveIdempotencia: chaveBarreiraRecon.toUpperCase() }))
        .rejects.toMatchObject({ status: 409, message: 'Operação concorrente. Tente novamente.' });
    } finally { liberarRecon(); await detentorRecon; }
    const vencedorRecon = await reconfirmar.registrarPendencia(usuario, dados.pacienteId, { ...pedidoReconfirmacao, chaveIdempotencia: chaveBarreiraRecon }) as { id: string };
    await expect(reconfirmar.registrarPendencia(usuario, outroDaCarteira, { ...pedidoReconfirmacao, chaveIdempotencia: chaveBarreiraRecon.toUpperCase() }))
      .rejects.toMatchObject({ status: 409 });
    expect((await cliente.query('select count(*)::int n from reconfirmacoes_restricoes where tenant_id=$1 and atestado_por_usuario_id=$2 and chave_idempotencia=$3',
      [tenantP2, dados.usuarioId, chaveBarreiraRecon])).rows).toEqual([{ n: 1 }]);
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.reconfirmacao_pendencia'", [vencedorRecon.id])).rows).toHaveLength(1);
    const outraAvaliacao = await cliente.query<{ id: string }>(`insert into avaliacoes_restricoes_pacientes
      (tenant_id,paciente_id,situacao) values ($1,$2,'nao_informado') returning id`, [tenantP2, outroDaCarteira]);
    await cliente.query(`insert into avaliacoes_restricoes_revisoes
      (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id)
      values ($1,$2,$3,1,'nao_informado',$4)`, [tenantP2, outroDaCarteira, outraAvaliacao.rows[0].id, dados.usuarioId]);
    const chaveDuasChamadas = randomUUID();
    let avisarDuas!: () => void;
    let chegaram = 0;
    const duasNoLock = new Promise<void>(resolve => { avisarDuas = resolve; });
    let operacoes: Promise<PromiseSettledResult<unknown>[]> | undefined;
    let prazoDuas: ReturnType<typeof setTimeout> | undefined;
    await cliente.query('begin');
    try {
      // O cliente pg é uma conexão separada: o pool TypeORM da prova tem só duas.
      await cliente.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`reconfirmacao:${tenantP2}:${dados.usuarioId}:${chaveDuasChamadas}`]);
      const executorObservado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
        executorTenant!.executar(t, async g => {
          await g.query("set local lock_timeout = '5s'");
          const original = g.query.bind(g);
          const spy = jest.spyOn(g, 'query').mockImplementation(async (...args) => {
            if (String(args[0]).includes('pg_advisory_xact_lock') && ++chegaram === 2) avisarDuas();
            return original(...args);
          });
          try { return await fn(g); } finally { spy.mockRestore(); }
        }) };
      const observado = new ServicoReconfirmacaoRestricao(executorObservado as ExecutorTenant, crypto, concessoes);
      const primeira = observado.registrarPendencia(usuario, dados.pacienteId, { ...pedidoReconfirmacao, chaveIdempotencia: chaveDuasChamadas });
      const segunda = observado.registrarPendencia(usuario, outroDaCarteira, { ...pedidoReconfirmacao, avaliacaoId: outraAvaliacao.rows[0].id,
        revisaoAvaliacao: 1, chaveIdempotencia: chaveDuasChamadas.toUpperCase() });
      operacoes = Promise.allSettled([primeira, segunda]);
      const prazo = new Promise<never>((_resolve, rejeitar) => { prazoDuas = setTimeout(() => rejeitar(new Error('Duas operações não chegaram à barreira.')), 10_000); });
      await Promise.race([duasNoLock, primeira.then(() => { throw new Error('Primeira operação não aguardou.'); }),
        segunda.then(() => { throw new Error('Segunda operação não aguardou.'); }), prazo]);
    } finally {
      if (prazoDuas) clearTimeout(prazoDuas);
      await cliente.query('commit');
      if (operacoes) await operacoes;
    }
    const resultadosDuas = await operacoes!;
    const sucessoDuas = resultadosDuas.filter((r): r is PromiseFulfilledResult<unknown> => r.status === 'fulfilled');
    const falhaDuas = resultadosDuas.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(sucessoDuas).toHaveLength(1); expect(falhaDuas).toHaveLength(1);
    expect(falhaDuas[0].reason).toMatchObject({ status: 409 });
    const sucessoDuasId = (sucessoDuas[0].value as { id: string }).id;
    expect((await cliente.query('select count(*)::int n from reconfirmacoes_restricoes where tenant_id=$1 and atestado_por_usuario_id=$2 and chave_idempotencia=$3',
      [tenantP2, dados.usuarioId, chaveDuasChamadas])).rows).toEqual([{ n: 1 }]);
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.reconfirmacao_pendencia'", [sucessoDuasId])).rows).toHaveLength(1);
    let chamadasAuditoriaFalha = 0;
    const executorAuditoriaFalha = { executar: <T>(tenantId: string, fn: (g: EntityManager) => Promise<T>) =>
      executorTenant!.executar(tenantId, async g => {
        const repoAuditoria = g.getRepository(UserActionLogOrm);
        const spy = jest.spyOn(repoAuditoria, 'save').mockImplementation((async () => {
          chamadasAuditoriaFalha += 1; throw new Error('auditoria sintética indisponível');
        }) as typeof repoAuditoria.save);
        try { return await fn(g); } finally { spy.mockRestore(); }
      }) };
    const falhaReconfirmacao = new ServicoReconfirmacaoRestricao(executorAuditoriaFalha as ExecutorTenant, crypto, concessoes);
    const pacienteFalhaInicial = randomUUID();
    await cliente.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
      [pacienteFalhaInicial, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
    const auditoriasIniciaisAntes = await cliente.query("select count(*)::int n from user_action_logs where tenant_id=$1 and usuario_id=$2 and acao='restricoes.avaliacao_iniciada'", [tenantP2, dados.usuarioId]);
    await expect(falhaReconfirmacao.garantirAvaliacaoInicial(usuario, pacienteFalhaInicial))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect(chamadasAuditoriaFalha).toBe(1);
    expect((await cliente.query('select id from avaliacoes_restricoes_pacientes where tenant_id=$1 and paciente_id=$2', [tenantP2, pacienteFalhaInicial])).rows).toEqual([]);
    expect((await cliente.query('select id from avaliacoes_restricoes_revisoes where tenant_id=$1 and paciente_id=$2', [tenantP2, pacienteFalhaInicial])).rows).toEqual([]);
    expect((await cliente.query("select count(*)::int n from user_action_logs where tenant_id=$1 and usuario_id=$2 and acao='restricoes.avaliacao_iniciada'", [tenantP2, dados.usuarioId])).rows).toEqual(auditoriasIniciaisAntes.rows);
    const inicialRecuperada = await reconfirmar.garantirAvaliacaoInicial(usuario, pacienteFalhaInicial) as { id: string; revisao: number; situacao: string };
    expect(inicialRecuperada).toEqual({ id: expect.any(String), revisao: 1, situacao: 'nao_informado' });
    expect((await cliente.query('select numero,situacao from avaliacoes_restricoes_revisoes where avaliacao_id=$1', [inicialRecuperada.id])).rows)
      .toEqual([{ numero: 1, situacao: 'nao_informado' }]);
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.avaliacao_iniciada'", [inicialRecuperada.id])).rows).toHaveLength(1);
    const chaveFalhaIndividual = randomUUID();
    await expect(falhaReconfirmacao.registrarSemAlteracaoIndividual(usuario, dados.pacienteId,
      { ...pedidoIndividual, chaveIdempotencia: chaveFalhaIndividual })).rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect(chamadasAuditoriaFalha).toBe(2);
    expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chaveFalhaIndividual])).rows).toEqual([]);
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacao.rows[0].id])).rows).toEqual(avaliada.rows);
    expect((await cliente.query('select revisao,conteudo_criptografado from restricoes_pacientes where id=$1', [restricaoId])).rows).toEqual(persistida.rows);
    const chaveFalhaReconfirmacao = randomUUID();
    await expect(falhaReconfirmacao.registrarPendencia(usuario, dados.pacienteId, { ...pedidoReconfirmacao, chaveIdempotencia: chaveFalhaReconfirmacao }))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chaveFalhaReconfirmacao])).rows).toEqual([]);
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacao.rows[0].id])).rows).toEqual(avaliada.rows);
    const chaveFalhaCifra = randomUUID();
    const cifraFalha = jest.spyOn(crypto, 'criptografar').mockImplementation(() => { throw new Error('cifra sintética indisponível'); });
    try {
      await expect(reconfirmar.registrarPendencia(usuario, dados.pacienteId, { ...pedidoReconfirmacao, chaveIdempotencia: chaveFalhaCifra }))
        .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    } finally { cifraFalha.mockRestore(); }
    expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chaveFalhaCifra])).rows).toEqual([]);
    const idRollback = randomUUID();
    const pacienteRollback = randomUUID();
    await cliente.query(`insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado)
      values ($1,$2,$3,$4)`, [pacienteRollback, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
    const avaliacaoRollback = await cliente.query<{ id: string }>(`insert into avaliacoes_restricoes_pacientes
      (tenant_id,paciente_id,situacao,confirmado_por_usuario_id,confirmado_em,vence_em)
      values ($1,$2,'sem_restricoes_confirmadas',$3,now(),now() + interval '10 days') returning id`,
      [tenantP2, pacienteRollback, dados.usuarioId]);
    await cliente.query(`insert into avaliacoes_restricoes_revisoes
      (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
      select tenant_id,paciente_id,id,revisao,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`,
      [avaliacaoRollback.rows[0].id, dados.usuarioId]);
    const antesRollback = await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacaoRollback.rows[0].id]);
    const cifraRollback = cifrarConteudoRestricao(crypto, conteudo,
      { ...vinculo, pacienteId: pacienteRollback, restricaoId: idRollback, finalidade: 'restricao' });
    await cliente.query(`insert into restricoes_pacientes
      (id, tenant_id, paciente_id, autor_usuario_id, chave_criacao, origem, conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional',$6)`,
      [idRollback, tenantP2, pacienteRollback, dados.usuarioId, randomUUID(), cifraRollback]);
    await cliente.query(`insert into restricoes_pacientes_revisoes
      (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
      values ($1,$2,$3,1,'criacao',$4,$5)`, [tenantP2, pacienteRollback, idRollback, dados.usuarioId,
      cifrarConteudoRestricao(crypto, conteudo, { ...vinculo, pacienteId: pacienteRollback, restricaoId: idRollback, finalidade: 'revisao_restricao' })]);
    let auditoriasObservadas = 0;
    const executorFalho = { executar: <T>(tenantId: string, fn: (g: EntityManager) => Promise<T>) =>
      executorTenant!.executar(tenantId, async g => {
        const original = g.getRepository.bind(g);
        let auditorias = 0;
        auditoriasObservadas = 0;
        let preparado = false;
        const spy = jest.spyOn(g, 'getRepository').mockImplementation(((entidade: unknown) => {
          const repo = original(entidade as never);
          if (entidade === UserActionLogOrm && !preparado) {
            preparado = true;
            const salvar = repo.save.bind(repo);
            jest.spyOn(repo, 'save').mockImplementation((async (valor: never) => {
              auditorias += 1;
              auditoriasObservadas = auditorias;
              if (auditorias === 2) throw new Error('auditoria sintética indisponível');
              return salvar(valor);
            }) as typeof repo.save);
          }
          return repo;
        }) as typeof g.getRepository);
        try { return await fn(g); } finally { spy.mockRestore(); }
      }) };
    async function prepararRejeicao() {
      const paciente = randomUUID();
      await cliente!.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
        [paciente, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
      const avaliacao = await reconfirmar.garantirAvaliacaoInicial(usuario, paciente) as { id: string };
      const restricao = await registro.registrar(usuario, paciente, { chaveCriacao: randomUUID(), conteudo }) as { id: string };
      return { paciente, avaliacaoId: avaliacao.id, restricaoId: restricao.id };
    }
    // Controlador real e serviços reais contra runtime/RLS; apenas autenticação é sintética.
    const pacienteHttp = randomUUID();
    await cliente.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
      [pacienteHttp, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id,usuario_id,permissao,concedida_por,motivo)
      values ($1,$2,'restricoes.confirmar',$3,'habilitacao_administrativa')`, [tenantP2, outro.usuarioId, dados.usuarioId]);
    const tenantHttpOutro = randomUUID();
    await cliente.query('insert into tenants(id,nome,slug) values ($1,$2,$3)', [tenantHttpOutro, 'Outro tenant HTTP sintético', `http-sintetico-${tenantHttpOutro}`]);
    await comoTenant(tenantHttpOutro);
    const usuarioHttpTenantB = randomUUID(), profissionalHttpTenantB = randomUUID();
    await cliente.query(`insert into usuarios(id,tenant_id,email_hash,email_criptografado,senha_hash,role)
      values ($1,$2,$3,$4,'senha-sintetica','Professional')`, [usuarioHttpTenantB, tenantHttpOutro, `http-sintetico-${randomUUID()}`, Buffer.from('usuario-sintetico')]);
    await cliente.query('insert into profissionais(id,tenant_id,usuario_id,nome_criptografado) values ($1,$2,$3,$4)',
      [profissionalHttpTenantB, tenantHttpOutro, usuarioHttpTenantB, Buffer.from('profissional-sintetico')]);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id,usuario_id,permissao,concedida_por,motivo)
      values ($1,$2,'restricoes.confirmar',$2,'habilitacao_administrativa')`, [tenantHttpOutro, usuarioHttpTenantB]);
    await comoTenant(tenantP2);
    const usuarioSemConcessao = randomUUID(), profissionalSemConcessao = randomUUID(), pacienteSemConcessao = randomUUID();
    await cliente.query(`insert into usuarios(id,tenant_id,email_hash,email_criptografado,senha_hash,role)
      values ($1,$2,$3,$4,'senha-sintetica','Professional')`, [usuarioSemConcessao, tenantP2, `http-sem-concessao-${randomUUID()}`, Buffer.from('usuario-sintetico')]);
    await cliente.query('insert into profissionais(id,tenant_id,usuario_id,nome_criptografado) values ($1,$2,$3,$4)',
      [profissionalSemConcessao, tenantP2, usuarioSemConcessao, Buffer.from('profissional-sintetico')]);
    await cliente.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
      [pacienteSemConcessao, tenantP2, profissionalSemConcessao, Buffer.from('paciente-sintetico')]);
    const atorOutro: UsuarioAutenticado = { tenantId: tenantP2, usuarioId: outro.usuarioId, papel: 'Professional', emailHash: '', permissoes: ['pacientes.ler', 'pacientes.gerenciar'] };
    const atorHttp: UsuarioAutenticado = { ...usuario, permissoes: ['pacientes.ler', 'pacientes.gerenciar'] };
    const atorTenantB: UsuarioAutenticado = { tenantId: tenantHttpOutro, usuarioId: usuarioHttpTenantB, papel: 'Professional', emailHash: '', permissoes: ['pacientes.ler', 'pacientes.gerenciar'] };
    const atorSemConcessao: UsuarioAutenticado = { tenantId: tenantP2, usuarioId: usuarioSemConcessao, papel: 'Professional', emailHash: '', permissoes: ['pacientes.ler', 'pacientes.gerenciar'] };
    const moduloHttp = await Test.createTestingModule({ controllers: [ControladorRestricoesClinicas], providers: [
      { provide: ServicoLeituraRestricao, useValue: new ServicoLeituraRestricao(executorTenant, crypto, concessoes) },
      { provide: ServicoConfirmacaoRestricao, useValue: confirmar }, { provide: ServicoRegistroPendenciaRestricao, useValue: registro },
      { provide: ServicoReconfirmacaoRestricao, useValue: reconfirmar }, { provide: ServicoAuditoria, useValue: { registrar: async () => undefined } },
      // P2b: flag real lida de tenant_configuracoes sob RLS.
      { provide: ServicoFeatureFlags, useValue: new ServicoFeatureFlags(executorTenant) }, GuardaFeatureFlag,
      { provide: ServicoSolicitacoesRestricao, useValue: new ServicoSolicitacoesRestricao(executorTenant, crypto, concessoes) }
    ] }).overrideGuard(GuardaJwt).useValue({ canActivate(contexto: ExecutionContext) {
      const req = contexto.switchToHttp().getRequest();
      const identidade = req.headers['x-identidade-sintetica'];
      if (!identidade) throw new UnauthorizedException();
      req.usuarioAutenticado = identidade === 'titular' ? atorHttp : identidade === 'sem-concessao' ? atorSemConcessao : identidade === 'outra-carteira' ? atorOutro :
        identidade === 'outro-tenant' ? atorTenantB : { ...atorHttp, papel: 'Patient' };
      return true;
    } }).compile();
    const appHttp = moduloHttp.createNestApplication<NestExpressApplication>({ rawBody: true, logger: false });
    appHttp.use(middlewareRestricoesClinicas); appHttp.useBodyParser('json', { limit: '100kb' }); appHttp.use(middlewareErroRestricoesClinicas);
    appHttp.useGlobalPipes(criarPipeValidacaoHttp());
    try {
      await appHttp.listen(0, '127.0.0.1');
      const baseHttp = `http://127.0.0.1:${(appHttp.getHttpServer().address() as AddressInfo).port}/pacientes/${pacienteHttp}/restricoes`;
      const chamada = (caminho: string, body: unknown, identidade = 'titular') => fetch(`${baseHttp}${caminho}`, { method: 'POST',
        headers: { 'content-type': 'application/json', 'x-identidade-sintetica': identidade }, body: JSON.stringify(body) });
      const chaveHttp = randomUUID();
      // P2b: sem a flag restricoes.clinicas no tenant, a rota responde 403 e nada é gravado.
      const auditoriasAntesFlag = await cliente.query('select count(*)::int n from user_action_logs where tenant_id=$1', [tenantP2]);
      const semFlag = await chamada('/registrar', { chaveCriacao: chaveHttp, conteudo });
      expect(semFlag.status).toBe(403);
      expect(await semFlag.json()).toEqual({ statusCode: 403, message: 'Operação não autorizada.' });
      expect((await cliente.query('select id from restricoes_pacientes where tenant_id=$1 and chave_criacao=$2', [tenantP2, chaveHttp])).rows).toEqual([]);
      expect((await cliente.query('select count(*)::int n from user_action_logs where tenant_id=$1', [tenantP2])).rows).toEqual(auditoriasAntesFlag.rows);
      for (const t of [tenantP2, tenantHttpOutro]) {
        await comoTenant(t);
        await cliente.query("insert into tenant_configuracoes (tenant_id, chave, valor) values ($1, 'feature_flags', $2::jsonb)",
          [t, JSON.stringify({ 'restricoes.clinicas': true })]);
      }
      await comoTenant(tenantP2);
      const primeiraHttp = await chamada('/registrar', { chaveCriacao: chaveHttp, conteudo });
      expect(primeiraHttp.status).toBe(200); expect(primeiraHttp.headers.get('cache-control')).toBe('private, no-store');
      const pendenciaHttp = await primeiraHttp.json() as { id: string; revisao: number; estado: string; confirmacao: string };
      expect(pendenciaHttp).toEqual({ id: expect.any(String), revisao: 1, estado: 'ativa', confirmacao: 'pendente' });
      const replayHttp = await chamada('/registrar', { chaveCriacao: chaveHttp, conteudo });
      expect(replayHttp.status).toBe(200); expect(await replayHttp.json()).toEqual(pendenciaHttp);
      expect((await cliente.query('select numero,evento from restricoes_pacientes_revisoes where restricao_id=$1', [pendenciaHttp.id])).rows)
        .toEqual([{ numero: 1, evento: 'criacao' }]);
      expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.registrar_pendencia'", [pendenciaHttp.id])).rows).toHaveLength(1);
      const outraCarteiraMesmoTitular = await fetch(`http://127.0.0.1:${(appHttp.getHttpServer().address() as AddressInfo).port}/pacientes/${outroDaCarteira}/restricoes/registrar`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-identidade-sintetica': 'titular' }, body: JSON.stringify({ chaveCriacao: chaveHttp, conteudo }) });
      expect(outraCarteiraMesmoTitular.status).toBe(409);
      expect((await cliente.query('select count(*)::int n from restricoes_pacientes where tenant_id=$1 and autor_usuario_id=$2 and chave_criacao=$3', [tenantP2, dados.usuarioId, chaveHttp])).rows).toEqual([{ n: 1 }]);
      const propriaHttp = await chamada('/consultar', { restricaoId: pendenciaHttp.id });
      expect(propriaHttp.status).toBe(200); expect(await propriaHttp.json()).toEqual({ ...pendenciaHttp, origem: 'profissional', conteudo });
      const ausenteHttp = await chamada('/consultar', { restricaoId: randomUUID() });
      expect(ausenteHttp.status).toBe(403); const respostaNegada = await ausenteHttp.json();
      for (const identidade of ['outra-carteira', 'outro-tenant', 'patient']) {
        const negada = await chamada('/consultar', { restricaoId: pendenciaHttp.id }, identidade);
        expect(negada.status).toBe(403); expect(negada.headers.get('cache-control')).toBe('private, no-store');
        expect(await negada.json()).toEqual(respostaNegada);
      }
      const inicialHttp = await chamada('/avaliacao/inicial', {});
      expect(inicialHttp.status).toBe(200);
      const avaliacaoHttp = await inicialHttp.json() as { id: string; revisao: number; situacao: string };
      expect(avaliacaoHttp).toEqual({ id: expect.any(String), revisao: 1, situacao: 'nao_informado' });
      const atestacaoHttp = { avaliacaoId: avaliacaoHttp.id, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true, resultado: 'pendencia_mantida' };
      const primeiraAtestacao = await chamada('/reconfirmar', atestacaoHttp); expect(primeiraAtestacao.status).toBe(200);
      const ack = await primeiraAtestacao.json() as { id: string; resultado: string }; expect(ack).toEqual({ id: expect.any(String), resultado: 'pendencia_mantida' });
      const repeticaoAtestacao = await chamada('/reconfirmar', atestacaoHttp); expect(repeticaoAtestacao.status).toBe(200); expect(await repeticaoAtestacao.json()).toEqual(ack);
      expect((await cliente.query('select count(*)::int n from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, atestacaoHttp.chaveIdempotencia])).rows).toEqual([{ n: 1 }]);
      expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.reconfirmacao_pendencia'", [ack.id])).rows).toHaveLength(1);
      const confirmadaHttp = await chamada(`/${pendenciaHttp.id}/confirmar`, { revisao: 1 });
      expect(confirmadaHttp.status).toBe(200); expect(await confirmadaHttp.json()).toEqual({ id: pendenciaHttp.id, revisao: 2, confirmacao: 'confirmada' });
      expect((await chamada(`/${pendenciaHttp.id}/confirmar`, { revisao: 1 })).status).toBe(409);
      const replayConfirmado = await chamada('/registrar', { chaveCriacao: chaveHttp, conteudo });
      expect(replayConfirmado.status).toBe(200); expect(await replayConfirmado.json()).toEqual({ id: pendenciaHttp.id, revisao: 2, estado: 'ativa', confirmacao: 'confirmada' });
      expect((await chamada('/reconfirmar', { ...atestacaoHttp, chaveIdempotencia: randomUUID(), resultado: 'sem_restricoes_declaradas', confirmacaoExplicitaAusencia: true })).status).toBe(409);
      const reavaliadaHttp = await chamada(`/${pendenciaHttp.id}/reavaliar`, { revisao: 2, destino: 'em_reavaliacao' });
      expect(reavaliadaHttp.status).toBe(200); expect(await reavaliadaHttp.json()).toEqual({ id: pendenciaHttp.id, revisao: 3, estado: 'em_reavaliacao' });
      const inativadaHttp = await chamada(`/${pendenciaHttp.id}/inativar`, { revisao: 3, motivo: 'outro', justificativa: 'Justificativa sintética', confirmacaoEmDoisPassos: true });
      expect(inativadaHttp.status).toBe(200); expect(await inativadaHttp.json()).toEqual({ id: pendenciaHttp.id, revisao: 4, estado: 'inativa' });
      const baseSemConcessao = `http://127.0.0.1:${(appHttp.getHttpServer().address() as AddressInfo).port}/pacientes/${pacienteSemConcessao}/restricoes`;
      const registrarSemConcessao = await fetch(`${baseSemConcessao}/registrar`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-identidade-sintetica': 'sem-concessao' },
        body: JSON.stringify({ chaveCriacao: randomUUID(), conteudo }) });
      expect(registrarSemConcessao.status).toBe(200);
      const criadaSemConcessao = await registrarSemConcessao.json() as { id: string };
      const negarConfirmacao = await fetch(`${baseSemConcessao}/${criadaSemConcessao.id}/confirmar`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-identidade-sintetica': 'sem-concessao' }, body: JSON.stringify({ revisao: 1 }) });
      expect(negarConfirmacao.status).toBe(403); expect((await cliente.query('select confirmacao,revisao from restricoes_pacientes where id=$1', [criadaSemConcessao.id])).rows).toEqual([{ confirmacao: 'pendente', revisao: 1 }]);
    } finally { await appHttp.close(); }
    const casoLeitura = await prepararRejeicao();
    const leitura = new ServicoLeituraRestricao(executorTenant, crypto, concessoes);
    const projetada = await leitura.consultar(usuario, casoLeitura.paciente, casoLeitura.restricaoId);
    expect(projetada).toEqual({ id: casoLeitura.restricaoId, revisao: 1, origem: 'profissional', estado: 'ativa', confirmacao: 'pendente', conteudo });
    expect(JSON.stringify(projetada)).not.toMatch(/conteudoCriptografado|chaveCriacao|tenantId|pacienteId/);
    await expect(leitura.consultar(usuario, casoLeitura.paciente, randomUUID())).rejects.toMatchObject({ status: 403, message: 'Operação não autorizada.' });
    await expect(leitura.consultar(usuario, outroDaCarteira, casoLeitura.restricaoId)).rejects.toMatchObject({ status: 403, message: 'Operação não autorizada.' });
    await expect(leitura.consultar(usuario, outro.pacienteId, casoLeitura.restricaoId)).rejects.toMatchObject({ status: 403, message: 'Operação não autorizada.' });
    await expect(leitura.consultar(usuario, pacienteIdTenantB, casoLeitura.restricaoId)).rejects.toMatchObject({ status: 403, message: 'Operação não autorizada.' });
    const auditoriasLeitura = await cliente.query("select acao,metadados from user_action_logs where recurso_id=$1 and acao='restricoes.consultar'", [casoLeitura.restricaoId]);
    expect(auditoriasLeitura.rows).toEqual([{ acao: 'restricoes.consultar', metadados: {} }]);
    await expect(new ServicoLeituraRestricao(executorAuditoriaFalha as ExecutorTenant, crypto, concessoes).consultar(usuario, casoLeitura.paciente, casoLeitura.restricaoId))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect((await cliente.query("select acao,metadados from user_action_logs where recurso_id=$1 and acao='restricoes.consultar'", [casoLeitura.restricaoId])).rows).toEqual(auditoriasLeitura.rows);
    for (const isolamento of ['REPEATABLE READ', 'SERIALIZABLE'] as const) {
      const isolado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => fonteDadosRuntime!.transaction(isolamento, async g => {
        await g.query("select set_config('app.tenant_id', $1, true)", [t]); return fn(g);
      }) };
      await expect(new ServicoLeituraRestricao(isolado as ExecutorTenant, crypto, concessoes).consultar(usuario, casoLeitura.paciente, casoLeitura.restricaoId)).rejects.toMatchObject({ status: 409 });
    }
    const idDivergente = randomUUID();
    const vinculoDivergente = { tenantId: tenantP2, pacienteId: casoLeitura.paciente, restricaoId: idDivergente, revisao: 1 };
    const atualDivergente = cifrarConteudoRestricao(crypto, conteudo, { ...vinculoDivergente, finalidade: 'restricao' });
    const historicoDivergente = cifrarConteudoRestricao(crypto, { ...conteudo, alvo: { tipo: 'alimento', id: 'outro-sintetico' } }, { ...vinculoDivergente, finalidade: 'revisao_restricao' });
    await cliente.query(`insert into restricoes_pacientes (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional',$6)`, [idDivergente, tenantP2, casoLeitura.paciente, dados.usuarioId, randomUUID(), atualDivergente]);
    await cliente.query(`insert into restricoes_pacientes_revisoes (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
      values ($1,$2,$3,1,'criacao',$4,$5)`, [tenantP2, casoLeitura.paciente, idDivergente, dados.usuarioId, historicoDivergente]);
    await expect(leitura.consultar(usuario, casoLeitura.paciente, idDivergente)).rejects.toMatchObject({ status: 409 });
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.consultar'", [idDivergente])).rows).toEqual([]);
    const idIlegivel = randomUUID();
    const vinculoIlegivel = { tenantId: tenantP2, pacienteId: casoLeitura.paciente, restricaoId: idIlegivel, revisao: 1 };
    const cifraIlegivel = cifrarConteudoRestricao(crypto, conteudo, { ...vinculoIlegivel, finalidade: 'restricao' });
    cifraIlegivel[cifraIlegivel.length - 1] ^= 1;
    const historicoIlegivel = cifrarConteudoRestricao(crypto, conteudo, { ...vinculoIlegivel, finalidade: 'revisao_restricao' });
    await cliente.query(`insert into restricoes_pacientes (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional',$6)`, [idIlegivel, tenantP2, casoLeitura.paciente, dados.usuarioId, randomUUID(), cifraIlegivel]);
    await cliente.query(`insert into restricoes_pacientes_revisoes (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
      values ($1,$2,$3,1,'criacao',$4,$5)`, [tenantP2, casoLeitura.paciente, idIlegivel, dados.usuarioId, historicoIlegivel]);
    await expect(leitura.consultar(usuario, casoLeitura.paciente, idIlegivel)).rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.consultar'", [idIlegivel])).rows).toEqual([]);
    const idContraditorio = randomUUID();
    const vinculoContraditorio = { tenantId: tenantP2, pacienteId: casoLeitura.paciente, restricaoId: idContraditorio, revisao: 1 };
    const atualContraditoria = cifrarConteudoRestricao(crypto, conteudo, { ...vinculoContraditorio, finalidade: 'restricao' });
    const historicoContraditorio = cifrarConteudoRestricao(crypto, conteudo, { ...vinculoContraditorio, finalidade: 'revisao_restricao' });
    await cliente.query(`insert into restricoes_pacientes (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,estado,confirmacao,confirmado_por_usuario_id,confirmado_em,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','inativa','confirmada',$4,now(),$6)`, [idContraditorio, tenantP2, casoLeitura.paciente, dados.usuarioId, randomUUID(), atualContraditoria]);
    await cliente.query(`insert into restricoes_pacientes_revisoes (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
      values ($1,$2,$3,1,'criacao',$4,$5)`, [tenantP2, casoLeitura.paciente, idContraditorio, dados.usuarioId, historicoContraditorio]);
    await expect(leitura.consultar(usuario, casoLeitura.paciente, idContraditorio)).rejects.toMatchObject({ status: 409 });
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.consultar'", [idContraditorio])).rows).toEqual([]);
    async function provarCorridaLeitura(primeiro: 'ler' | 'inativar') {
      const caso = await prepararRejeicao();
      await confirmar.confirmar(usuario, caso.paciente, caso.restricaoId, 1);
      let liberar!: () => void, avisarEscritor!: (pid: number) => void, avisarObservado!: (pid: number) => void;
      const espera = new Promise<void>(resolve => { liberar = resolve; });
      const escritorPronto = new Promise<number>(resolve => { avisarEscritor = resolve; });
      const observadoPronto = new Promise<number>(resolve => { avisarObservado = resolve; });
      const segurado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'"); const pid = await g.query('select pg_backend_pid()::int as pid');
        const resposta = await fn(g); avisarEscritor(pid[0].pid as number); await espera; return resposta;
      }) };
      const observado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'"); await g.query("set local lock_timeout = '10s'");
        const pid = await g.query('select pg_backend_pid()::int as pid'); avisarObservado(pid[0].pid as number); return fn(g);
      }) };
      const executar = (tipo: 'ler' | 'inativar', executor: ExecutorTenant) => tipo === 'ler'
        ? new ServicoLeituraRestricao(executor, crypto, concessoes).consultar(usuario, caso.paciente, caso.restricaoId)
        : new ServicoConfirmacaoRestricao(executor, crypto, concessoes).inativar(usuario, caso.paciente, caso.restricaoId, 2,
          { motivo: 'outro', justificativa: 'Justificativa sintética', confirmacaoEmDoisPassos: true });
      const primeira = executar(primeiro, segurado as ExecutorTenant);
      let segundaResultado: Promise<PromiseSettledResult<unknown>[]> | undefined, respostaPrimeira: unknown;
      try {
        const pidEscritor = await limitarEsperaInicial(Promise.race([escritorPronto, primeira.then(() => { throw new Error('Escritor encerrou cedo.'); })]));
        const segunda = executar(primeiro === 'ler' ? 'inativar' : 'ler', observado as ExecutorTenant);
        segundaResultado = Promise.allSettled([segunda]);
        const pid = await limitarEsperaInicial(Promise.race([observadoPronto, segunda.then(() => { throw new Error('Operação encerrou cedo.'); })]));
        await esperarBloqueioReal(pid, pidEscritor);
      } finally {
        liberar();
        const encerradas = await Promise.allSettled([limitarEsperaInicial(primeira), ...(segundaResultado ? [limitarEsperaInicial(segundaResultado)] : [])]);
        for (const encerrada of encerradas) if (encerrada.status === 'rejected') throw encerrada.reason;
        if (encerradas[0].status === 'fulfilled') respostaPrimeira = encerradas[0].value;
      }
      const [segunda] = await segundaResultado!;
      expect(segunda.status).toBe('fulfilled');
      if (segunda.status !== 'fulfilled') throw new Error('Operação serializada deveria concluir.');
      const respostaLeitura = primeiro === 'ler' ? respostaPrimeira : segunda.value;
      expect(respostaLeitura).toEqual({ id: caso.restricaoId, revisao: primeiro === 'ler' ? 2 : 3, origem: 'profissional',
        estado: primeiro === 'ler' ? 'ativa' : 'inativa', confirmacao: 'confirmada', conteudo });
      expect((await cliente!.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.consultar'", [caso.restricaoId])).rows).toHaveLength(1);
      expect((await cliente!.query('select estado,revisao from restricoes_pacientes where id=$1', [caso.restricaoId])).rows).toEqual([{ estado: 'inativa', revisao: 3 }]);
    }
    await provarCorridaLeitura('ler');
    await provarCorridaLeitura('inativar');
    const casoReavaliacao = await prepararRejeicao();
    await confirmar.confirmar(usuario, casoReavaliacao.paciente, casoReavaliacao.restricaoId, 1);
    for (const pacienteAlheio of [outro.pacienteId, pacienteIdTenantB]) {
      await expect(confirmar.alterarReavaliacao(usuario, pacienteAlheio, casoReavaliacao.restricaoId, 2, 'em_reavaliacao')).rejects.toMatchObject({ status: 403 });
    }
    for (const isolamento of ['REPEATABLE READ', 'SERIALIZABLE'] as const) {
      const isolado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => fonteDadosRuntime!.transaction(isolamento, async g => {
        await g.query("select set_config('app.tenant_id', $1, true)", [t]); return fn(g);
      }) };
      await expect(new ServicoConfirmacaoRestricao(isolado as ExecutorTenant, crypto, concessoes)
        .alterarReavaliacao(usuario, casoReavaliacao.paciente, casoReavaliacao.restricaoId, 2, 'em_reavaliacao')).rejects.toMatchObject({ status: 409 });
    }
    const antesReavaliacao = await cliente.query('select estado,revisao,conteudo_criptografado from restricoes_pacientes where id=$1', [casoReavaliacao.restricaoId]);
    await expect(new ServicoConfirmacaoRestricao(executorAuditoriaFalha as ExecutorTenant, crypto, concessoes)
      .alterarReavaliacao(usuario, casoReavaliacao.paciente, casoReavaliacao.restricaoId, 2, 'em_reavaliacao'))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect((await cliente.query('select estado,revisao,conteudo_criptografado from restricoes_pacientes where id=$1', [casoReavaliacao.restricaoId])).rows).toEqual(antesReavaliacao.rows);
    expect((await cliente.query('select numero from restricoes_pacientes_revisoes where restricao_id=$1 order by numero', [casoReavaliacao.restricaoId])).rows).toEqual([{ numero: 1 }, { numero: 2 }]);
    await expect(confirmar.alterarReavaliacao(usuario, casoReavaliacao.paciente, casoReavaliacao.restricaoId, 2, 'em_reavaliacao'))
      .resolves.toEqual({ id: casoReavaliacao.restricaoId, revisao: 3, estado: 'em_reavaliacao' });
    await expect(confirmar.alterarReavaliacao(usuario, casoReavaliacao.paciente, casoReavaliacao.restricaoId, 2, 'em_reavaliacao')).rejects.toMatchObject({ status: 409 });
    const registroReavaliado = await cliente.query('select estado,confirmacao,revisao,conteudo_criptografado from restricoes_pacientes where id=$1', [casoReavaliacao.restricaoId]);
    expect(registroReavaliado.rows[0]).toMatchObject({ estado: 'em_reavaliacao', confirmacao: 'confirmada', revisao: 3 });
    const baseReavaliacao = { tenantId: tenantP2, pacienteId: casoReavaliacao.paciente, restricaoId: casoReavaliacao.restricaoId, revisao: 3 };
    expect(decifrarConteudoRestricao(crypto, registroReavaliado.rows[0].conteudo_criptografado, { ...baseReavaliacao, finalidade: 'restricao' })).toEqual(conteudo);
    const revisaoReavaliada = await cliente.query("select conteudo_criptografado from restricoes_pacientes_revisoes where restricao_id=$1 and numero=3 and evento='reavaliacao'", [casoReavaliacao.restricaoId]);
    expect(revisaoReavaliada.rows).toHaveLength(1);
    expect(decifrarConteudoRestricao(crypto, revisaoReavaliada.rows[0].conteudo_criptografado, { ...baseReavaliacao, finalidade: 'revisao_restricao' })).toEqual(conteudo);
    await expect(confirmar.alterarReavaliacao(usuario, casoReavaliacao.paciente, casoReavaliacao.restricaoId, 3, 'ativa'))
      .resolves.toEqual({ id: casoReavaliacao.restricaoId, revisao: 4, estado: 'ativa' });
    expect((await cliente.query('select numero,evento from restricoes_pacientes_revisoes where restricao_id=$1 order by numero', [casoReavaliacao.restricaoId])).rows)
      .toEqual([{ numero: 1, evento: 'criacao' }, { numero: 2, evento: 'confirmacao' }, { numero: 3, evento: 'reavaliacao' }, { numero: 4, evento: 'reativacao' }]);
    expect((await cliente.query("select acao from user_action_logs where recurso_id=$1 and acao in ('restricoes.reavaliar','restricoes.reativar') order by acao", [casoReavaliacao.restricaoId])).rows)
      .toEqual([{ acao: 'restricoes.reativar' }, { acao: 'restricoes.reavaliar' }]);
    async function provarCorridaReavaliacao(primeiro: 'reavaliar' | 'inativar') {
      const caso = await prepararRejeicao();
      await confirmar.confirmar(usuario, caso.paciente, caso.restricaoId, 1);
      let liberar!: () => void, avisarEscritor!: (pid: number) => void, avisarObservado!: (pid: number) => void;
      const espera = new Promise<void>(resolve => { liberar = resolve; });
      const escritorPronto = new Promise<number>(resolve => { avisarEscritor = resolve; });
      const observadoPronto = new Promise<number>(resolve => { avisarObservado = resolve; });
      const segurado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'"); const pid = await g.query('select pg_backend_pid()::int as pid');
        const resposta = await fn(g); avisarEscritor(pid[0].pid as number); await espera; return resposta;
      }) };
      const observado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'"); await g.query("set local lock_timeout = '10s'");
        const pid = await g.query('select pg_backend_pid()::int as pid'); avisarObservado(pid[0].pid as number); return fn(g);
      }) };
      const executar = (tipo: 'reavaliar' | 'inativar', executor: ExecutorTenant) => {
        const servico = new ServicoConfirmacaoRestricao(executor, crypto, concessoes);
        return tipo === 'reavaliar' ? servico.alterarReavaliacao(usuario, caso.paciente, caso.restricaoId, 2, 'em_reavaliacao')
          : servico.inativar(usuario, caso.paciente, caso.restricaoId, 2, { motivo: 'outro', justificativa: 'Justificativa sintética', confirmacaoEmDoisPassos: true });
      };
      const primeira = executar(primeiro, segurado as ExecutorTenant);
      let resultadoSegundo: Promise<PromiseSettledResult<unknown>[]> | undefined;
      try {
        const pidEscritor = await limitarEsperaInicial(Promise.race([escritorPronto, primeira.then(() => { throw new Error('Escritor encerrou cedo.'); })]));
        const segunda = executar(primeiro === 'reavaliar' ? 'inativar' : 'reavaliar', observado as ExecutorTenant);
        resultadoSegundo = Promise.allSettled([segunda]);
        const pid = await limitarEsperaInicial(Promise.race([observadoPronto, segunda.then(() => { throw new Error('Operação encerrou cedo.'); })]));
        await esperarBloqueioReal(pid, pidEscritor);
      } finally {
        liberar();
        const encerradas = await Promise.allSettled([limitarEsperaInicial(primeira), ...(resultadoSegundo ? [limitarEsperaInicial(resultadoSegundo)] : [])]);
        for (const encerrada of encerradas) if (encerrada.status === 'rejected') throw encerrada.reason;
      }
      const [segunda] = await resultadoSegundo!;
      expect(segunda.status).toBe('rejected');
      if (segunda.status !== 'rejected') throw new Error('Transição concorrente deveria falhar.');
      expect(segunda.reason).toMatchObject({ status: 409 });
      expect((await cliente!.query('select estado,revisao from restricoes_pacientes where id=$1', [caso.restricaoId])).rows)
        .toEqual([{ estado: primeiro === 'reavaliar' ? 'em_reavaliacao' : 'inativa', revisao: 3 }]);
    }
    await provarCorridaReavaliacao('reavaliar');
    await provarCorridaReavaliacao('inativar');
    async function provarCorridaReavaliacaoReconfirmacao(primeiro: 'reavaliar' | 'reconfirmar', resultado: 'sem_alteracao' | 'pendencia_mantida' | 'alteracao_informada', avaliacaoConfirmada: boolean) {
      const caso = await prepararRejeicao();
      await confirmar.confirmar(usuario, caso.paciente, caso.restricaoId, 1);
      if (avaliacaoConfirmada) {
        await cliente!.query(`update avaliacoes_restricoes_pacientes set situacao='restricoes_registradas',revisao=2,
          confirmado_por_usuario_id=$2,confirmado_em=now(),vence_em=now()+interval '10 days' where id=$1`, [caso.avaliacaoId, dados.usuarioId]);
        await cliente!.query(`insert into avaliacoes_restricoes_revisoes (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
          select tenant_id,paciente_id,id,2,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`, [caso.avaliacaoId, dados.usuarioId]);
      }
      const revisaoAvaliacao = avaliacaoConfirmada ? 2 : 1;
      const pedido = { avaliacaoId: caso.avaliacaoId, revisaoAvaliacao, restricaoId: caso.restricaoId, revisaoRestricao: 2,
        chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true };
      let liberar!: () => void, avisarEscritor!: (pid: number) => void, avisarObservado!: (pid: number) => void;
      const espera = new Promise<void>(resolve => { liberar = resolve; });
      const escritorPronto = new Promise<number>(resolve => { avisarEscritor = resolve; });
      const observadoPronto = new Promise<number>(resolve => { avisarObservado = resolve; });
      const segurado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'"); const pid = await g.query('select pg_backend_pid()::int as pid');
        const resposta = await fn(g); avisarEscritor(pid[0].pid as number); await espera; return resposta;
      }) };
      const observado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'"); await g.query("set local lock_timeout = '10s'");
        const pid = await g.query('select pg_backend_pid()::int as pid'); avisarObservado(pid[0].pid as number); return fn(g);
      }) };
      const executar = (tipo: 'reavaliar' | 'reconfirmar', executor: ExecutorTenant) => {
        if (tipo === 'reavaliar') return new ServicoConfirmacaoRestricao(executor, crypto, concessoes)
          .alterarReavaliacao(usuario, caso.paciente, caso.restricaoId, 2, 'em_reavaliacao');
        const servico = new ServicoReconfirmacaoRestricao(executor, crypto, concessoes);
        return resultado === 'sem_alteracao' ? servico.registrarSemAlteracaoIndividual(usuario, caso.paciente, pedido)
          : resultado === 'pendencia_mantida' ? servico.registrarPendenciaIndividual(usuario, caso.paciente, pedido)
            : servico.registrarAlteracaoInformadaIndividual(usuario, caso.paciente, pedido);
      };
      const primeira = executar(primeiro, segurado as ExecutorTenant);
      let resultadoSegundo: Promise<PromiseSettledResult<unknown>[]> | undefined;
      let respostaPrimeiro: unknown;
      try {
        const pidEscritor = await limitarEsperaInicial(Promise.race([escritorPronto, primeira.then(() => { throw new Error('Escritor encerrou cedo.'); })]));
        const segunda = executar(primeiro === 'reavaliar' ? 'reconfirmar' : 'reavaliar', observado as ExecutorTenant);
        resultadoSegundo = Promise.allSettled([segunda]);
        const pid = await limitarEsperaInicial(Promise.race([observadoPronto, segunda.then(() => { throw new Error('Operação encerrou cedo.'); })]));
        await esperarBloqueioReal(pid, pidEscritor);
      } finally {
        liberar();
        const encerradas = await Promise.allSettled([limitarEsperaInicial(primeira), ...(resultadoSegundo ? [limitarEsperaInicial(resultadoSegundo)] : [])]);
        for (const encerrada of encerradas) if (encerrada.status === 'rejected') throw encerrada.reason;
        if (encerradas[0].status === 'fulfilled') respostaPrimeiro = encerradas[0].value;
      }
      const [segunda] = await resultadoSegundo!;
      if (primeiro === 'reavaliar') {
        expect(segunda.status).toBe('rejected');
        if (segunda.status !== 'rejected') throw new Error('Reconfirmação obsoleta deveria falhar.');
        expect(segunda.reason).toMatchObject({ status: 409 });
        expect((await cliente!.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, pedido.chaveIdempotencia])).rows).toEqual([]);
      } else {
        expect(segunda.status).toBe('fulfilled');
        const ack = respostaPrimeiro as { id: string; resultado: string; escopo: string; revisaoAvaliacao: number; revisaoRestricao: number };
        expect(ack).toEqual({ id: expect.any(String), resultado, escopo: 'restricao_individual', revisaoAvaliacao, revisaoRestricao: 2 });
        await expect(executar('reconfirmar', executorTenant!)).resolves.toEqual(ack);
        expect((await cliente!.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.reconfirmacao_individual'", [ack.id])).rows).toHaveLength(1);
      }
      expect((await cliente!.query('select estado,confirmacao,revisao from restricoes_pacientes where id=$1', [caso.restricaoId])).rows)
        .toEqual([{ estado: 'em_reavaliacao', confirmacao: 'confirmada', revisao: 3 }]);
      const invalidada = avaliacaoConfirmada && primeiro === 'reconfirmar' && resultado !== 'sem_alteracao';
      expect((await cliente!.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [caso.avaliacaoId])).rows)
        .toEqual([{ situacao: invalidada || !avaliacaoConfirmada ? 'nao_informado' : 'restricoes_registradas', revisao: revisaoAvaliacao + (invalidada ? 1 : 0) }]);
      const marcadores = await cliente!.query(`select confirmado_por_usuario_id is not null as autor, confirmado_em is not null as confirmado,
        vence_em is not null as vencimento from avaliacoes_restricoes_pacientes where id=$1`, [caso.avaliacaoId]);
      const confirmacaoPreservada = avaliacaoConfirmada && !invalidada;
      expect(marcadores.rows).toEqual([{ autor: confirmacaoPreservada, confirmado: confirmacaoPreservada, vencimento: confirmacaoPreservada }]);
      expect((await cliente!.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.avaliacao_invalidada'", [caso.avaliacaoId])).rows)
        .toHaveLength(invalidada ? 1 : 0);
      if (invalidada) expect((await cliente!.query('select situacao,vence_em from avaliacoes_restricoes_revisoes where avaliacao_id=$1 and numero=$2', [caso.avaliacaoId, revisaoAvaliacao + 1])).rows)
        .toEqual([{ situacao: 'nao_informado', vence_em: null }]);
    }
    for (const avaliacaoConfirmada of [false, true]) {
      for (const resultado of ['sem_alteracao', 'pendencia_mantida', 'alteracao_informada'] as const) {
        await provarCorridaReavaliacaoReconfirmacao('reavaliar', resultado, avaliacaoConfirmada);
        await provarCorridaReavaliacaoReconfirmacao('reconfirmar', resultado, avaliacaoConfirmada);
      }
    }
    const casoRejeicao = await prepararRejeicao();
    const justificativaRejeicao = { justificativa: 'Justificativa sintética' };
    await expect(confirmar.rejeitar(usuario, outro.pacienteId, casoRejeicao.restricaoId, 1, justificativaRejeicao)).rejects.toMatchObject({ status: 403 });
    await expect(confirmar.rejeitar(usuario, pacienteIdTenantB, casoRejeicao.restricaoId, 1, justificativaRejeicao)).rejects.toMatchObject({ status: 403 });
    for (const isolamento of ['REPEATABLE READ', 'SERIALIZABLE'] as const) {
      const isolado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => fonteDadosRuntime!.transaction(isolamento, async g => {
        await g.query("select set_config('app.tenant_id', $1, true)", [t]); return fn(g);
      }) };
      await expect(new ServicoConfirmacaoRestricao(isolado as ExecutorTenant, crypto, concessoes)
        .rejeitar(usuario, casoRejeicao.paciente, casoRejeicao.restricaoId, 1, justificativaRejeicao)).rejects.toMatchObject({ status: 409 });
    }
    await cliente.query(`update avaliacoes_restricoes_pacientes set situacao='sem_restricoes_confirmadas',revisao=2,
      confirmado_por_usuario_id=$2,confirmado_em=now(),vence_em=now()+interval '10 days' where id=$1`, [casoRejeicao.avaliacaoId, dados.usuarioId]);
    await cliente.query(`insert into avaliacoes_restricoes_revisoes (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
      select tenant_id,paciente_id,id,2,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`, [casoRejeicao.avaliacaoId, dados.usuarioId]);
    const estadoRejeicaoAntes = await cliente.query('select revisao,confirmacao,conteudo_criptografado from restricoes_pacientes where id=$1', [casoRejeicao.restricaoId]);
    const avaliacaoRejeicaoAntes = await cliente.query('select situacao,revisao,vence_em from avaliacoes_restricoes_pacientes where id=$1', [casoRejeicao.avaliacaoId]);
    await expect(new ServicoConfirmacaoRestricao(executorFalho as ExecutorTenant, crypto, concessoes)
      .rejeitar(usuario, casoRejeicao.paciente, casoRejeicao.restricaoId, 1, justificativaRejeicao))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect(auditoriasObservadas).toBe(2);
    expect((await cliente.query('select revisao,confirmacao,conteudo_criptografado from restricoes_pacientes where id=$1', [casoRejeicao.restricaoId])).rows).toEqual(estadoRejeicaoAntes.rows);
    expect((await cliente.query('select situacao,revisao,vence_em from avaliacoes_restricoes_pacientes where id=$1', [casoRejeicao.avaliacaoId])).rows).toEqual(avaliacaoRejeicaoAntes.rows);
    expect((await cliente.query('select numero from restricoes_pacientes_revisoes where restricao_id=$1 order by numero', [casoRejeicao.restricaoId])).rows).toEqual([{ numero: 1 }]);
    expect((await cliente.query('select numero from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [casoRejeicao.avaliacaoId])).rows).toEqual([{ numero: 1 }, { numero: 2 }]);
    await expect(confirmar.rejeitar(usuario, casoRejeicao.paciente, casoRejeicao.restricaoId, 1, justificativaRejeicao))
      .resolves.toEqual({ id: casoRejeicao.restricaoId, revisao: 2, confirmacao: 'rejeitada' });
    await expect(confirmar.rejeitar(usuario, casoRejeicao.paciente, casoRejeicao.restricaoId, 1, justificativaRejeicao)).rejects.toMatchObject({ status: 409 });
    const rejeitada = await cliente.query('select revisao,confirmacao,conteudo_criptografado from restricoes_pacientes where id=$1', [casoRejeicao.restricaoId]);
    expect(rejeitada.rows[0]).toMatchObject({ revisao: 2, confirmacao: 'rejeitada' });
    const baseRejeicao = { tenantId: tenantP2, pacienteId: casoRejeicao.paciente, restricaoId: casoRejeicao.restricaoId, revisao: 2 };
    expect(decifrarConteudoRestricao(crypto, rejeitada.rows[0].conteudo_criptografado, { ...baseRejeicao, finalidade: 'restricao' })).toEqual(conteudo);
    const historicoRejeicao = await cliente.query("select conteudo_criptografado,justificativa_criptografada from restricoes_pacientes_revisoes where restricao_id=$1 and numero=2 and evento='rejeicao'", [casoRejeicao.restricaoId]);
    expect(historicoRejeicao.rows).toHaveLength(1);
    expect(decifrarConteudoRestricao(crypto, historicoRejeicao.rows[0].conteudo_criptografado, { ...baseRejeicao, finalidade: 'revisao_restricao' })).toEqual(conteudo);
    expect(decifrarCampo(crypto, 'restricoes_pacientes_revisoes.justificativa_criptografada', historicoRejeicao.rows[0].justificativa_criptografada,
      { tenantId: tenantP2, pacienteId: casoRejeicao.paciente, registroId: casoRejeicao.restricaoId, revisao: 2 })).toBe(justificativaRejeicao.justificativa);
    expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [casoRejeicao.avaliacaoId])).rows).toEqual([{ situacao: 'nao_informado', revisao: 3 }]);
    expect((await cliente.query("select acao from user_action_logs where recurso_id=any($1::uuid[]) and acao in ('restricoes.avaliacao_invalidada','restricoes.rejeitar') order by acao", [[casoRejeicao.avaliacaoId, casoRejeicao.restricaoId]])).rows)
      .toEqual([{ acao: 'restricoes.avaliacao_invalidada' }, { acao: 'restricoes.rejeitar' }]);
    async function provarCorridaRejeicao(primeiro: 'confirmar' | 'rejeitar') {
      const caso = await prepararRejeicao();
      let liberar!: () => void, avisarEscritor!: (pid: number) => void, avisarObservado!: (pid: number) => void;
      const espera = new Promise<void>(resolve => { liberar = resolve; });
      const escritorPronto = new Promise<number>(resolve => { avisarEscritor = resolve; });
      const observadoPronto = new Promise<number>(resolve => { avisarObservado = resolve; });
      const segurado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'");
        const pid = await g.query('select pg_backend_pid()::int as pid');
        const resposta = await fn(g); avisarEscritor(pid[0].pid as number); await espera; return resposta;
      }) };
      const observado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'"); await g.query("set local lock_timeout = '10s'");
        const pid = await g.query('select pg_backend_pid()::int as pid'); avisarObservado(pid[0].pid as number); return fn(g);
      }) };
      const executar = (tipo: 'confirmar' | 'rejeitar', executor: ExecutorTenant) => {
        const servico = new ServicoConfirmacaoRestricao(executor, crypto, concessoes);
        return tipo === 'confirmar' ? servico.confirmar(usuario, caso.paciente, caso.restricaoId, 1)
          : servico.rejeitar(usuario, caso.paciente, caso.restricaoId, 1, justificativaRejeicao);
      };
      const primeira = executar(primeiro, segurado as ExecutorTenant);
      let segundaResultado: Promise<PromiseSettledResult<unknown>[]> | undefined;
      try {
        const pidEscritor = await limitarEsperaInicial(Promise.race([escritorPronto, primeira.then(() => { throw new Error('Escritor encerrou cedo.'); })]));
        const segunda = executar(primeiro === 'confirmar' ? 'rejeitar' : 'confirmar', observado as ExecutorTenant);
        segundaResultado = Promise.allSettled([segunda]);
        const pid = await limitarEsperaInicial(Promise.race([observadoPronto, segunda.then(() => { throw new Error('Operação encerrou cedo.'); })]));
        await esperarBloqueioReal(pid, pidEscritor);
      } finally {
        liberar();
        const encerradas = await Promise.allSettled([limitarEsperaInicial(primeira), ...(segundaResultado ? [limitarEsperaInicial(segundaResultado)] : [])]);
        for (const encerrada of encerradas) if (encerrada.status === 'rejected') throw encerrada.reason;
      }
      const segunda = (await segundaResultado!)[0];
      expect(segunda.status).toBe('rejected');
      if (segunda.status !== 'rejected') throw new Error('Transição concorrente deveria falhar.');
      expect(segunda.reason).toMatchObject({ status: 409 });
      expect((await cliente!.query('select confirmacao,revisao from restricoes_pacientes where id=$1', [caso.restricaoId])).rows)
        .toEqual([{ confirmacao: primeiro === 'confirmar' ? 'confirmada' : 'rejeitada', revisao: 2 }]);
      expect((await cliente!.query('select numero,evento from restricoes_pacientes_revisoes where restricao_id=$1 order by numero', [caso.restricaoId])).rows)
        .toEqual([{ numero: 1, evento: 'criacao' }, { numero: 2, evento: primeiro === 'confirmar' ? 'confirmacao' : 'rejeicao' }]);
    }
    await provarCorridaRejeicao('confirmar');
    await provarCorridaRejeicao('rejeitar');
    async function provarCorridaAusenciaRejeicao(primeiro: 'ausencia' | 'rejeicao') {
      const caso = await prepararRejeicao();
      const pedidoAusencia = { avaliacaoId: caso.avaliacaoId, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(),
        meio: 'teleconsulta', atestacao: true, confirmacaoExplicitaAusencia: true };
      let liberar!: () => void, avisarEscritor!: (pid: number) => void, avisarObservado!: (pid: number) => void;
      const espera = new Promise<void>(resolve => { liberar = resolve; });
      const escritorPronto = new Promise<number>(resolve => { avisarEscritor = resolve; });
      const observadoPronto = new Promise<number>(resolve => { avisarObservado = resolve; });
      const segurado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'");
        const pid = await g.query('select pg_backend_pid()::int as pid');
        if (primeiro === 'ausencia') {
          await autorizarRestricaoClinica(g, concessoes, usuario, caso.paciente, 'escrita_clinica');
          avisarEscritor(pid[0].pid as number); await espera;
          return fn(g);
        }
        const resposta = await fn(g); avisarEscritor(pid[0].pid as number); await espera; return resposta;
      }) };
      const observado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'"); await g.query("set local lock_timeout = '10s'");
        const pid = await g.query('select pg_backend_pid()::int as pid'); avisarObservado(pid[0].pid as number); return fn(g);
      }) };
      const executar = (tipo: 'ausencia' | 'rejeicao', executor: ExecutorTenant) => tipo === 'ausencia'
        ? new ServicoReconfirmacaoRestricao(executor, crypto, concessoes).registrarAusenciaDeclarada(usuario, caso.paciente, pedidoAusencia)
        : new ServicoConfirmacaoRestricao(executor, crypto, concessoes).rejeitar(usuario, caso.paciente, caso.restricaoId, 1, justificativaRejeicao);
      const primeira = executar(primeiro, segurado as ExecutorTenant);
      const resultadoPrimeiro = Promise.allSettled([primeira]);
      let resultadoSegundo: Promise<PromiseSettledResult<unknown>[]> | undefined;
      try {
        const pidEscritor = await limitarEsperaInicial(Promise.race([escritorPronto, primeira.then(() => { throw new Error('Escritor encerrou cedo.'); })]));
        const segunda = executar(primeiro === 'ausencia' ? 'rejeicao' : 'ausencia', observado as ExecutorTenant);
        resultadoSegundo = Promise.allSettled([segunda]);
        const pid = await limitarEsperaInicial(Promise.race([observadoPronto, segunda.then(() => { throw new Error('Operação encerrou cedo.'); })]));
        await esperarBloqueioReal(pid, pidEscritor);
      } finally { liberar(); }
      const [a] = await limitarEsperaInicial(resultadoPrimeiro);
      const [b] = await limitarEsperaInicial(resultadoSegundo!);
      if (primeiro === 'ausencia') {
        expect(a.status).toBe('rejected');
        if (a.status !== 'rejected') throw new Error('Ausência com pendência deveria falhar.');
        expect(a.reason).toMatchObject({ status: 409 }); expect(b.status).toBe('fulfilled');
      } else { expect(a.status).toBe('fulfilled'); expect(b.status).toBe('fulfilled'); }
      expect((await cliente!.query('select confirmacao,revisao from restricoes_pacientes where id=$1', [caso.restricaoId])).rows)
        .toEqual([{ confirmacao: 'rejeitada', revisao: 2 }]);
      expect((await cliente!.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [caso.avaliacaoId])).rows)
        .toEqual([{ situacao: primeiro === 'ausencia' ? 'nao_informado' : 'sem_restricoes_confirmadas', revisao: primeiro === 'ausencia' ? 1 : 2 }]);
    }
    await provarCorridaAusenciaRejeicao('ausencia');
    await provarCorridaAusenciaRejeicao('rejeicao');
    const pacienteAusenciaRecon = randomUUID();
    await cliente.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
      [pacienteAusenciaRecon, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
    const avaliacaoAusenciaRecon = await cliente.query<{ id: string }>(`insert into avaliacoes_restricoes_pacientes
      (tenant_id,paciente_id,situacao,confirmado_por_usuario_id,confirmado_em,vence_em)
      values ($1,$2,'sem_restricoes_confirmadas',$3,now(),now() + interval '10 days') returning id`,
      [tenantP2, pacienteAusenciaRecon, dados.usuarioId]);
    const idAvaliacaoAusenciaRecon = avaliacaoAusenciaRecon.rows[0].id;
    await cliente.query(`insert into avaliacoes_restricoes_revisoes
      (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
      select tenant_id,paciente_id,id,1,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`,
      [idAvaliacaoAusenciaRecon, dados.usuarioId]);
    const estadoAusenciaAntes = await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [idAvaliacaoAusenciaRecon]);
    const pedidoAusenciaRecon = { avaliacaoId: idAvaliacaoAusenciaRecon, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true };
    const reconfirmarComFalha = new ServicoReconfirmacaoRestricao(executorFalho as ExecutorTenant, crypto, concessoes);
    await expect(reconfirmarComFalha.registrarAlteracaoInformada(usuario, pacienteAusenciaRecon, pedidoAusenciaRecon))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect(auditoriasObservadas).toBe(2);
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [idAvaliacaoAusenciaRecon])).rows).toEqual(estadoAusenciaAntes.rows);
    expect((await cliente.query('select numero from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [idAvaliacaoAusenciaRecon])).rows).toEqual([{ numero: 1 }]);
    expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, pedidoAusenciaRecon.chaveIdempotencia])).rows).toEqual([]);
    expect((await cliente.query('select id from user_action_logs where recurso_id=$1', [idAvaliacaoAusenciaRecon])).rows).toEqual([]);
    const alteracaoAusencia = await reconfirmar.registrarAlteracaoInformada(usuario, pacienteAusenciaRecon, pedidoAusenciaRecon) as { id: string; resultado: string };
    expect(alteracaoAusencia.resultado).toBe('alteracao_informada');
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [idAvaliacaoAusenciaRecon])).rows)
      .toEqual([{ situacao: 'nao_informado', revisao: 2, confirmado_por_usuario_id: null, confirmado_em: null, vence_em: null }]);
    expect((await cliente.query('select numero,situacao from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [idAvaliacaoAusenciaRecon])).rows)
      .toEqual([{ numero: 1, situacao: 'sem_restricoes_confirmadas' }, { numero: 2, situacao: 'nao_informado' }]);
    expect((await cliente.query('select revisao_avaliacao from reconfirmacoes_restricoes where id=$1', [alteracaoAusencia.id])).rows).toEqual([{ revisao_avaliacao: 1 }]);
    expect((await cliente.query('select acao from user_action_logs where recurso_id=any($1::uuid[]) order by acao', [[idAvaliacaoAusenciaRecon, alteracaoAusencia.id]])).rows)
      .toEqual([{ acao: 'restricoes.avaliacao_invalidada' }, { acao: 'restricoes.reconfirmacao_alteracao' }]);
    const pacienteRenovacao = randomUUID();
    await cliente.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
      [pacienteRenovacao, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
    const avaliacaoRenovacao = await cliente.query<{ id: string }>(`insert into avaliacoes_restricoes_pacientes
      (tenant_id,paciente_id,situacao,confirmado_por_usuario_id,confirmado_em,vence_em)
      values ($1,$2,'sem_restricoes_confirmadas',$3,now(),now() + interval '10 days') returning id`,
      [tenantP2, pacienteRenovacao, dados.usuarioId]);
    const idAvaliacaoRenovacao = avaliacaoRenovacao.rows[0].id;
    await cliente.query(`insert into avaliacoes_restricoes_revisoes
      (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
      select tenant_id,paciente_id,id,1,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`,
      [idAvaliacaoRenovacao, dados.usuarioId]);
    const pedidoRenovacao = { avaliacaoId: idAvaliacaoRenovacao, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true };
    await expect(reconfirmar.registrarSemAlteracao(usuario, outro.pacienteId, pedidoRenovacao)).rejects.toMatchObject({ status: 403 });
    await expect(reconfirmar.registrarSemAlteracao(usuario, pacienteIdTenantB, pedidoRenovacao)).rejects.toMatchObject({ status: 403 });
    for (const isolamento of ['REPEATABLE READ', 'SERIALIZABLE'] as const) {
      if (!fonteDadosRuntime) throw new Error('DataSource runtime não inicializado.');
      const executorIsolado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
        fonteDadosRuntime!.transaction(isolamento, async g => {
          await g.query("select set_config('app.tenant_id', $1, true)", [t]);
          return fn(g);
        }) };
      const servicoIsolado = new ServicoReconfirmacaoRestricao(executorIsolado as ExecutorTenant, crypto, concessoes);
      await expect(servicoIsolado.registrarSemAlteracao(usuario, pacienteRenovacao, { ...pedidoRenovacao, chaveIdempotencia: randomUUID() }))
        .rejects.toMatchObject({ status: 409 });
      await expect(servicoIsolado.garantirAvaliacaoInicial(usuario, pacienteRenovacao)).rejects.toMatchObject({ status: 409 });
      expect((await cliente.query('select revisao from avaliacoes_restricoes_pacientes where id=$1', [idAvaliacaoRenovacao])).rows).toEqual([{ revisao: 1 }]);
    }
    const falhaRenovacao = new ServicoReconfirmacaoRestricao(executorFalho as ExecutorTenant, crypto, concessoes);
    const pedidoAusenciaFalha = { ...pedidoRenovacao, chaveIdempotencia: randomUUID(), confirmacaoExplicitaAusencia: true };
    const estadoAntesAusenciaFalha = await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [idAvaliacaoRenovacao]);
    await expect(falhaRenovacao.registrarAusenciaDeclarada(usuario, pacienteRenovacao, pedidoAusenciaFalha))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect(auditoriasObservadas).toBe(2);
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [idAvaliacaoRenovacao])).rows)
      .toEqual(estadoAntesAusenciaFalha.rows);
    expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, pedidoAusenciaFalha.chaveIdempotencia])).rows).toEqual([]);
    expect((await cliente.query('select numero from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [idAvaliacaoRenovacao])).rows).toEqual([{ numero: 1 }]);
    expect((await cliente.query('select id from user_action_logs where recurso_id=$1', [idAvaliacaoRenovacao])).rows).toEqual([]);
    await expect(falhaRenovacao.registrarSemAlteracao(usuario, pacienteRenovacao, pedidoRenovacao))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect(auditoriasObservadas).toBe(2);
    expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [idAvaliacaoRenovacao])).rows)
      .toEqual([{ situacao: 'sem_restricoes_confirmadas', revisao: 1 }]);
    expect((await cliente.query('select numero from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [idAvaliacaoRenovacao])).rows).toEqual([{ numero: 1 }]);
    expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, pedidoRenovacao.chaveIdempotencia])).rows).toEqual([]);
    expect((await cliente.query('select id from user_action_logs where recurso_id=$1', [idAvaliacaoRenovacao])).rows).toEqual([]);
    const renovada = await reconfirmar.registrarSemAlteracao(usuario, pacienteRenovacao, pedidoRenovacao) as { id: string; resultado: string };
    expect(renovada.resultado).toBe('sem_alteracao');
    expect((await cliente.query(`select situacao,revisao,extract(epoch from (vence_em-confirmado_em))::int prazo
      from avaliacoes_restricoes_pacientes where id=$1`, [idAvaliacaoRenovacao])).rows)
      .toEqual([{ situacao: 'sem_restricoes_confirmadas', revisao: 2, prazo: 180 * 86_400 }]);
    expect((await cliente.query('select numero,situacao from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [idAvaliacaoRenovacao])).rows)
      .toEqual([{ numero: 1, situacao: 'sem_restricoes_confirmadas' }, { numero: 2, situacao: 'sem_restricoes_confirmadas' }]);
    const linhaRenovacao = await cliente.query('select revisao_avaliacao,resultado_criptografado,vence_em from reconfirmacoes_restricoes where id=$1', [renovada.id]);
    expect(linhaRenovacao.rows[0]).toMatchObject({ revisao_avaliacao: 1, vence_em: expect.any(Date) });
    expect(decifrarCampo(crypto, 'reconfirmacoes_restricoes.resultado_criptografado', linhaRenovacao.rows[0].resultado_criptografado,
      { tenantId: tenantP2, pacienteId: pacienteRenovacao, registroId: renovada.id, revisao: 1 })).toEqual({ resultado: 'sem_alteracao' });
    expect((await cliente.query('select acao from user_action_logs where recurso_id=any($1::uuid[]) order by acao', [[idAvaliacaoRenovacao, renovada.id]])).rows)
      .toEqual([{ acao: 'restricoes.avaliacao_reconfirmada' }, { acao: 'restricoes.reconfirmacao_sem_alteracao' }]);
    await expect(reconfirmar.registrarSemAlteracao(usuario, pacienteRenovacao, pedidoRenovacao)).resolves.toEqual(renovada);
    expect((await cliente.query('select revisao from avaliacoes_restricoes_pacientes where id=$1', [idAvaliacaoRenovacao])).rows).toEqual([{ revisao: 2 }]);
    const idEmReavaliacao = randomUUID();
    const cifraEmReavaliacao = cifrarConteudoRestricao(crypto, conteudo,
      { tenantId: tenantP2, pacienteId: pacienteRenovacao, restricaoId: idEmReavaliacao, revisao: 1, finalidade: 'restricao' });
    await cliente.query(`insert into restricoes_pacientes
      (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,estado,confirmacao,confirmado_por_usuario_id,confirmado_em,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','em_reavaliacao','confirmada',$4,now(),$6)`,
      [idEmReavaliacao, tenantP2, pacienteRenovacao, dados.usuarioId, randomUUID(), cifraEmReavaliacao]);
    await expect(reconfirmar.registrarSemAlteracao(usuario, pacienteRenovacao, { ...pedidoRenovacao, revisaoAvaliacao: 2, chaveIdempotencia: randomUUID() }))
      .rejects.toMatchObject({ status: 409 });
    await expect(reconfirmar.registrarAusenciaDeclarada(usuario, pacienteRenovacao,
      { ...pedidoRenovacao, revisaoAvaliacao: 2, chaveIdempotencia: randomUUID(), confirmacaoExplicitaAusencia: true })).rejects.toMatchObject({ status: 409 });
    expect((await cliente.query('select revisao from avaliacoes_restricoes_pacientes where id=$1', [idAvaliacaoRenovacao])).rows).toEqual([{ revisao: 2 }]);
    const pacientePreferencia = randomUUID();
    await cliente.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
      [pacientePreferencia, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
    const avaliacaoPreferencia = await cliente.query<{ id: string }>(`insert into avaliacoes_restricoes_pacientes
      (tenant_id,paciente_id,situacao,confirmado_por_usuario_id,confirmado_em,vence_em)
      values ($1,$2,'sem_restricoes_confirmadas',$3,now(),now() + interval '10 days') returning id`,
      [tenantP2, pacientePreferencia, dados.usuarioId]);
    const idAvaliacaoPreferencia = avaliacaoPreferencia.rows[0].id;
    await cliente.query(`insert into avaliacoes_restricoes_revisoes
      (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
      select tenant_id,paciente_id,id,1,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`, [idAvaliacaoPreferencia, dados.usuarioId]);
    const idPreferencia = randomUUID();
    const cifraPreferencia = cifrarConteudoRestricao(crypto, { schemaVersao: 1, natureza: 'preferencia', alvo: { tipo: 'alimento', id: 'alvo-sintetico' } },
      { tenantId: tenantP2, pacienteId: pacientePreferencia, restricaoId: idPreferencia, revisao: 1, finalidade: 'restricao' });
    await cliente.query(`insert into restricoes_pacientes
      (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,estado,confirmacao,confirmado_por_usuario_id,confirmado_em,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','em_reavaliacao','confirmada',$4,now(),$6)`,
      [idPreferencia, tenantP2, pacientePreferencia, dados.usuarioId, randomUUID(), cifraPreferencia]);
    const pedidoPreferencia = { avaliacaoId: idAvaliacaoPreferencia, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true };
    await expect(reconfirmar.registrarSemAlteracao(usuario, pacientePreferencia, pedidoPreferencia)).resolves.toMatchObject({ resultado: 'sem_alteracao' });
    await expect(reconfirmar.registrarAusenciaDeclarada(usuario, pacientePreferencia,
      { ...pedidoPreferencia, revisaoAvaliacao: 2, chaveIdempotencia: randomUUID(), confirmacaoExplicitaAusencia: true })).resolves.toMatchObject({ resultado: 'sem_restricoes_declaradas' });
    await cliente.query(`insert into restricoes_pacientes
      (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,estado,confirmacao,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','em_reavaliacao','pendente',$6)`,
      [randomUUID(), tenantP2, pacientePreferencia, dados.usuarioId, randomUUID(), Buffer.alloc(64)]);
    await expect(reconfirmar.registrarAusenciaDeclarada(usuario, pacientePreferencia, { ...pedidoPreferencia, revisaoAvaliacao: 3, chaveIdempotencia: randomUUID(), confirmacaoExplicitaAusencia: true }))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect((await cliente.query('select revisao from avaliacoes_restricoes_pacientes where id=$1', [idAvaliacaoPreferencia])).rows).toEqual([{ revisao: 3 }]);
    async function prepararCorridaAvaliacao() {
      const paciente = randomUUID();
      await cliente!.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
        [paciente, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
      const criada = await cliente!.query<{ id: string }>(`insert into avaliacoes_restricoes_pacientes
        (tenant_id,paciente_id,situacao,confirmado_por_usuario_id,confirmado_em,vence_em)
        values ($1,$2,'sem_restricoes_confirmadas',$3,now(),now() + interval '10 days') returning id`, [tenantP2, paciente, dados.usuarioId]);
      const id = criada.rows[0].id;
      await cliente!.query(`insert into avaliacoes_restricoes_revisoes (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
        select tenant_id,paciente_id,id,1,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`, [id, dados.usuarioId]);
      return { paciente, id };
    }
    async function provarCorridaAusencia(primeiro: 'pendencia' | 'ausencia') {
      const paciente = randomUUID();
      await cliente!.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
        [paciente, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
      const avaliacaoInicial = await reconfirmar.garantirAvaliacaoInicial(usuario, paciente) as { id: string };
      const chaveAusencia = randomUUID(), chavePendencia = randomUUID();
      const pedidoAusencia = { avaliacaoId: avaliacaoInicial.id, revisaoAvaliacao: 1, chaveIdempotencia: chaveAusencia,
        meio: 'teleconsulta', atestacao: true, confirmacaoExplicitaAusencia: true };
      let liberar!: () => void;
      let avisarEscritor!: (pid: number) => void;
      let avisarObservado!: (pid: number) => void;
      const espera = new Promise<void>(resolve => { liberar = resolve; });
      const escritorPronto = new Promise<number>(resolve => { avisarEscritor = resolve; });
      const observadoPronto = new Promise<number>(resolve => { avisarObservado = resolve; });
      const segurado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'");
        const pid = await g.query('select pg_backend_pid()::int as pid');
        const resposta = await fn(g); avisarEscritor(pid[0].pid as number); await espera; return resposta;
      }) };
      const observador = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'"); await g.query("set local lock_timeout = '10s'");
        const pid = await g.query('select pg_backend_pid()::int as pid'); avisarObservado(pid[0].pid as number); return fn(g);
      }) };
      const escreverPendencia = (executor: ExecutorTenant) => new ServicoRegistroPendenciaRestricao(executor, crypto)
        .registrar(usuario, paciente, { chaveCriacao: chavePendencia, conteudo });
      const escreverAusencia = (executor: ExecutorTenant) => new ServicoReconfirmacaoRestricao(executor, crypto, concessoes)
        .registrarAusenciaDeclarada(usuario, paciente, pedidoAusencia);
      const primeira = primeiro === 'pendencia' ? escreverPendencia(segurado as ExecutorTenant) : escreverAusencia(segurado as ExecutorTenant);
      let segundaResultado: Promise<PromiseSettledResult<unknown>[]> | undefined;
      try {
        const pidEscritor = await limitarEsperaInicial(Promise.race([escritorPronto, primeira.then(() => { throw new Error('Escritor encerrou cedo.'); })]));
        const segunda = primeiro === 'pendencia' ? escreverAusencia(observador as ExecutorTenant) : escreverPendencia(observador as ExecutorTenant);
        segundaResultado = Promise.allSettled([segunda]);
        const pid = await limitarEsperaInicial(Promise.race([observadoPronto, segunda.then(() => { throw new Error('Operação encerrou cedo.'); })]));
        await esperarBloqueioReal(pid, pidEscritor);
      } finally {
        liberar();
        const encerradas = await Promise.allSettled([limitarEsperaInicial(primeira), ...(segundaResultado ? [limitarEsperaInicial(segundaResultado)] : [])]);
        for (const encerrada of encerradas) if (encerrada.status === 'rejected') throw encerrada.reason;
      }
      const segunda = (await segundaResultado!)[0];
      if (primeiro === 'pendencia') {
        expect(segunda.status).toBe('rejected');
        if (segunda.status !== 'rejected') throw new Error('Declaração deveria falhar.');
        expect(segunda.reason).toMatchObject({ status: 409, message: 'Operação indisponível ou concorrente.' });
        expect((await cliente!.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chaveAusencia])).rows).toEqual([]);
      } else {
        expect(segunda.status).toBe('fulfilled');
        expect((await cliente!.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chaveAusencia])).rows).toHaveLength(1);
      }
      expect((await cliente!.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [avaliacaoInicial.id])).rows)
        .toEqual([{ situacao: 'nao_informado', revisao: primeiro === 'pendencia' ? 1 : 3 }]);
      expect((await cliente!.query('select id from restricoes_pacientes where tenant_id=$1 and autor_usuario_id=$2 and chave_criacao=$3',
        [tenantP2, dados.usuarioId, chavePendencia])).rows).toHaveLength(1);
    }
    await provarCorridaAusencia('pendencia');
    await provarCorridaAusencia('ausencia');
    for (const natureza of ['clinica', 'escolha'] as const) {
      for (const estado of ['ativa', 'em_reavaliacao'] as const) {
        for (const confirmacao of ['pendente', 'confirmada'] as const) {
          const caso = await prepararCorridaAvaliacao();
          await expect(reconfirmar.registrarAusenciaDeclarada(usuario, caso.paciente,
            { avaliacaoId: caso.id, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true, confirmacaoExplicitaAusencia: true }))
            .resolves.toMatchObject({ resultado: 'sem_restricoes_declaradas' });
          const id = randomUUID();
          const conteudoCaso = natureza === 'clinica' ? conteudo : { schemaVersao: 1, natureza: 'escolha', alvo: { tipo: 'categoria_escolha', id: 'sem_carne' } };
          const cifraCaso = cifrarConteudoRestricao(crypto, conteudoCaso,
            { tenantId: tenantP2, pacienteId: caso.paciente, restricaoId: id, revisao: 1, finalidade: 'restricao' });
          const snapshotCaso = cifrarConteudoRestricao(crypto, conteudoCaso,
            { tenantId: tenantP2, pacienteId: caso.paciente, restricaoId: id, revisao: 1, finalidade: 'revisao_restricao' });
          await cliente.query(`insert into restricoes_pacientes
            (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,estado,confirmacao,confirmado_por_usuario_id,confirmado_em,conteudo_criptografado)
            values ($1,$2,$3,$4,$5,'profissional',$6,$7,$8,$9,$10)`,
            [id, tenantP2, caso.paciente, dados.usuarioId, randomUUID(), estado, confirmacao,
              confirmacao === 'confirmada' ? dados.usuarioId : null, confirmacao === 'confirmada' ? new Date() : null, cifraCaso]);
          await cliente.query(`insert into restricoes_pacientes_revisoes
            (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
            values ($1,$2,$3,1,'criacao',$4,$5)`, [tenantP2, caso.paciente, id, dados.usuarioId, snapshotCaso]);
          const chave = randomUUID();
          await expect(reconfirmar.registrarAusenciaDeclarada(usuario, caso.paciente,
            { avaliacaoId: caso.id, revisaoAvaliacao: 2, chaveIdempotencia: chave, meio: 'teleconsulta', atestacao: true, confirmacaoExplicitaAusencia: true }))
            .rejects.toMatchObject({ status: 409 });
          expect((await cliente.query('select revisao from avaliacoes_restricoes_pacientes where id=$1', [caso.id])).rows).toEqual([{ revisao: 2 }]);
          expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chave])).rows).toEqual([]);
          const primeiroResultado = (natureza === 'clinica') === (estado === 'ativa') ? 'pendencia_mantida' : 'alteracao_informada';
          const segundoResultado = primeiroResultado === 'pendencia_mantida' ? 'alteracao_informada' : 'pendencia_mantida';
          const pedidoPrimeiro = { avaliacaoId: caso.id, revisaoAvaliacao: 2, restricaoId: id, revisaoRestricao: 1,
            chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true };
          const registrarIndividual = (resultado: string, pedido: typeof pedidoPrimeiro) => resultado === 'pendencia_mantida'
            ? reconfirmar.registrarPendenciaIndividual(usuario, caso.paciente, pedido)
            : reconfirmar.registrarAlteracaoInformadaIndividual(usuario, caso.paciente, pedido);
          if (natureza === 'clinica' && estado === 'ativa' && confirmacao === 'pendente') {
            const antes = await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [caso.id]);
            const auditoriaAntes = await cliente.query('select acao from user_action_logs where recurso_id=$1 order by acao', [caso.id]);
            await expect(reconfirmarComFalha.registrarPendenciaIndividual(usuario, caso.paciente, pedidoPrimeiro))
              .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
            expect(auditoriasObservadas).toBe(2);
            expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [caso.id])).rows).toEqual(antes.rows);
            expect((await cliente.query('select acao from user_action_logs where recurso_id=$1 order by acao', [caso.id])).rows).toEqual(auditoriaAntes.rows);
            expect((await cliente.query('select numero from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [caso.id])).rows).toEqual([{ numero: 1 }, { numero: 2 }]);
            expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, pedidoPrimeiro.chaveIdempotencia])).rows).toEqual([]);
          }
          const primeiro = await registrarIndividual(primeiroResultado, pedidoPrimeiro) as { id: string; resultado: string; escopo: string; revisaoAvaliacao: number; revisaoRestricao: number };
          expect(primeiro).toEqual({ id: expect.any(String), resultado: primeiroResultado, escopo: 'restricao_individual', revisaoAvaliacao: 2, revisaoRestricao: 1 });
          expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [caso.id])).rows)
            .toEqual([{ situacao: 'nao_informado', revisao: 3 }]);
          expect((await cliente.query('select numero,situacao from avaliacoes_restricoes_revisoes where avaliacao_id=$1 and numero=3', [caso.id])).rows)
            .toEqual([{ numero: 3, situacao: 'nao_informado' }]);
          await expect(registrarIndividual(segundoResultado, pedidoPrimeiro)).rejects.toMatchObject({ status: 409 });
          const segundo = await registrarIndividual(segundoResultado, { ...pedidoPrimeiro, revisaoAvaliacao: 3, chaveIdempotencia: randomUUID() }) as { id: string; resultado: string };
          expect(segundo.resultado).toBe(segundoResultado);
          for (const atestacao of [primeiro, segundo]) {
            const linha = await cliente.query('select resultado_criptografado from reconfirmacoes_restricoes where id=$1', [atestacao.id]);
            expect(decifrarCampo(crypto, 'reconfirmacoes_restricoes.resultado_criptografado', linha.rows[0].resultado_criptografado,
              { tenantId: tenantP2, pacienteId: caso.paciente, registroId: atestacao.id, revisao: 1 })).toEqual({ resultado: atestacao.resultado });
          }
          await expect(registrarIndividual(primeiroResultado, pedidoPrimeiro)).resolves.toEqual(primeiro);
          expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [caso.id])).rows)
            .toEqual([{ situacao: 'nao_informado', revisao: 3 }]);
          expect((await cliente.query('select estado,confirmacao,revisao,conteudo_criptografado from restricoes_pacientes where id=$1', [id])).rows)
            .toEqual([{ estado, confirmacao, revisao: 1, conteudo_criptografado: cifraCaso }]);
          expect((await cliente.query("select id from user_action_logs where recurso_id=any($1::uuid[]) and acao='restricoes.reconfirmacao_individual'", [[primeiro.id, segundo.id]])).rows).toHaveLength(2);
        }
      }
    }
    const casoPaginacao = await prepararCorridaAvaliacao();
    const prefixoPaginacao = randomUUID().slice(0, 24);
    for (let i = 0; i < 100; i++) {
      const id = `${prefixoPaginacao}${i.toString(16).padStart(12, '0')}`;
      const cifra = cifrarConteudoRestricao(crypto, { schemaVersao: 1, natureza: 'preferencia', alvo: { tipo: 'alimento', id: 'alvo-sintetico' } },
        { tenantId: tenantP2, pacienteId: casoPaginacao.paciente, restricaoId: id, revisao: 1, finalidade: 'restricao' });
      await cliente.query(`insert into restricoes_pacientes
        (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,estado,confirmacao,conteudo_criptografado)
        values ($1,$2,$3,$4,$5,'profissional','ativa','pendente',$6)`,
        [id, tenantP2, casoPaginacao.paciente, dados.usuarioId, randomUUID(), cifra]);
    }
    await expect(reconfirmar.registrarAusenciaDeclarada(usuario, casoPaginacao.paciente,
      { avaliacaoId: casoPaginacao.id, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true, confirmacaoExplicitaAusencia: true }))
      .resolves.toMatchObject({ resultado: 'sem_restricoes_declaradas' });
    const idUltimaPagina = `${prefixoPaginacao}ffffffffffff`;
    const cifraUltimaPagina = cifrarConteudoRestricao(crypto, conteudo,
      { tenantId: tenantP2, pacienteId: casoPaginacao.paciente, restricaoId: idUltimaPagina, revisao: 1, finalidade: 'restricao' });
    await cliente.query(`insert into restricoes_pacientes
      (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,estado,confirmacao,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','em_reavaliacao','pendente',$6)`,
      [idUltimaPagina, tenantP2, casoPaginacao.paciente, dados.usuarioId, randomUUID(), cifraUltimaPagina]);
    const chavePaginacao = randomUUID();
    await expect(reconfirmar.registrarAusenciaDeclarada(usuario, casoPaginacao.paciente,
      { avaliacaoId: casoPaginacao.id, revisaoAvaliacao: 2, chaveIdempotencia: chavePaginacao, meio: 'teleconsulta', atestacao: true, confirmacaoExplicitaAusencia: true }))
      .rejects.toMatchObject({ status: 409 });
    expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chavePaginacao])).rows).toEqual([]);
    expect((await cliente.query('select revisao from avaliacoes_restricoes_pacientes where id=$1', [casoPaginacao.id])).rows).toEqual([{ revisao: 2 }]);
    for (const divergencia of ['situacao', 'validade'] as const) {
      const caso = await prepararCorridaAvaliacao();
      await cliente.query(`update avaliacoes_restricoes_pacientes set situacao='nao_informado', revisao=2,
        confirmado_por_usuario_id=null, confirmado_em=null, vence_em=null where id=$1`, [caso.id]);
      await cliente.query(`insert into avaliacoes_restricoes_revisoes
        (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
        values ($1,$2,$3,2,$4,$5,case when $6::text='situacao' then null else now() + interval '10 days' end)`,
        [tenantP2, caso.paciente, caso.id, divergencia === 'situacao' ? 'sem_restricoes_confirmadas' : 'nao_informado', dados.usuarioId, divergencia]);
      const chaveDivergente = randomUUID();
      await expect(reconfirmar.registrarPendencia(usuario, caso.paciente,
        { avaliacaoId: caso.id, revisaoAvaliacao: 2, chaveIdempotencia: chaveDivergente, meio: 'teleconsulta', atestacao: true }))
        .rejects.toMatchObject({ status: 409 });
      await expect(reconfirmar.garantirAvaliacaoInicial(usuario, caso.paciente)).rejects.toMatchObject({ status: 409 });
      expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chaveDivergente])).rows).toEqual([]);
      expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [caso.id])).rows)
        .toEqual([{ situacao: 'nao_informado', revisao: 2 }]);
    }
    const casoPrecisao = await prepararCorridaAvaliacao();
    await cliente.query(`update avaliacoes_restricoes_pacientes set revisao=2,
      vence_em=date_trunc('milliseconds', vence_em) + interval '1 microsecond' where id=$1`, [casoPrecisao.id]);
    await cliente.query(`insert into avaliacoes_restricoes_revisoes
      (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
      select tenant_id,paciente_id,id,2,situacao,$2,vence_em + interval '1 microsecond' from avaliacoes_restricoes_pacientes where id=$1`,
      [casoPrecisao.id, dados.usuarioId]);
    const diferencaMicros = await cliente.query(`select extract(epoch from (r.vence_em-a.vence_em))*1000000 diferenca
      from avaliacoes_restricoes_pacientes a join avaliacoes_restricoes_revisoes r on r.avaliacao_id=a.id and r.numero=2 where a.id=$1`, [casoPrecisao.id]);
    expect(Number(diferencaMicros.rows[0].diferenca)).toBe(1);
    const chavePrecisao = randomUUID();
    await expect(reconfirmar.registrarPendencia(usuario, casoPrecisao.paciente,
      { avaliacaoId: casoPrecisao.id, revisaoAvaliacao: 2, chaveIdempotencia: chavePrecisao, meio: 'teleconsulta', atestacao: true }))
      .rejects.toMatchObject({ status: 409 });
    await expect(reconfirmar.garantirAvaliacaoInicial(usuario, casoPrecisao.paciente)).rejects.toMatchObject({ status: 409 });
    expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chavePrecisao])).rows).toEqual([]);
    const casoPendenteReavaliacao = await prepararCorridaAvaliacao();
    const idPendenteReavaliacao = randomUUID();
    const cifraPendenteReavaliacao = cifrarConteudoRestricao(crypto, conteudo,
      { tenantId: tenantP2, pacienteId: casoPendenteReavaliacao.paciente, restricaoId: idPendenteReavaliacao, revisao: 1, finalidade: 'restricao' });
    await cliente.query(`insert into restricoes_pacientes
      (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,estado,confirmacao,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','em_reavaliacao','pendente',$6)`,
      [idPendenteReavaliacao, tenantP2, casoPendenteReavaliacao.paciente, dados.usuarioId, randomUUID(), cifraPendenteReavaliacao]);
    await expect(reconfirmar.registrarSemAlteracao(usuario, casoPendenteReavaliacao.paciente,
      { avaliacaoId: casoPendenteReavaliacao.id, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true }))
      .rejects.toMatchObject({ status: 409 });
    expect((await cliente.query('select revisao from avaliacoes_restricoes_pacientes where id=$1', [casoPendenteReavaliacao.id])).rows).toEqual([{ revisao: 1 }]);
    const primeiroRace = await prepararCorridaAvaliacao();
    let liberarEscrita!: () => void;
    let avisarEscrita!: () => void;
    const esperaEscrita = new Promise<void>(resolve => { liberarEscrita = resolve; });
    const escritaPronta = new Promise<void>(resolve => { avisarEscrita = resolve; });
    const executorSeguraEscrita = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
      executorTenant!.executar(t, async g => { const r = await fn(g); avisarEscrita(); await esperaEscrita; return r; }) };
    const pendenciaSegura = new ServicoRegistroPendenciaRestricao(executorSeguraEscrita as ExecutorTenant, crypto);
    const escritaPendente = pendenciaSegura.registrar(usuario, primeiroRace.paciente, { chaveCriacao: randomUUID(), conteudo });
    try {
      await Promise.race([escritaPronta, escritaPendente.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      const executorPrazo = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
        executorTenant!.executar(t, async g => { await g.query("set local lock_timeout = '200ms'"); return fn(g); }) };
      const renovacaoPrazo = new ServicoReconfirmacaoRestricao(executorPrazo as ExecutorTenant, crypto, concessoes);
      await expect(renovacaoPrazo.registrarSemAlteracao(usuario, primeiroRace.paciente,
        { avaliacaoId: primeiroRace.id, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true }))
        .rejects.toMatchObject({ status: 409, message: 'Operação concorrente. Tente novamente.' });
    } finally { liberarEscrita(); await escritaPendente; }
    expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [primeiroRace.id])).rows)
      .toEqual([{ situacao: 'nao_informado', revisao: 2 }]);
    await expect(reconfirmar.registrarSemAlteracao(usuario, primeiroRace.paciente,
      { avaliacaoId: primeiroRace.id, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true })).rejects.toMatchObject({ status: 409 });
    const segundoRace = await prepararCorridaAvaliacao();
    let liberarRenovacao!: () => void;
    let avisarRenovacao!: () => void;
    const esperaRenovacao = new Promise<void>(resolve => { liberarRenovacao = resolve; });
    const renovacaoPronta = new Promise<void>(resolve => { avisarRenovacao = resolve; });
    const executorSeguraRenovacao = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
      executorTenant!.executar(t, async g => { const r = await fn(g); avisarRenovacao(); await esperaRenovacao; return r; }) };
    const renovacaoSegura = new ServicoReconfirmacaoRestricao(executorSeguraRenovacao as ExecutorTenant, crypto, concessoes);
    const renovacaoPendente = renovacaoSegura.registrarSemAlteracao(usuario, segundoRace.paciente,
      { avaliacaoId: segundoRace.id, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true });
    try {
      await Promise.race([renovacaoPronta, renovacaoPendente.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      const executorPrazo = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
        executorTenant!.executar(t, async g => { await g.query("set local lock_timeout = '200ms'"); return fn(g); }) };
      const pendenciaPrazo = new ServicoRegistroPendenciaRestricao(executorPrazo as ExecutorTenant, crypto);
      await expect(pendenciaPrazo.registrar(usuario, segundoRace.paciente, { chaveCriacao: randomUUID(), conteudo }))
        .rejects.toMatchObject({ status: 409, message: 'Operação concorrente. Tente novamente.' });
    } finally { liberarRenovacao(); await renovacaoPendente; }
    await registro.registrar(usuario, segundoRace.paciente, { chaveCriacao: randomUUID(), conteudo });
    expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [segundoRace.id])).rows)
      .toEqual([{ situacao: 'nao_informado', revisao: 3 }]);
    async function esperarBloqueioReal(pid: number, pidEscritor: number) {
      for (let tentativa = 0; tentativa < 200; tentativa++) {
        const consulta = await cliente!.query<{ bloqueado: boolean }>('select $2::int = any(pg_blocking_pids($1)) as bloqueado', [pid, pidEscritor]);
        if (consulta.rows[0].bloqueado) return;
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      throw new Error('A transação não chegou ao bloqueio esperado.');
    }
    const terceiroRace = await prepararCorridaAvaliacao();
    let liberarTerceiro!: () => void;
    let avisarTerceiro!: (pid: number) => void;
    let avisarPidTerceiro!: (pid: number) => void;
    const esperaTerceiro = new Promise<void>(resolve => { liberarTerceiro = resolve; });
    const prontoTerceiro = new Promise<number>(resolve => { avisarTerceiro = resolve; });
    const pidTerceiro = new Promise<number>(resolve => { avisarPidTerceiro = resolve; });
    const executorTerceiro = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
      executorTenant!.executar(t, async g => { const pid = await g.query('select pg_backend_pid()::int as pid'); const r = await fn(g); avisarTerceiro(pid[0].pid as number); await esperaTerceiro; return r; }) };
    const pendenciaTerceiro = new ServicoRegistroPendenciaRestricao(executorTerceiro as ExecutorTenant, crypto)
      .registrar(usuario, terceiroRace.paciente, { chaveCriacao: randomUUID(), conteudo });
    let renovacaoMesmaTransacao: Promise<PromiseSettledResult<unknown>[]> | undefined;
    const chaveTerceiro = randomUUID();
    try {
      const pidEscritor = await Promise.race([prontoTerceiro, pendenciaTerceiro.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      const executorObservado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
        executorTenant!.executar(t, async g => {
          await g.query("set local lock_timeout = '15s'");
          const pid = await g.query('select pg_backend_pid()::int as pid'); avisarPidTerceiro(pid[0].pid as number);
          return fn(g);
        }) };
      const renovacaoObservada = new ServicoReconfirmacaoRestricao(executorObservado as ExecutorTenant, crypto, concessoes)
        .registrarSemAlteracao(usuario, terceiroRace.paciente,
          { avaliacaoId: terceiroRace.id, revisaoAvaliacao: 1, chaveIdempotencia: chaveTerceiro, meio: 'teleconsulta', atestacao: true });
      renovacaoMesmaTransacao = Promise.allSettled([renovacaoObservada]);
      const pid = await Promise.race([pidTerceiro, renovacaoObservada.then(() => { throw new Error('Renovação encerrou cedo.'); })]);
      await esperarBloqueioReal(pid, pidEscritor);
    } finally { liberarTerceiro(); await pendenciaTerceiro; if (renovacaoMesmaTransacao) await renovacaoMesmaTransacao; }
    const resultadoTerceiro = (await renovacaoMesmaTransacao!)[0];
    expect(resultadoTerceiro.status).toBe('rejected');
    if (resultadoTerceiro.status !== 'rejected') throw new Error('Renovação deveria falhar.');
    expect(resultadoTerceiro.reason).toMatchObject({ status: 409, message: 'Operação indisponível ou concorrente.' });
    expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chaveTerceiro])).rows).toEqual([]);
    expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [terceiroRace.id])).rows)
      .toEqual([{ situacao: 'nao_informado', revisao: 2 }]);
    const quartoRace = await prepararCorridaAvaliacao();
    let liberarQuarto!: () => void;
    let avisarQuarto!: (pid: number) => void;
    let avisarPidQuarto!: (pid: number) => void;
    const esperaQuarto = new Promise<void>(resolve => { liberarQuarto = resolve; });
    const prontoQuarto = new Promise<number>(resolve => { avisarQuarto = resolve; });
    const pidQuarto = new Promise<number>(resolve => { avisarPidQuarto = resolve; });
    const executorQuarto = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
      executorTenant!.executar(t, async g => { const pid = await g.query('select pg_backend_pid()::int as pid'); const r = await fn(g); avisarQuarto(pid[0].pid as number); await esperaQuarto; return r; }) };
    const renovacaoQuarto = new ServicoReconfirmacaoRestricao(executorQuarto as ExecutorTenant, crypto, concessoes)
      .registrarSemAlteracao(usuario, quartoRace.paciente,
        { avaliacaoId: quartoRace.id, revisaoAvaliacao: 1, chaveIdempotencia: randomUUID(), meio: 'teleconsulta', atestacao: true });
    let pendenciaMesmaTransacao: Promise<PromiseSettledResult<unknown>[]> | undefined;
    try {
      const pidEscritor = await Promise.race([prontoQuarto, renovacaoQuarto.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      const executorObservado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
        executorTenant!.executar(t, async g => {
          await g.query("set local lock_timeout = '15s'");
          const pid = await g.query('select pg_backend_pid()::int as pid'); avisarPidQuarto(pid[0].pid as number);
          return fn(g);
        }) };
      const pendenciaObservada = new ServicoRegistroPendenciaRestricao(executorObservado as ExecutorTenant, crypto)
        .registrar(usuario, quartoRace.paciente, { chaveCriacao: randomUUID(), conteudo });
      pendenciaMesmaTransacao = Promise.allSettled([pendenciaObservada]);
      const pid = await Promise.race([pidQuarto, pendenciaObservada.then(() => { throw new Error('Pendência encerrou cedo.'); })]);
      await esperarBloqueioReal(pid, pidEscritor);
    } finally { liberarQuarto(); await renovacaoQuarto; if (pendenciaMesmaTransacao) await pendenciaMesmaTransacao; }
    const resultadoQuarto = (await pendenciaMesmaTransacao!)[0];
    expect(resultadoQuarto.status).toBe('fulfilled');
    expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [quartoRace.id])).rows)
      .toEqual([{ situacao: 'nao_informado', revisao: 3 }]);
    await expect(reconfirmar.registrarAlteracaoInformada(usuario, pacienteAusenciaRecon, pedidoAusenciaRecon)).resolves.toEqual(alteracaoAusencia);
    expect((await cliente.query('select numero from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [idAvaliacaoAusenciaRecon])).rows)
      .toEqual([{ numero: 1 }, { numero: 2 }]);
    expect((await cliente.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, pedidoAusenciaRecon.chaveIdempotencia])).rows)
      .toEqual([{ id: alteracaoAusencia.id }]);
    expect((await cliente.query('select acao from user_action_logs where recurso_id=any($1::uuid[]) order by acao', [[idAvaliacaoAusenciaRecon, alteracaoAusencia.id]])).rows)
      .toEqual([{ acao: 'restricoes.avaliacao_invalidada' }, { acao: 'restricoes.reconfirmacao_alteracao' }]);
    const confirmarComFalha = new ServicoConfirmacaoRestricao(executorFalho as ExecutorTenant, crypto, concessoes);
    await expect(confirmarComFalha.confirmar(usuario, pacienteRollback, idRollback, 1)).rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    const rollback = await cliente.query('select confirmacao,revisao,conteudo_criptografado from restricoes_pacientes where id=$1', [idRollback]);
    expect(rollback.rows).toEqual([{ confirmacao: 'pendente', revisao: 1, conteudo_criptografado: cifraRollback }]);
    expect((await cliente.query('select numero from restricoes_pacientes_revisoes where restricao_id=$1', [idRollback])).rows).toEqual([{ numero: 1 }]);
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacaoRollback.rows[0].id])).rows).toEqual(antesRollback.rows);
    expect((await cliente.query('select numero from avaliacoes_restricoes_revisoes where avaliacao_id=$1', [avaliacaoRollback.rows[0].id])).rows).toEqual([{ numero: 1 }]);
    expect((await cliente.query('select id from user_action_logs where recurso_id = any($1::uuid[])', [[avaliacaoRollback.rows[0].id, idRollback]])).rows).toEqual([]);
    const chaveRegistroRollback = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const registroComFalha = new ServicoRegistroPendenciaRestricao(executorFalho as ExecutorTenant, crypto);
    const auditoriasAntesRegistro = await cliente.query<{ n: number }>(
      'select count(*)::int n from user_action_logs where tenant_id=$1 and usuario_id=$2', [tenantP2, dados.usuarioId]);
    await expect(registroComFalha.registrar(usuario, pacienteRollback, { chaveCriacao: chaveRegistroRollback, conteudo }))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect((await cliente.query('select id from restricoes_pacientes where tenant_id=$1 and autor_usuario_id=$2 and chave_criacao=$3',
      [tenantP2, dados.usuarioId, chaveRegistroRollback])).rows).toEqual([]);
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacaoRollback.rows[0].id])).rows).toEqual(antesRollback.rows);
    expect((await cliente.query('select numero from avaliacoes_restricoes_revisoes where avaliacao_id=$1', [avaliacaoRollback.rows[0].id])).rows).toEqual([{ numero: 1 }]);
    expect((await cliente.query('select count(*)::int n from user_action_logs where tenant_id=$1 and usuario_id=$2', [tenantP2, dados.usuarioId])).rows).toEqual(auditoriasAntesRegistro.rows);
    await cliente.query(`update avaliacoes_restricoes_pacientes set situacao='restricoes_registradas',
      confirmado_por_usuario_id=$1, confirmado_em=now(), vence_em=now() + interval '10 days', revisao=3 where id=$2`,
      [dados.usuarioId, avaliacao.rows[0].id]);
    await cliente.query(`insert into avaliacoes_restricoes_revisoes
      (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
      select tenant_id,paciente_id,id,3,'restricoes_registradas',$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`,
      [avaliacao.rows[0].id, dados.usuarioId]);
    await expect(confirmar.inativar(usuario, outro.pacienteId, restricaoId, 2,
      { motivo: 'outro', justificativa: 'Sintético', confirmacaoEmDoisPassos: true })).rejects.toMatchObject({ status: 403 });
    await expect(confirmar.inativar(usuario, pacienteIdTenantB, restricaoId, 2,
      { motivo: 'outro', justificativa: 'Sintético', confirmacaoEmDoisPassos: true })).rejects.toMatchObject({ status: 403 });
    await expect(confirmar.inativar(usuario, dados.pacienteId, restricaoId, 2,
      { motivo: 'outro', justificativa: 'Sintético', confirmacaoEmDoisPassos: false })).rejects.toMatchObject({ status: 400 });
    await expect(confirmar.inativar(usuario, dados.pacienteId, restricaoId, 2,
      { motivo: 'informacao_clinica_revisada', justificativa: 'Justificativa sintética', confirmacaoEmDoisPassos: true }))
      .resolves.toEqual({ id: restricaoId, revisao: 3, estado: 'inativa' });
    const inativada = await cliente.query('select estado,revisao from restricoes_pacientes where id=$1', [restricaoId]);
    expect(inativada.rows).toEqual([{ estado: 'inativa', revisao: 3 }]);
    await expect(reconfirmar.registrarSemAlteracaoIndividual(usuario, dados.pacienteId, pedidoIndividual)).resolves.toEqual(individual);
    await expect(reconfirmar.registrarSemAlteracaoIndividual(usuario, dados.pacienteId,
      { ...pedidoIndividual, chaveIdempotencia: randomUUID() })).rejects.toMatchObject({ status: 409 });
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.reconfirmacao_individual'", [individual.id])).rows).toHaveLength(1);
    expect((await cliente.query('select atualizado_em > criado_em as atualizada from restricoes_pacientes where id=$1', [restricaoId])).rows)
      .toEqual([{ atualizada: true }]);
    const registroInativacao = await cliente.query<{ justificativa_criptografada: Buffer; autor_usuario_id: string; motivo_inativacao: string; confirmacao_dois_passos: boolean }>(
      "select justificativa_criptografada,autor_usuario_id,motivo_inativacao,confirmacao_dois_passos from restricoes_pacientes_revisoes where restricao_id=$1 and evento='inativacao'", [restricaoId]);
    expect(registroInativacao.rows[0]).toMatchObject({ autor_usuario_id: dados.usuarioId, motivo_inativacao: 'informacao_clinica_revisada', confirmacao_dois_passos: true });
    expect(decifrarCampo(crypto, 'restricoes_pacientes_revisoes.justificativa_criptografada', registroInativacao.rows[0].justificativa_criptografada,
      { tenantId: tenantP2, pacienteId: dados.pacienteId, registroId: restricaoId, revisao: 3 })).toBe('Justificativa sintética');
    expect((await cliente.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [avaliacao.rows[0].id])).rows)
      .toEqual([{ situacao: 'nao_informado', revisao: 4 }]);
    expect((await cliente.query('select numero,situacao from avaliacoes_restricoes_revisoes where avaliacao_id=$1 and numero=4', [avaliacao.rows[0].id])).rows)
      .toEqual([{ numero: 4, situacao: 'nao_informado' }]);
    expect((await cliente.query("select acao,usuario_id,tenant_id,metadados from user_action_logs where recurso_id=$1 and acao='restricoes.inativar'", [restricaoId])).rows)
      .toEqual([{ acao: 'restricoes.inativar', usuario_id: dados.usuarioId, tenant_id: tenantP2, metadados: {} }]);
    const concorrenteId = randomUUID();
    const cifraConcorrente = cifrarConteudoRestricao(crypto, conteudo,
      { ...vinculo, restricaoId: concorrenteId, finalidade: 'restricao' });
    await cliente.query(`insert into restricoes_pacientes
      (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,confirmacao,confirmado_por_usuario_id,confirmado_em,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','confirmada',$4,now(),$6)`,
      [concorrenteId, tenantP2, dados.pacienteId, dados.usuarioId, randomUUID(), cifraConcorrente]);
    await cliente.query(`insert into restricoes_pacientes_revisoes
      (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
      values ($1,$2,$3,1,'confirmacao',$4,$5)`, [tenantP2, dados.pacienteId, concorrenteId, dados.usuarioId,
      cifrarConteudoRestricao(crypto, conteudo, { ...vinculo, restricaoId: concorrenteId, finalidade: 'revisao_restricao' })]);
    const pedido = { motivo: 'outro', justificativa: 'Justificativa sintética', confirmacaoEmDoisPassos: true };
    async function provarCorridaIndividual(primeiro: 'inativacao' | 'reconfirmacao', resultado: 'sem_alteracao' | 'pendencia_mantida' | 'alteracao_informada') {
      const paciente = randomUUID(), id = randomUUID();
      await cliente!.query('insert into pacientes(id,tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
        [paciente, tenantP2, dados.profissionalId, Buffer.from('paciente-sintetico')]);
      const avaliacaoCaso = await reconfirmar.garantirAvaliacaoInicial(usuario, paciente) as { id: string };
      const base = { tenantId: tenantP2, pacienteId: paciente, restricaoId: id, revisao: 1 };
      const atual = cifrarConteudoRestricao(crypto, conteudo, { ...base, finalidade: 'restricao' });
      const snapshot = cifrarConteudoRestricao(crypto, conteudo, { ...base, finalidade: 'revisao_restricao' });
      await cliente!.query(`insert into restricoes_pacientes
        (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,confirmacao,confirmado_por_usuario_id,confirmado_em,conteudo_criptografado)
        values ($1,$2,$3,$4,$5,'profissional','confirmada',$4,now(),$6)`, [id, tenantP2, paciente, dados.usuarioId, randomUUID(), atual]);
      await cliente!.query(`insert into restricoes_pacientes_revisoes
        (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
        values ($1,$2,$3,1,'confirmacao',$4,$5)`, [tenantP2, paciente, id, dados.usuarioId, snapshot]);
      await cliente!.query(`update avaliacoes_restricoes_pacientes set situacao='restricoes_registradas', revisao=2,
        confirmado_por_usuario_id=$2, confirmado_em=now(), vence_em=now() + interval '10 days' where id=$1`, [avaliacaoCaso.id, dados.usuarioId]);
      await cliente!.query(`insert into avaliacoes_restricoes_revisoes
        (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
        select tenant_id,paciente_id,id,2,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`, [avaliacaoCaso.id, dados.usuarioId]);
      const chave = randomUUID();
      const requisicao = { avaliacaoId: avaliacaoCaso.id, revisaoAvaliacao: 2, restricaoId: id, revisaoRestricao: 1,
        chaveIdempotencia: chave, meio: 'teleconsulta', atestacao: true };
      let liberar!: () => void;
      let avisarEscritor!: (pid: number) => void;
      let avisarObservado!: (pid: number) => void;
      const espera = new Promise<void>(resolve => { liberar = resolve; });
      const escritorPronto = new Promise<number>(resolve => { avisarEscritor = resolve; });
      const observadoPronto = new Promise<number>(resolve => { avisarObservado = resolve; });
      const segurado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'");
        const pid = await g.query('select pg_backend_pid()::int as pid');
        const resposta = await fn(g); avisarEscritor(pid[0].pid as number); await espera; return resposta;
      }) };
      const observador = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
        await g.query("set local statement_timeout = '12s'"); await g.query("set local lock_timeout = '10s'");
        const pid = await g.query('select pg_backend_pid()::int as pid'); avisarObservado(pid[0].pid as number); return fn(g);
      }) };
      const inativar = (executor: ExecutorTenant) => new ServicoConfirmacaoRestricao(executor, crypto, concessoes).inativar(usuario, paciente, id, 1, pedido);
      const atestar = (executor: ExecutorTenant) => {
        const servico = new ServicoReconfirmacaoRestricao(executor, crypto, concessoes);
        return resultado === 'sem_alteracao' ? servico.registrarSemAlteracaoIndividual(usuario, paciente, requisicao)
          : resultado === 'pendencia_mantida' ? servico.registrarPendenciaIndividual(usuario, paciente, requisicao)
            : servico.registrarAlteracaoInformadaIndividual(usuario, paciente, requisicao);
      };
      const primeira = primeiro === 'inativacao' ? inativar(segurado as ExecutorTenant) : atestar(segurado as ExecutorTenant);
      let resultadoPrimeiro: unknown;
      let segundaResultado: Promise<PromiseSettledResult<unknown>[]> | undefined;
      try {
        const pidEscritor = await limitarEsperaInicial(Promise.race([escritorPronto, primeira.then(() => { throw new Error('Escritor encerrou cedo.'); })]));
        const segunda = primeiro === 'inativacao' ? atestar(observador as ExecutorTenant) : inativar(observador as ExecutorTenant);
        segundaResultado = Promise.allSettled([segunda]);
        const pid = await limitarEsperaInicial(Promise.race([observadoPronto, segunda.then(() => { throw new Error('Operação encerrou cedo.'); })]));
        await esperarBloqueioReal(pid, pidEscritor);
      } finally {
        liberar();
        const encerradas = await Promise.allSettled([limitarEsperaInicial(primeira), ...(segundaResultado ? [limitarEsperaInicial(segundaResultado)] : [])]);
        for (const encerrada of encerradas) if (encerrada.status === 'rejected') throw encerrada.reason;
        if (encerradas[0].status === 'fulfilled') resultadoPrimeiro = encerradas[0].value;
      }
      const segunda = (await segundaResultado!)[0];
      if (primeiro === 'inativacao') {
        expect(segunda.status).toBe('rejected');
        if (segunda.status !== 'rejected') throw new Error('Atestação deveria falhar.');
        expect(segunda.reason).toMatchObject({ status: 409, message: 'Operação indisponível ou concorrente.' });
        expect((await cliente!.query('select id from reconfirmacoes_restricoes where tenant_id=$1 and chave_idempotencia=$2', [tenantP2, chave])).rows).toEqual([]);
      } else {
        expect(segunda.status).toBe('fulfilled');
        const historicoAtestado = resultadoPrimeiro as { id: string; resultado: string; escopo: string; revisaoAvaliacao: number; revisaoRestricao: number };
        expect(historicoAtestado).toEqual({ id: expect.any(String), resultado, escopo: 'restricao_individual', revisaoAvaliacao: 2, revisaoRestricao: 1 });
        await expect(atestar(executorTenant!)).resolves.toEqual(historicoAtestado);
        expect((await cliente!.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.reconfirmacao_individual'", [historicoAtestado.id])).rows).toHaveLength(1);
      }
      expect((await cliente!.query('select estado,revisao from restricoes_pacientes where id=$1', [id])).rows).toEqual([{ estado: 'inativa', revisao: 2 }]);
      expect((await cliente!.query('select situacao,revisao from avaliacoes_restricoes_pacientes where id=$1', [avaliacaoCaso.id])).rows).toEqual([{ situacao: 'nao_informado', revisao: 3 }]);
      expect((await cliente!.query('select numero,situacao from avaliacoes_restricoes_revisoes where avaliacao_id=$1 and numero=3', [avaliacaoCaso.id])).rows)
        .toEqual([{ numero: 3, situacao: 'nao_informado' }]);
      expect((await cliente!.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.avaliacao_invalidada'", [avaliacaoCaso.id])).rows).toHaveLength(1);
    }
    for (const resultado of ['sem_alteracao', 'pendencia_mantida', 'alteracao_informada'] as const) {
      await provarCorridaIndividual('inativacao', resultado);
      await provarCorridaIndividual('reconfirmacao', resultado);
    }
    let liberarPaciente!: () => void;
    let avisarPaciente!: () => void;
    const aguardandoPaciente = new Promise<void>(resolve => { liberarPaciente = resolve; });
    const pacienteBloqueado = new Promise<void>(resolve => { avisarPaciente = resolve; });
    const detentor = executorTenant.executar(tenantP2, async g => {
      await autorizarRestricaoClinica(g, concessoes, usuario, dados.pacienteId, 'escrita_clinica');
      avisarPaciente();
      await aguardandoPaciente;
    });
    try {
      await Promise.race([pacienteBloqueado, detentor.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      const executorComPrazo = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) =>
        executorTenant!.executar(t, async g => { await g.query("set local lock_timeout = '200ms'"); return fn(g); }) };
      const comPrazo = new ServicoConfirmacaoRestricao(executorComPrazo as ExecutorTenant, crypto, concessoes);
      await expect(comPrazo.inativar(usuario, dados.pacienteId, concorrenteId, 1, pedido)).rejects.toMatchObject({ status: 409, message: 'Operação concorrente. Tente novamente.' });
    } finally {
      liberarPaciente();
      await detentor;
    }
    const simultaneas = await Promise.allSettled([
      confirmar.inativar(usuario, dados.pacienteId, concorrenteId, 1, pedido),
      confirmar.inativar(usuario, dados.pacienteId, concorrenteId, 1, pedido)
    ]);
    expect(simultaneas.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const falhaConcorrente = simultaneas.find(r => r.status === 'rejected');
    expect(falhaConcorrente).toMatchObject({ status: 'rejected', reason: { status: 409 } });
    expect((await cliente.query("select numero from restricoes_pacientes_revisoes where restricao_id=$1 and evento='inativacao'", [concorrenteId])).rows)
      .toEqual([{ numero: 2 }]);
    expect((await cliente.query('select estado,revisao from restricoes_pacientes where id=$1', [concorrenteId])).rows)
      .toEqual([{ estado: 'inativa', revisao: 2 }]);
    expect((await cliente.query("select id from user_action_logs where recurso_id=$1 and acao='restricoes.inativar'", [concorrenteId])).rows).toHaveLength(1);
    await cliente.query("update avaliacoes_restricoes_pacientes set situacao='restricoes_registradas', revisao=revisao+1 where id=$1", [avaliacaoRollback.rows[0].id]);
    await cliente.query(`insert into avaliacoes_restricoes_revisoes
      (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
      select tenant_id,paciente_id,id,revisao,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`,
      [avaliacaoRollback.rows[0].id, dados.usuarioId]);
    const avaliacaoAntesInativacao = await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacaoRollback.rows[0].id]);
    const idInativacaoRollback = randomUUID();
    const cifraInativacaoRollback = cifrarConteudoRestricao(crypto, conteudo,
      { ...vinculo, pacienteId: pacienteRollback, restricaoId: idInativacaoRollback, finalidade: 'restricao' });
    await cliente.query(`insert into restricoes_pacientes
      (id,tenant_id,paciente_id,autor_usuario_id,chave_criacao,origem,confirmacao,confirmado_por_usuario_id,confirmado_em,conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','confirmada',$4,now(),$6)`,
      [idInativacaoRollback, tenantP2, pacienteRollback, dados.usuarioId, randomUUID(), cifraInativacaoRollback]);
    await cliente.query(`insert into restricoes_pacientes_revisoes
      (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
      values ($1,$2,$3,1,'confirmacao',$4,$5)`, [tenantP2, pacienteRollback, idInativacaoRollback, dados.usuarioId,
      cifrarConteudoRestricao(crypto, conteudo, { ...vinculo, pacienteId: pacienteRollback, restricaoId: idInativacaoRollback, finalidade: 'revisao_restricao' })]);
    await expect(confirmarComFalha.inativar(usuario, pacienteRollback, idInativacaoRollback, 1, pedido))
      .rejects.toMatchObject({ status: 500, message: 'Operação indisponível.' });
    expect((await cliente.query('select estado,revisao,conteudo_criptografado from restricoes_pacientes where id=$1', [idInativacaoRollback])).rows)
      .toEqual([{ estado: 'ativa', revisao: 1, conteudo_criptografado: cifraInativacaoRollback }]);
    expect((await cliente.query('select situacao,revisao,confirmado_por_usuario_id,confirmado_em,vence_em from avaliacoes_restricoes_pacientes where id=$1', [avaliacaoRollback.rows[0].id])).rows)
      .toEqual(avaliacaoAntesInativacao.rows);
    expect((await cliente.query('select numero from restricoes_pacientes_revisoes where restricao_id=$1', [idInativacaoRollback])).rows).toEqual([{ numero: 1 }]);
    expect((await cliente.query('select numero from avaliacoes_restricoes_revisoes where avaliacao_id=$1 order by numero', [avaliacaoRollback.rows[0].id])).rows).toEqual([{ numero: 1 }, { numero: 2 }]);
    expect((await cliente.query('select id from user_action_logs where recurso_id=any($1::uuid[])', [[idInativacaoRollback, avaliacaoRollback.rows[0].id]])).rows).toEqual([]);
    let liberarTransferencia!: () => void, avisarLeitura!: () => void;
    const aguardandoTransferencia = new Promise<void>(resolve => { liberarTransferencia = resolve; });
    const leituraPronta = new Promise<void>(resolve => { avisarLeitura = resolve; });
    const executorLeituraTransferencia = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
      const resposta = await fn(g); avisarLeitura(); await aguardandoTransferencia; return resposta;
    }) };
    const leituraAntesTransferencia = new ServicoLeituraRestricao(executorLeituraTransferencia as ExecutorTenant, crypto, concessoes)
      .consultar(usuario, casoLeitura.paciente, casoLeitura.restricaoId);
    try {
      await Promise.race([leituraPronta, leituraAntesTransferencia.then(() => { throw new Error('Leitura encerrou cedo.'); })]);
      await cliente.query("set lock_timeout = '200ms'");
      await expect(cliente.query('update pacientes set profissional_responsavel_id=$1 where id=$2', [outro.profissionalId, casoLeitura.paciente]))
        .rejects.toMatchObject({ code: '55P03' });
    } finally {
      liberarTransferencia(); await leituraAntesTransferencia; await cliente.query('reset lock_timeout');
    }
    let liberarMudanca!: () => void, avisarMudanca!: (pid: number) => void, avisarLeituraMudanca!: (pid: number) => void;
    const esperaMudanca = new Promise<void>(resolve => { liberarMudanca = resolve; });
    const mudancaPronta = new Promise<number>(resolve => { avisarMudanca = resolve; });
    const leituraMudancaPronta = new Promise<number>(resolve => { avisarLeituraMudanca = resolve; });
    const mudanca = executorTenant.executar(tenantP2, async g => {
      await g.query("set local statement_timeout = '12s'"); const pid = await g.query('select pg_backend_pid()::int as pid');
      await g.query('update pacientes set profissional_responsavel_id=$1 where id=$2', [outro.profissionalId, casoLeitura.paciente]);
      avisarMudanca(pid[0].pid as number); await esperaMudanca;
    });
    const executorLeituraMudanca = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
      await g.query("set local statement_timeout = '12s'"); await g.query("set local lock_timeout = '10s'");
      const pid = await g.query('select pg_backend_pid()::int as pid'); avisarLeituraMudanca(pid[0].pid as number); return fn(g);
    }) };
    let leituraAguardandoMudanca: Promise<PromiseSettledResult<unknown>[]> | undefined;
    try {
      const pidEscritor = await limitarEsperaInicial(Promise.race([mudancaPronta, mudanca.then(() => { throw new Error('Transferência encerrou cedo.'); })]));
      const chamada = new ServicoLeituraRestricao(executorLeituraMudanca as ExecutorTenant, crypto, concessoes).consultar(usuario, casoLeitura.paciente, casoLeitura.restricaoId);
      leituraAguardandoMudanca = Promise.allSettled([chamada]);
      const pid = await limitarEsperaInicial(Promise.race([leituraMudancaPronta, chamada.then(() => { throw new Error('Leitura encerrou cedo.'); })]));
      await esperarBloqueioReal(pid, pidEscritor);
    } finally {
      liberarMudanca();
      const encerradas = await Promise.allSettled([limitarEsperaInicial(mudanca), ...(leituraAguardandoMudanca ? [limitarEsperaInicial(leituraAguardandoMudanca)] : [])]);
      for (const encerrada of encerradas) if (encerrada.status === 'rejected') throw encerrada.reason;
    }
    const [resultadoLeituraTransferida] = await leituraAguardandoMudanca!;
    expect(resultadoLeituraTransferida.status).toBe('rejected');
    if (resultadoLeituraTransferida.status !== 'rejected') throw new Error('Leitura após transferência deveria falhar.');
    expect(resultadoLeituraTransferida.reason).toMatchObject({ status: 403 });
    await cliente.query('update pacientes set profissional_responsavel_id=$1 where id=$2', [dados.profissionalId, casoLeitura.paciente]);
    await expect(leitura.consultar(usuario, casoLeitura.paciente, casoLeitura.restricaoId)).resolves.toMatchObject({ id: casoLeitura.restricaoId, revisao: 1 });
    let liberar!: () => void;
    let avisar!: () => void;
    const aguardando = new Promise<void>(resolve => { liberar = resolve; });
    const autorizado = new Promise<void>(resolve => { avisar = resolve; });
    const executorLeituraPausada = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
      const resposta = await fn(g); avisar(); await aguardando; return resposta;
    }) };
    const transacao = new ServicoLeituraRestricao(executorLeituraPausada as ExecutorTenant, crypto, concessoes)
      .consultar(usuario, casoLeitura.paciente, casoLeitura.restricaoId);
    try {
      await Promise.race([autorizado, transacao.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      await cliente.query("set lock_timeout = '200ms'");
      await expect(cliente.query(`update concessoes_permissao_usuario set revogada_por=$1, revogada_em=clock_timestamp()
        where id=$2`, [dados.usuarioId, linha.rows[0].id])).rejects.toMatchObject({ code: '55P03' });
    } finally {
      liberar();
      await transacao;
      await cliente.query('reset lock_timeout');
    }
    let liberarRevogacao!: () => void, avisarRevogacao!: (pid: number) => void, avisarLeituraRevogada!: (pid: number) => void;
    const esperaRevogacao = new Promise<void>(resolve => { liberarRevogacao = resolve; });
    const revogacaoPronta = new Promise<number>(resolve => { avisarRevogacao = resolve; });
    const leituraRevogadaPronta = new Promise<number>(resolve => { avisarLeituraRevogada = resolve; });
    const revogacao = executorTenant.executar(tenantP2, async g => {
      await g.query("set local statement_timeout = '12s'");
      const pid = await g.query('select pg_backend_pid()::int as pid');
      await g.query('update concessoes_permissao_usuario set revogada_por=$1, revogada_em=clock_timestamp() where id=$2', [dados.usuarioId, linha.rows[0].id]);
      avisarRevogacao(pid[0].pid as number); await esperaRevogacao;
    });
    const executorLeituraRevogada = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => {
      await g.query("set local statement_timeout = '12s'"); await g.query("set local lock_timeout = '10s'");
      const pid = await g.query('select pg_backend_pid()::int as pid'); avisarLeituraRevogada(pid[0].pid as number); return fn(g);
    }) };
    let leituraAguardandoRevogacao: Promise<PromiseSettledResult<unknown>[]> | undefined;
    try {
      const pidEscritor = await limitarEsperaInicial(Promise.race([revogacaoPronta, revogacao.then(() => { throw new Error('Revogação encerrou cedo.'); })]));
      const chamada = new ServicoLeituraRestricao(executorLeituraRevogada as ExecutorTenant, crypto, concessoes).consultar(usuario, casoLeitura.paciente, casoLeitura.restricaoId);
      leituraAguardandoRevogacao = Promise.allSettled([chamada]);
      const pid = await limitarEsperaInicial(Promise.race([leituraRevogadaPronta, chamada.then(() => { throw new Error('Leitura encerrou cedo.'); })]));
      await esperarBloqueioReal(pid, pidEscritor);
    } finally {
      liberarRevogacao();
      const encerradas = await Promise.allSettled([limitarEsperaInicial(revogacao), ...(leituraAguardandoRevogacao ? [limitarEsperaInicial(leituraAguardandoRevogacao)] : [])]);
      for (const encerrada of encerradas) if (encerrada.status === 'rejected') throw encerrada.reason;
    }
    const [resultadoLeituraRevogada] = await leituraAguardandoRevogacao!;
    expect(resultadoLeituraRevogada.status).toBe('rejected');
    if (resultadoLeituraRevogada.status !== 'rejected') throw new Error('Leitura após revogação deveria falhar.');
    expect(resultadoLeituraRevogada.reason).toMatchObject({ status: 403 });
    await expect(conferir(dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(reconfirmar.registrarSemAlteracaoIndividual(usuario, dados.pacienteId, pedidoIndividual)).rejects.toMatchObject({ status: 403 });
    await expect(leitura.consultar(usuario, casoLeitura.paciente, casoLeitura.restricaoId)).rejects.toMatchObject({ status: 403, message: 'Operação não autorizada.' });
  }, 120_000);

  it('P2c: profissional analisa e decide pedidos do paciente com concessão, carteira e RLS real', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenant = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenant, 'Prova P2c sintetica', `prova-p2c-${tenant}`]);
    const dados = await prepararDadosRepresentativos(tenant, `p2c-${randomUUID()}`);
    const outro = await prepararDadosRepresentativos(tenant, `p2c-outro-${randomUUID()}`);
    const ator: UsuarioAutenticado = { tenantId: tenant, usuarioId: dados.usuarioId, papel: 'Professional', emailHash: '', permissoes: [] };
    const atorOutro: UsuarioAutenticado = { tenantId: tenant, usuarioId: outro.usuarioId, papel: 'Professional', emailHash: '', permissoes: [] };
    const concessoes = new ServicoConcessoesPermissao(executorTenant);
    const crypto = new CriptografiaDadosSensiveis();
    const registro = new ServicoRegistroPendenciaRestricao(executorTenant, crypto);
    const confirmar = new ServicoConfirmacaoRestricao(executorTenant, crypto, concessoes);
    const solicitacoes = new ServicoSolicitacoesRestricao(executorTenant, crypto, concessoes);
    const conteudo = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'alimento', id: 'alvo-sintetico' } };
    const restricao = await registro.registrar(ator, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo }) as { id: string };
    // Pedido do paciente gravado como a P2d gravará: conteúdo cifrado e vinculado à linha (revisão 1).
    const criarPedido = async (paciente: string, itens = ['i1', 'i2']) => {
      const id = randomUUID();
      await comoTenant(tenant);
      await cliente!.query(`insert into solicitacoes_restricoes_pacientes (id,tenant_id,paciente_id,restricao_id,tipo,autor_usuario_id,chave_criacao,conteudo_criptografado)
        values ($1,$2,$3,$4,'correcao',$5,$6,$7)`, [id, tenant, paciente, restricao.id, dados.usuarioId, randomUUID(),
        cifrarCampo(crypto, 'solicitacoes_restricoes_pacientes.conteudo_criptografado', { itens: itens.map(item => ({ item, texto: `Texto sintético ${item}` })) },
          { tenantId: tenant, pacienteId: paciente, registroId: id, revisao: 1 })]);
      return id;
    };
    const pedido = await criarPedido(dados.pacienteId);
    // Sem concessão clínica: 403 e nada muda.
    await expect(solicitacoes.listar(ator, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(solicitacoes.iniciarAnalise(ator, dados.pacienteId, pedido, 1)).rejects.toMatchObject({ status: 403 });
    await comoTenant(tenant);
    for (const u of [dados.usuarioId, outro.usuarioId]) await cliente.query(`insert into concessoes_permissao_usuario
      (tenant_id, usuario_id, permissao, concedida_por, motivo) values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenant, u]);
    // Com concessão, mas paciente de outra carteira ou de outro tenant: 403.
    await expect(solicitacoes.iniciarAnalise(atorOutro, dados.pacienteId, pedido, 1)).rejects.toMatchObject({ status: 403 });
    await expect(solicitacoes.listar(ator, pacienteIdTenantB)).rejects.toMatchObject({ status: 403 });
    // Pedido de um paciente não é alcançável pela rota de outro paciente, mesmo autorizado para este.
    await expect(solicitacoes.iniciarAnalise(atorOutro, outro.pacienteId, pedido, 1)).rejects.toMatchObject({ status: 403 });
    await expect(solicitacoes.iniciarAnalise(ator, dados.pacienteId, pedido, 1)).resolves.toEqual({ id: pedido, revisao: 2, estado: 'em_analise' });
    await expect(solicitacoes.iniciarAnalise(ator, dados.pacienteId, pedido, 1)).rejects.toMatchObject({ status: 409 });
    const parcial = (revisaoResultante: number, extra: Record<string, unknown> = {}) => ({ estadoFinal: 'parcial', explicacaoPaciente: 'Atualizamos um item e mantivemos o outro.',
      justificativaInterna: 'CANARIO_JUSTIFICATIVA_INTERNA', alterados: [{ item: 'i1', restricaoId: restricao.id, revisaoResultante }], inalterados: ['i2'], ...extra });
    // A revisão de criação é ANTERIOR ao pedido: não pode ser apresentada como resultado dele.
    await expect(solicitacoes.decidir(ator, dados.pacienteId, pedido, 2, parcial(1))).rejects.toMatchObject({ status: 409 });
    // Desfecho que não responde a todos os itens do pedido.
    await expect(solicitacoes.decidir(ator, dados.pacienteId, pedido, 2, parcial(1, { inalterados: [], estadoFinal: 'atendida' }))).rejects.toMatchObject({ status: 400 });
    // A operação clínica autorizada acontece depois do pedido; só então o desfecho pode citá-la.
    await expect(confirmar.confirmar(ator, dados.pacienteId, restricao.id, 1)).resolves.toMatchObject({ revisao: 2 });
    await comoTenant(tenant);
    const auditoriasAntes = await cliente.query<{ n: number }>('select count(*)::int n from user_action_logs where tenant_id=$1', [tenant]);
    const corrida = await Promise.allSettled([
      solicitacoes.decidir(ator, dados.pacienteId, pedido, 2, parcial(2)),
      solicitacoes.decidir(ator, dados.pacienteId, pedido, 2, parcial(2))
    ]);
    expect(corrida.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(corrida.find(r => r.status === 'rejected')).toMatchObject({ reason: { status: 409 } });
    await comoTenant(tenant);
    const linha = (await cliente.query(`select estado, revisao, decidido_por_usuario_id, decidido_em is not null as decidida,
      justificativa_interna_criptografada as j, desfecho_criptografado as d from solicitacoes_restricoes_pacientes where id=$1`, [pedido])).rows[0];
    expect(linha).toMatchObject({ estado: 'parcial', revisao: 3, decidido_por_usuario_id: dados.usuarioId, decidida: true });
    const vinculo = { tenantId: tenant, pacienteId: dados.pacienteId, registroId: pedido, revisao: 3 };
    expect(decifrarCampo(crypto, 'solicitacoes_restricoes_pacientes.desfecho_criptografado', linha.d, vinculo))
      .toEqual({ estadoFinal: 'parcial', alterados: [{ item: 'i1', restricaoId: restricao.id, revisaoResultante: 2 }], inalterados: ['i2'] });
    expect(Buffer.from(linha.j).toString('latin1')).not.toContain('CANARIO_JUSTIFICATIVA_INTERNA');
    // A decisão não altera a restrição: ela segue na revisão da operação clínica.
    expect((await cliente.query('select revisao, confirmacao from restricoes_pacientes where id=$1', [restricao.id])).rows).toEqual([{ revisao: 2, confirmacao: 'confirmada' }]);
    expect((await cliente.query('select acao, metadados from user_action_logs where recurso_id=$1 order by acao', [pedido])).rows).toEqual([
      { acao: 'restricoes.solicitacao_decidir', metadados: {} }, { acao: 'restricoes.solicitacao_iniciar_analise', metadados: {} }]);
    expect((await cliente.query<{ n: number }>('select count(*)::int n from user_action_logs where tenant_id=$1', [tenant])).rows[0].n).toBe(auditoriasAntes.rows[0].n + 1);
    // O trigger da 1083 impede transição fora da tabela e alteração de pedido terminal, mesmo por SQL direto.
    const outroPedido = await criarPedido(dados.pacienteId);
    await expect(cliente.query("update solicitacoes_restricoes_pacientes set estado='recusada', revisao=2 where id=$1", [outroPedido])).rejects.toMatchObject({ code: '23514' });
    await expect(cliente.query('update solicitacoes_restricoes_pacientes set revisao=4 where id=$1', [pedido])).rejects.toMatchObject({ code: '23514' });
    // Lista do profissional: pedido decifrado e decisão com justificativa interna (só para ele).
    const lista = await solicitacoes.listar(ator, dados.pacienteId) as Array<Record<string, unknown>>;
    expect(lista.map(i => i.id).sort()).toEqual([pedido, outroPedido].sort());
    expect(lista.find(i => i.id === pedido)).toMatchObject({ estado: 'parcial', justificativaInterna: 'CANARIO_JUSTIFICATIVA_INTERNA',
      explicacaoPaciente: 'Atualizamos um item e mantivemos o outro.', pedido: { itens: [{ item: 'i1', texto: 'Texto sintético i1' }, { item: 'i2', texto: 'Texto sintético i2' }] } });
    // Projeção do portal (a rota vem com a P2d): sem justificativa interna nem estado interno.
    const portal = projetarSolicitacaoPortal(lista.find(i => i.id === pedido) as never);
    expect(portal).toMatchObject({ id: pedido, chaveTexto: 'restricoes.solicitacao.parcial', explicacao: 'Atualizamos um item e mantivemos o outro.' });
    expect(JSON.stringify(portal)).not.toMatch(/CANARIO_|"estado"/);
    // Outro tenant não enxerga as solicitações nem por SQL direto (RLS).
    await comoTenant(tenantB);
    expect((await cliente.query('select id from solicitacoes_restricoes_pacientes where id=$1', [pedido])).rows).toEqual([]);
  }, 120_000);

  it('P2d-2: colaborador com carteira delegada registra pendência, lê só a própria e perde o acesso ao revogar, sob RLS e locks reais', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenant = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenant, 'Prova P2d-2 sintetica', `prova-p2d2-${tenant}`]);
    const dados = await prepararDadosRepresentativos(tenant, `p2d2-${randomUUID()}`);
    const outro = await prepararDadosRepresentativos(tenant, `p2d2-outro-${randomUUID()}`);
    const criarUsuario = async (t: string, role: string) => {
      await comoTenant(t);
      return (await cliente!.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
        values ($1, $2, $3, 'prova-rls-senha', $4) returning id`, [t, `prova-p2d2-${randomUUID()}`, new CriptografiaDadosSensiveis().criptografar(`p2d2-${randomUUID()}@example.test`), role])).rows[0].id;
    };
    const colaboradorId = await criarUsuario(tenant, 'Collaborator');
    const colaboradorOutroTenant = await criarUsuario(tenantB, 'Collaborator');
    const titular: UsuarioAutenticado = { tenantId: tenant, usuarioId: dados.usuarioId, papel: 'Professional', emailHash: '', permissoes: [] };
    const titularOutro: UsuarioAutenticado = { tenantId: tenant, usuarioId: outro.usuarioId, papel: 'Professional', emailHash: '', permissoes: [] };
    const colaborador: UsuarioAutenticado = { tenantId: tenant, usuarioId: colaboradorId, papel: 'Collaborator', emailHash: '', permissoes: [] };
    const crypto = new CriptografiaDadosSensiveis();
    const concessoes = new ServicoConcessoesPermissao(executorTenant);
    const delegacoes = new ServicoDelegacoesCarteira(executorTenant, new CriptografiaDadosSensiveis());
    const registro = new ServicoRegistroPendenciaRestricao(executorTenant, crypto);
    const leitura = new ServicoLeituraRestricao(executorTenant, crypto, concessoes);
    const confirmar = new ServicoConfirmacaoRestricao(executorTenant, crypto, concessoes);
    const conteudo = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'alimento', id: 'alvo-sintetico' } };
    const pendencia = (u: UsuarioAutenticado, paciente: string, r = registro) => r.registrar(u, paciente, { chaveCriacao: randomUUID(), conteudo }) as Promise<{ id: string }>;
    const ativas = async () => { await comoTenant(tenant); return (await cliente!.query('select id, revogada_por from delegacoes_carteira_profissional where colaborador_usuario_id=$1 and revogada_em is null', [colaboradorId])).rows; };

    // Sem delegação: o colaborador não registra nem lê.
    await expect(pendencia(colaborador, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    // Alvos inelegíveis: o próprio titular, um Professional, um colaborador de outro tenant (invisível sob RLS).
    for (const alvo of [dados.usuarioId, outro.usuarioId, colaboradorOutroTenant]) await expect(delegacoes.conceder(titular, alvo)).rejects.toMatchObject({ status: 403 });
    // Concessões simultâneas deixam uma única delegação vigente.
    const corrida = await Promise.allSettled([delegacoes.conceder(titular, colaboradorId), delegacoes.conceder(titular, colaboradorId)]);
    expect(corrida.some(r => r.status === 'fulfilled')).toBe(true);
    for (const r of corrida) if (r.status === 'rejected') expect(r.reason).toMatchObject({ status: 409 });
    const vigentes = await ativas(); expect(vigentes).toHaveLength(1);
    await expect(delegacoes.conceder(titular, colaboradorId)).resolves.toMatchObject({ id: vigentes[0].id, colaboradorUsuarioId: colaboradorId });
    expect((await cliente.query('select acao, metadados from user_action_logs where recurso_id=$1', [vigentes[0].id])).rows)
      .toEqual([{ acao: 'carteira.delegacao.conceder', metadados: {} }]);
    expect(await delegacoes.listar(titularOutro)).toEqual([]);
    await expect(delegacoes.revogar(titularOutro, vigentes[0].id)).rejects.toMatchObject({ status: 403 });

    // Com delegação: registra pendência na carteira do titular (origem colaborador), não na de outro profissional.
    const propria = await pendencia(colaborador, dados.pacienteId);
    await comoTenant(tenant);
    expect((await cliente.query('select origem, confirmacao, autor_usuario_id from restricoes_pacientes where id=$1', [propria.id])).rows)
      .toEqual([{ origem: 'colaborador', confirmacao: 'pendente', autor_usuario_id: colaboradorId }]);
    await expect(pendencia(colaborador, outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(pendencia(colaborador, pacienteIdTenantB)).rejects.toMatchObject({ status: 403 });
    // Lê só o que ele mesmo registrou; a restrição do titular é indistinguível de inexistente.
    await expect(leitura.consultarAutoria(colaborador, dados.pacienteId, propria.id)).resolves.toMatchObject({ id: propria.id, origem: 'colaborador', conteudo });
    const doTitular = await pendencia(titular, dados.pacienteId);
    await expect(leitura.consultarAutoria(colaborador, dados.pacienteId, doTitular.id)).rejects.toMatchObject({ status: 403 });
    // Delegação nunca dá ação clínica, mesmo com linha de concessão forjada no banco.
    await comoTenant(tenant);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $3, 'habilitacao_administrativa')`, [tenant, colaboradorId, dados.usuarioId]);
    await expect(confirmar.confirmar(colaborador, dados.pacienteId, propria.id, 1)).rejects.toMatchObject({ status: 403 });
    await expect(leitura.consultar(colaborador, dados.pacienteId, propria.id)).rejects.toMatchObject({ status: 403 });

    // Troca de responsável: a delegação segue a carteira ATUAL.
    await comoTenant(tenant);
    await cliente.query('update pacientes set profissional_responsavel_id=$2 where id=$1', [dados.pacienteId, outro.profissionalId]);
    await expect(pendencia(colaborador, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(leitura.consultarAutoria(colaborador, dados.pacienteId, propria.id)).rejects.toMatchObject({ status: 403 });
    await cliente.query('update pacientes set profissional_responsavel_id=$2 where id=$1', [dados.pacienteId, dados.profissionalId]);
    await expect(pendencia(colaborador, dados.pacienteId)).resolves.toMatchObject({ revisao: 1 });
    // Troca CONCORRENTE: a leitura prévia vê o responsável antigo, mas o lock final do paciente reavalia a carteira
    // depois do commit da troca e nega (falha fechado).
    let liberarTroca!: () => void, avisarTroca!: (pid: number) => void;
    const esperaTroca = new Promise<void>(r => { liberarTroca = r; }), trocaPronta = new Promise<number>(r => { avisarTroca = r; });
    const troca = executorTenant.executar(tenant, async g => {
      await g.query('update pacientes set profissional_responsavel_id=$2 where id=$1', [dados.pacienteId, outro.profissionalId]);
      avisarTroca((await g.query('select pg_backend_pid()::int as pid'))[0].pid as number); await esperaTroca;
    });
    let escritaDuranteTroca: Promise<unknown> | undefined;
    try {
      const pidTroca = await Promise.race([trocaPronta, troca.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      escritaDuranteTroca = pendencia(colaborador, dados.pacienteId).then(() => 'permitida', e => e);
      for (let i = 0; ; i++) {
        const b = await cliente.query<{ bloqueada: boolean }>('select exists(select 1 from pg_stat_activity a where $1 = any(pg_blocking_pids(a.pid))) as bloqueada', [pidTroca]);
        if (b.rows[0].bloqueada) break;
        if (i > 200) throw new Error('A escrita não chegou ao lock do paciente.');
        await new Promise(r => setTimeout(r, 25));
      }
    } finally { liberarTroca(); await troca; }
    expect(await escritaDuranteTroca).toMatchObject({ status: 403 });
    await comoTenant(tenant);
    await cliente.query('update pacientes set profissional_responsavel_id=$2 where id=$1', [dados.pacienteId, dados.profissionalId]);

    // Corrida 1: escrita do colaborador em curso → a revogação espera (lock_timeout curto prova o bloqueio).
    let liberar!: () => void, avisar!: () => void;
    const espera = new Promise<void>(r => { liberar = r; }), pronta = new Promise<void>(r => { avisar = r; });
    const segura = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => { const r = await fn(g); avisar(); await espera; return r; }) };
    const prazo = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => { await g.query("set local lock_timeout = '200ms'"); return fn(g); }) };
    const escrita = pendencia(colaborador, dados.pacienteId, new ServicoRegistroPendenciaRestricao(segura as ExecutorTenant, crypto));
    try {
      await Promise.race([pronta, escrita.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      await expect(new ServicoDelegacoesCarteira(prazo as ExecutorTenant, new CriptografiaDadosSensiveis()).revogar(titular, vigentes[0].id)).rejects.toMatchObject({ status: 409 });
    } finally { liberar(); await escrita; }
    expect(await ativas()).toHaveLength(1);

    // Corrida 2: revogação em curso → a escrita espera e, depois do commit, é negada (relê sob lock).
    let liberarRev!: () => void, avisarRev!: () => void;
    const esperaRev = new Promise<void>(r => { liberarRev = r; }), prontaRev = new Promise<void>(r => { avisarRev = r; });
    const seguraRev = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => { const r = await fn(g); avisarRev(); await esperaRev; return r; }) };
    const revogacao = new ServicoDelegacoesCarteira(seguraRev as ExecutorTenant, new CriptografiaDadosSensiveis()).revogar(titular, vigentes[0].id);
    try {
      await Promise.race([prontaRev, revogacao.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      await expect(pendencia(colaborador, dados.pacienteId, new ServicoRegistroPendenciaRestricao(prazo as ExecutorTenant, crypto))).rejects.toMatchObject({ status: 409 });
    } finally { liberarRev(); await revogacao; }
    expect(await ativas()).toEqual([]);
    await expect(pendencia(colaborador, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(leitura.consultarAutoria(colaborador, dados.pacienteId, propria.id)).rejects.toMatchObject({ status: 403 });
    await expect(delegacoes.revogar(titular, vigentes[0].id)).resolves.toEqual({ id: vigentes[0].id, revogada: true });
    expect((await cliente.query('select acao from user_action_logs where recurso_id=$1 order by acao', [vigentes[0].id])).rows.map(r => r.acao))
      .toEqual(['carteira.delegacao.conceder', 'carteira.delegacao.revogar']);
    // A linha revogada é histórico: nem o runtime a reabre.
    await comoTenant(tenant);
    await expect(cliente.query('update delegacoes_carteira_profissional set revogada_por=null, revogada_em=null where id=$1', [vigentes[0].id])).rejects.toMatchObject({ code: '23514' });

    // Nova delegação; desativar o colaborador (cascata Auth-2) derruba a delegação e o acesso.
    const nova = await delegacoes.conceder(titular, colaboradorId);
    await expect(pendencia(colaborador, dados.pacienteId)).resolves.toMatchObject({ revisao: 1 });
    await executorTenant.executar(tenant, async g => {
      await g.query('update usuarios set ativo=false where id=$1', [colaboradorId]);
      await revogarDelegacoesPorAlteracaoAcesso(g, tenant, colaboradorId, dados.usuarioId);
    });
    await comoTenant(tenant);
    expect((await cliente.query('select revogada_por, revogada_em is not null as revogada from delegacoes_carteira_profissional where id=$1', [nova.id])).rows)
      .toEqual([{ revogada_por: dados.usuarioId, revogada: true }]);
    // Uma auditoria por delegação revogada, com o id certo (UPDATE ... RETURNING via query() devolve [linhas, contagem]).
    expect((await cliente.query("select recurso_id from user_action_logs where tenant_id=$1 and acao='carteira.delegacao.revogar_por_alteracao_acesso'", [tenant])).rows)
      .toEqual([{ recurso_id: nova.id }]);
    await cliente.query('update usuarios set ativo=true where id=$1', [colaboradorId]);
    await expect(pendencia(colaborador, dados.pacienteId)).rejects.toMatchObject({ status: 403 });

    // Titular desativado: mesmo com a delegação vigente no registro, a leitura sob lock nega.
    await delegacoes.conceder(titular, colaboradorId);
    await comoTenant(tenant);
    await cliente.query('update usuarios set ativo=false where id=$1', [dados.usuarioId]);
    await expect(pendencia(colaborador, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(delegacoes.listar(titular)).rejects.toMatchObject({ status: 403 });
    await cliente.query('update usuarios set ativo=true where id=$1', [dados.usuarioId]);
    // Arquivar o titular durante uma escrita do colaborador: espera o commit, sem 500; depois a delegação está revogada
    // pelo ator real e o acesso cai (restaurar não a revive).
    let liberarArq!: () => void, avisarArq!: () => void;
    const esperaArq = new Promise<void>(r => { liberarArq = r; }), prontaArq = new Promise<void>(r => { avisarArq = r; });
    const seguraArq = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => { const r = await fn(g); avisarArq(); await esperaArq; return r; }) };
    const escritaArq = pendencia(colaborador, dados.pacienteId, new ServicoRegistroPendenciaRestricao(seguraArq as ExecutorTenant, crypto));
    const profissionaisServico = new ServicoProfissionais(executorTenant, crypto, {} as never);
    let arquivamento: Promise<unknown> | undefined;
    try {
      await Promise.race([prontaArq, escritaArq.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      arquivamento = profissionaisServico.arquivar(tenant, dados.profissionalId, outro.usuarioId);
      await new Promise(r => setTimeout(r, 200));
    } finally { liberarArq(); await escritaArq; }
    await expect(arquivamento).resolves.toBeUndefined();
    await comoTenant(tenant);
    expect((await cliente.query('select revogada_por from delegacoes_carteira_profissional where colaborador_usuario_id=$1 and profissional_id=$2 order by concedida_em desc limit 1',
      [colaboradorId, dados.profissionalId])).rows).toEqual([{ revogada_por: outro.usuarioId }]);
    await profissionaisServico.restaurar(tenant, dados.profissionalId);
    expect(await ativas()).toEqual([]);
    await expect(pendencia(colaborador, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    // Outro tenant não enxerga a delegação nem por SQL direto (RLS).
    await comoTenant(tenantB);
    expect((await cliente.query('select id from delegacoes_carteira_profissional where colaborador_usuario_id=$1', [colaboradorId])).rows).toEqual([]);
  }, 120_000);

  it('R4-F06-04: ficha eliminada (DELETED), não arquivada e ainda na carteira, fica fora da equipe; RETENTION_HELD continua acessível, sob RLS e locks reais', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenant = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenant, 'Prova R4-F06-04 sintetica', `prova-f0604-${tenant}`]);
    const dados = await prepararDadosRepresentativos(tenant, `f0604-${randomUUID()}`);
    await comoTenant(tenant);
    const colaboradorId = (await cliente.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
      values ($1, $2, $3, 'prova-rls-senha', 'Collaborator') returning id`, [tenant, `prova-f0604-${randomUUID()}`,
      new CriptografiaDadosSensiveis().criptografar(`f0604-${randomUUID()}@example.test`)])).rows[0].id;
    const titular: UsuarioAutenticado = { tenantId: tenant, usuarioId: dados.usuarioId, papel: 'Professional', emailHash: '', permissoes: [] };
    const colaborador: UsuarioAutenticado = { tenantId: tenant, usuarioId: colaboradorId, papel: 'Collaborator', emailHash: '', permissoes: [] };
    const crypto = new CriptografiaDadosSensiveis();
    const concessoes = new ServicoConcessoesPermissao(executorTenant);
    const registro = new ServicoRegistroPendenciaRestricao(executorTenant, crypto);
    const leitura = new ServicoLeituraRestricao(executorTenant, crypto, concessoes);
    const confirmar = new ServicoConfirmacaoRestricao(executorTenant, crypto, concessoes);
    await new ServicoDelegacoesCarteira(executorTenant, new CriptografiaDadosSensiveis()).conceder(titular, colaboradorId);
    await comoTenant(tenant);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenant, dados.usuarioId]);
    const conteudo = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Item sintético' };
    const pendencia = (u: UsuarioAutenticado) => registro.registrar(u, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo }) as Promise<{ id: string }>;
    const estado = async (status: string) => {
      await comoTenant(tenant);
      await cliente!.query(status === 'DELETED' ? 'update pacientes set status_ciclo_vida=$2, deleted_at=now() where id=$1'
        : 'update pacientes set status_ciclo_vida=$2 where id=$1', [dados.pacienteId, status]);
      expect((await cliente!.query('select arquivado_em, profissional_responsavel_id from pacientes where id=$1', [dados.pacienteId])).rows)
        .toEqual([{ arquivado_em: null, profissional_responsavel_id: dados.profissionalId }]);
    };
    const existente = await pendencia(titular);

    // Guarda do prontuário: a ficha continua acessível à equipe.
    await estado('RETENTION_HELD');
    await expect(pendencia(titular)).resolves.toMatchObject({ revisao: 1 });
    const doColaborador = await pendencia(colaborador);
    expect(doColaborador).toMatchObject({ revisao: 1 });
    await expect(leitura.consultar(titular, dados.pacienteId, existente.id)).resolves.toMatchObject({ id: existente.id });
    // Leituras de autoria do colaborador delegado (revisão Codex, achado 3) também seguem acessíveis.
    await expect(leitura.consultarAutoria(colaborador, dados.pacienteId, doColaborador.id)).resolves.toMatchObject({ id: doColaborador.id });
    const autoria = await leitura.listar(colaborador, dados.pacienteId);
    expect(autoria.escopo).toBe('autoria');
    expect((autoria.itens as Array<{ id: string }>).map(i => i.id)).toContain(doColaborador.id);

    // Eliminada: mesmo sem arquivar e com o mesmo responsável, nenhum caminho da equipe a alcança por id.
    await estado('DELETED');
    // Avaliação global elegível (revisão Codex, achado 3 da re-revisão): `sem_restricoes_confirmadas` com histórico arma a
    // invalidação condicional que `confirmar` e `registrar` fariam no caminho autorizado; a recusa precisa deixá-la intacta.
    await comoTenant(tenant);
    const avaliacaoId = (await cliente.query<{ id: string }>(`insert into avaliacoes_restricoes_pacientes
      (tenant_id,paciente_id,situacao,confirmado_por_usuario_id,confirmado_em,vence_em)
      values ($1,$2,'sem_restricoes_confirmadas',$3,now(),now() + interval '10 days') returning id`,
      [tenant, dados.pacienteId, dados.usuarioId])).rows[0].id;
    await cliente.query(`insert into avaliacoes_restricoes_revisoes
      (tenant_id,paciente_id,avaliacao_id,numero,situacao,autor_usuario_id,vence_em)
      select tenant_id,paciente_id,id,1,situacao,$2,vence_em from avaliacoes_restricoes_pacientes where id=$1`,
      [avaliacaoId, dados.usuarioId]);
    // Retrato completo antes das recusas: linhas (revisão, estados, conteúdo, data), histórico, avaliação e auditoria do tenant.
    const retrato = async () => {
      await comoTenant(tenant);
      const q = async (sql: string) => (await cliente!.query(sql, [tenant, dados.pacienteId])).rows;
      return {
        restricoes: await q(`select id, revisao, estado, confirmacao, md5(conteudo_criptografado::text) as conteudo, atualizado_em
          from restricoes_pacientes where tenant_id=$1 and paciente_id=$2 order by id`),
        historico: await q(`select restricao_id, numero, evento from restricoes_pacientes_revisoes where tenant_id=$1 and paciente_id=$2
          order by restricao_id, numero`),
        avaliacoes: await q(`select id, revisao, situacao, confirmado_por_usuario_id, confirmado_em, vence_em, atualizado_em
          from avaliacoes_restricoes_pacientes where tenant_id=$1 and paciente_id=$2`),
        historicoAvaliacao: await q(`select avaliacao_id, numero, situacao, vence_em from avaliacoes_restricoes_revisoes
          where tenant_id=$1 and paciente_id=$2 order by numero`),
        auditoria: await q(`select count(*)::int as total from user_action_logs where tenant_id=$1 and $2::uuid is not null`)
      };
    };
    const antes = await retrato();
    expect(antes.restricoes).toHaveLength(3);
    expect(antes.avaliacoes).toMatchObject([{ id: avaliacaoId, revisao: 1, situacao: 'sem_restricoes_confirmadas', confirmado_por_usuario_id: dados.usuarioId }]);
    expect(antes.historicoAvaliacao).toMatchObject([{ avaliacao_id: avaliacaoId, numero: 1, situacao: 'sem_restricoes_confirmadas' }]);
    await expect(leitura.consultar(titular, dados.pacienteId, existente.id)).rejects.toMatchObject({ status: 403 });
    await expect(leitura.listar(titular, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(confirmar.confirmar(titular, dados.pacienteId, existente.id, 1)).rejects.toMatchObject({ status: 403 });
    await expect(pendencia(titular)).rejects.toMatchObject({ status: 403 });
    await expect(pendencia(colaborador)).rejects.toMatchObject({ status: 403 });
    await expect(leitura.consultarAutoria(colaborador, dados.pacienteId, doColaborador.id)).rejects.toMatchObject({ status: 403 });
    await expect(leitura.listar(colaborador, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    // Nenhuma recusa alterou linha, revisão, confirmação, histórico, avaliação ou auditoria.
    expect(await retrato()).toEqual(antes);
  }, 120_000);

  it('P2d-3a: vínculo de representação pela equipe e acesso do paciente no portal, sob RLS e locks reais', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenant = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenant, 'Prova P2d-3a sintetica', `prova-p2d3a-${tenant}`]);
    const dados = await prepararDadosRepresentativos(tenant, `p2d3a-${randomUUID()}`);
    const outro = await prepararDadosRepresentativos(tenant, `p2d3a-outro-${randomUUID()}`);
    const criarUsuario = async (t: string, role: string) => {
      await comoTenant(t);
      return (await cliente!.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
        values ($1, $2, $3, 'prova-rls-senha', $4) returning id`, [t, `prova-p2d3a-${randomUUID()}`, new CriptografiaDadosSensiveis().criptografar(`p2d3a-${randomUUID()}@example.test`), role])).rows[0].id;
    };
    const crypto = new CriptografiaDadosSensiveis();
    const representanteId = await criarUsuario(tenant, 'Patient');
    const contaPacienteId = await criarUsuario(tenant, 'Patient');
    const colaboradorId = await criarUsuario(tenant, 'Collaborator');
    const pacienteOutroTenant = await criarUsuario(tenantB, 'Patient');
    await comoTenant(tenant);
    await cliente.query('update pacientes set usuario_id=$2, nome_criptografado=$3 where id=$1', [dados.pacienteId, contaPacienteId, crypto.criptografar('Paciente sintético A')]);
    await cliente.query('update pacientes set nome_criptografado=$2 where id=$1', [outro.pacienteId, crypto.criptografar('Paciente sintético B')]);
    const comoUsuario = (usuarioId: string, papel: UsuarioAutenticado['papel']): UsuarioAutenticado => ({ tenantId: tenant, usuarioId, papel, emailHash: '', permissoes: [] });
    const titular = comoUsuario(dados.usuarioId, 'Professional'), titularOutro = comoUsuario(outro.usuarioId, 'Professional');
    const colaborador = comoUsuario(colaboradorId, 'Collaborator');
    const representante = comoUsuario(representanteId, 'Patient'), contaPaciente = comoUsuario(contaPacienteId, 'Patient');
    const vinculos = new ServicoVinculosRepresentacao(executorTenant, new CriptografiaDadosSensiveis(), protecaoSemCota);
    const portal = new ServicoPortalRestricoes(executorTenant, crypto);
    const acessar = (u: UsuarioAutenticado, paciente: string, executor: ExecutorTenant = executorTenant!) => executor.executar(tenant, g => autorizarPacientePortal(g, u, paciente, 'leitura'));
    const vigentes = async (paciente: string) => { await comoTenant(tenant); return (await cliente!.query('select id from vinculos_representacao_paciente where paciente_id=$1 and revogado_em is null', [paciente])).rows; };

    // Conta do próprio paciente acessa sem vínculo; o representante ainda não.
    await expect(acessar(contaPaciente, dados.pacienteId)).resolves.toBe('propria');
    await expect(acessar(representante, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(acessar(contaPaciente, outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    // Quem não é da equipe do paciente não registra: outro profissional, colaborador sem delegação.
    await expect(vinculos.registrar(titularOutro, dados.pacienteId, representanteId, 'presencial')).rejects.toMatchObject({ status: 403 });
    await expect(vinculos.registrar(colaborador, dados.pacienteId, representanteId, 'presencial')).rejects.toMatchObject({ status: 403 });
    // Representantes inelegíveis: conta do próprio paciente, colaborador, conta de outro tenant.
    for (const alvo of [contaPacienteId, colaboradorId, pacienteOutroTenant]) await expect(vinculos.registrar(titular, dados.pacienteId, alvo, 'presencial')).rejects.toMatchObject({ status: 403 });
    expect(await vigentes(dados.pacienteId)).toEqual([]);
    // Registros simultâneos deixam um único vínculo vigente.
    const corrida = await Promise.allSettled([vinculos.registrar(titular, dados.pacienteId, representanteId, 'presencial'),
      vinculos.registrar(titular, dados.pacienteId, representanteId, 'presencial')]);
    expect(corrida.some(r => r.status === 'fulfilled')).toBe(true);
    for (const r of corrida) if (r.status === 'rejected') expect(r.reason).toMatchObject({ status: 409 });
    const [vinculoA] = await vigentes(dados.pacienteId); expect(await vigentes(dados.pacienteId)).toHaveLength(1);
    expect((await cliente.query('select acao, metadados from user_action_logs where recurso_id=$1', [vinculoA.id])).rows)
      .toEqual([{ acao: 'representacao.vinculo.registrar', metadados: {} }]);
    // O colaborador delegado também registra (carteira do titular atual), mas não na carteira de outro profissional.
    await new ServicoDelegacoesCarteira(executorTenant, new CriptografiaDadosSensiveis()).conceder(titular, colaboradorId);
    const segundoRep = await criarUsuario(tenant, 'Patient');
    await expect(vinculos.registrar(colaborador, dados.pacienteId, segundoRep, 'documento_apresentado')).resolves.toMatchObject({ representanteUsuarioId: segundoRep });
    await expect(vinculos.registrar(colaborador, outro.pacienteId, representanteId, 'presencial')).rejects.toMatchObject({ status: 403 });
    // Uma conta representa vários pacientes: o titular do outro paciente registra o mesmo representante.
    await vinculos.registrar(titularOutro, outro.pacienteId, representanteId, 'procuracao');
    await expect(acessar(representante, dados.pacienteId)).resolves.toBe('representante');
    await expect(acessar(representante, outro.pacienteId)).resolves.toBe('representante');
    await expect(acessar(representante, pacienteIdTenantB)).rejects.toMatchObject({ status: 403 });
    expect((await portal.listarPacientes(representante)).map(p => [p.pacienteId, p.via, p.nome]).sort())
      .toEqual([[dados.pacienteId, 'representante', 'Paciente sintético A'], [outro.pacienteId, 'representante', 'Paciente sintético B']].sort());
    expect(await portal.listarPacientes(contaPaciente)).toEqual([{ pacienteId: dados.pacienteId, via: 'propria', nome: 'Paciente sintético A' }]);
    // Lista da equipe: só do paciente autorizado.
    expect((await vinculos.listar(titular, dados.pacienteId)).map(v => v.representanteUsuarioId).sort()).toEqual([representanteId, segundoRep].sort());
    await expect(vinculos.listar(titularOutro, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(vinculos.revogar(titularOutro, outro.pacienteId, vinculoA.id)).rejects.toMatchObject({ status: 403 });

    const prazo = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => { await g.query("set local lock_timeout = '200ms'"); return fn(g); }) };
    // Corrida 1: acesso do representante em curso → a revogação espera.
    let liberar!: () => void, avisar!: () => void;
    const espera = new Promise<void>(r => { liberar = r; }), pronta = new Promise<void>(r => { avisar = r; });
    const acesso = executorTenant.executar(tenant, async g => { const r = await autorizarPacientePortal(g, representante, dados.pacienteId, 'leitura'); avisar(); await espera; return r; });
    try {
      await Promise.race([pronta, acesso.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      await expect(new ServicoVinculosRepresentacao(prazo as ExecutorTenant, new CriptografiaDadosSensiveis(), protecaoSemCota).revogar(titular, dados.pacienteId, vinculoA.id)).rejects.toMatchObject({ status: 409 });
    } finally { liberar(); await acesso; }
    // Corrida 2: revogação em curso → o acesso espera e, depois do commit, é negado com o mesmo token.
    let liberarRev!: () => void, avisarRev!: () => void;
    const esperaRev = new Promise<void>(r => { liberarRev = r; }), prontaRev = new Promise<void>(r => { avisarRev = r; });
    const seguraRev = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => { const r = await fn(g); avisarRev(); await esperaRev; return r; }) };
    const revogacao = new ServicoVinculosRepresentacao(seguraRev as ExecutorTenant, new CriptografiaDadosSensiveis(), protecaoSemCota).revogar(titular, dados.pacienteId, vinculoA.id);
    try {
      await Promise.race([prontaRev, revogacao.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      await expect(acessar(representante, dados.pacienteId, prazo as ExecutorTenant)).rejects.toMatchObject({ code: '55P03' });
    } finally { liberarRev(); await revogacao; }
    await expect(acessar(representante, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(acessar(representante, outro.pacienteId)).resolves.toBe('representante');
    expect((await portal.listarPacientes(representante)).map(p => p.pacienteId)).toEqual([outro.pacienteId]);
    await expect(vinculos.revogar(titular, dados.pacienteId, vinculoA.id)).resolves.toEqual({ id: vinculoA.id, revogado: true });
    await comoTenant(tenant);
    await expect(cliente.query('update vinculos_representacao_paciente set revogado_por=null, revogado_em=null where id=$1', [vinculoA.id])).rejects.toMatchObject({ code: '23514' });

    // Cascata: desativar a conta do representante derruba as representações restantes.
    const pacientes = new ServicoPacientes(executorTenant, crypto, {} as ServicoPortalCliente);
    await executorTenant.executar(tenant, async g => {
      await g.query('update usuarios set ativo=false where id=$1', [representanteId]);
      await revogarVinculosPorAlteracaoAcesso(g, tenant, representanteId, outro.usuarioId);
    });
    expect(await vigentes(outro.pacienteId)).toEqual([]);
    await comoTenant(tenant); await cliente.query('update usuarios set ativo=true where id=$1', [representanteId]);
    await expect(acessar(representante, outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    // Desativar a conta do paciente pelo serviço real (decisão do proprietário): caem quem o representa E as
    // representações que essa conta exercia sobre outro paciente.
    await vinculos.registrar(titularOutro, outro.pacienteId, contaPacienteId, 'presencial');
    expect(await vigentes(dados.pacienteId)).toHaveLength(1);
    expect(await vigentes(outro.pacienteId)).toHaveLength(1);
    await pacientes.desativarContaAcesso(tenant, dados.pacienteId, titular);
    expect(await vigentes(dados.pacienteId)).toEqual([]);
    expect(await vigentes(outro.pacienteId)).toEqual([]);
    await expect(acessar(contaPaciente, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(acessar(comoUsuario(segundoRep, 'Patient'), dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    expect((await cliente.query("select count(*)::int n from user_action_logs where tenant_id=$1 and acao='representacao.vinculo.revogar_por_desativacao_conta'", [tenant])).rows[0].n).toBe(1);
    expect((await cliente.query("select count(*)::int n from user_action_logs where tenant_id=$1 and acao like 'representacao.vinculo.revogar_por_%' and recurso_id is null", [tenant])).rows[0].n).toBe(0);
    // Reativar a conta não revive nenhuma representação.
    await comoTenant(tenant); await cliente.query('update usuarios set ativo=true where id=$1', [contaPacienteId]);
    await expect(acessar(comoUsuario(segundoRep, 'Patient'), dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await vinculos.registrar(titular, dados.pacienteId, segundoRep, 'presencial');
    // Arquivar o paciente (serviço real) revoga as representações; restaurar não as revive.
    expect(await vigentes(dados.pacienteId)).toHaveLength(1);
    await pacientes.arquivar(tenant, dados.pacienteId, titular);
    expect(await vigentes(dados.pacienteId)).toEqual([]);
    await comoTenant(tenant); await cliente.query('update pacientes set arquivado_em=null where id=$1', [dados.pacienteId]);
    await expect(acessar(comoUsuario(segundoRep, 'Patient'), dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(acessar(contaPaciente, dados.pacienteId)).resolves.toBe('propria');
    // Ficha duplicada com a mesma conta: desde a 1086 o próprio banco recusa (o código continua falhando fechado).
    await comoTenant(tenant);
    await expect(cliente.query(`insert into pacientes (tenant_id, profissional_responsavel_id, nome_criptografado, usuario_id)
      values ($1, $2, $3, $4)`, [tenant, dados.profissionalId, crypto.criptografar('Ficha duplicada sintética'), contaPacienteId])).rejects.toMatchObject({ code: '23505' });
    await expect(acessar(contaPaciente, dados.pacienteId)).resolves.toBe('propria');
    // Paciente eliminado por LGPD: nem a própria conta acessa, e some do seletor.
    await comoTenant(tenant); await cliente.query("update pacientes set status_ciclo_vida='DELETED', deleted_at=now() where id=$1", [dados.pacienteId]);
    await expect(acessar(contaPaciente, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    expect(await portal.listarPacientes(contaPaciente)).toEqual([]);
    // Outro tenant não enxerga os vínculos nem por SQL direto (RLS).
    await comoTenant(tenantB);
    expect((await cliente.query('select id from vinculos_representacao_paciente where representante_usuario_id=$1', [representanteId])).rows).toEqual([]);
  }, 120_000);

  it('P3-0b: candidatos a colaborador, e-mail nas delegações e busca de representante por e-mail exato, sob RLS reais', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenant = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenant, 'Prova P3-0b sintetica', `prova-p30b-${tenant}`]);
    const dados = await prepararDadosRepresentativos(tenant, `p30b-${randomUUID()}`);
    const outro = await prepararDadosRepresentativos(tenant, `p30b-outro-${randomUUID()}`);
    const crypto = new CriptografiaDadosSensiveis();
    const sufixo = randomUUID().slice(0, 8);
    const em = (nome: string) => `${nome}-${sufixo}@example.test`;
    // Contas sintéticas com e-mail cifrado de verdade e hash de busca real (o mesmo do login).
    const criarUsuario = async (t: string, role: string, email: string, ativo = true) => {
      await comoTenant(t);
      return (await cliente!.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role, ativo)
        values ($1, $2, $3, 'prova-rls-senha', $4, $5) returning id`, [t, crypto.gerarHashBusca(email), crypto.criptografar(email), role, ativo])).rows[0].id;
    };
    const ficha = async (profissionalId: string, usuarioId: string, nome: string, arquivada = false) => {
      await comoTenant(tenant);
      await cliente!.query(`insert into pacientes (tenant_id, profissional_responsavel_id, nome_criptografado, usuario_id, arquivado_em)
        values ($1, $2, $3, $4, $5)`, [tenant, profissionalId, crypto.criptografar(nome), usuarioId, arquivada ? new Date() : null]);
    };
    const colaboradorId = await criarUsuario(tenant, 'Collaborator', em('carla'));
    await criarUsuario(tenant, 'Collaborator', em('inativa'), false);
    await criarUsuario(tenantB, 'Collaborator', em('fora'));
    const contaPacienteId = await criarUsuario(tenant, 'Patient', em('conta'));
    const comFicha = await criarUsuario(tenant, 'Patient', em('helena'));
    const fichaAlheia = await criarUsuario(tenant, 'Patient', em('rita'));
    const fichaArquivada = await criarUsuario(tenant, 'Patient', em('joana'));
    const semFicha = await criarUsuario(tenant, 'Patient', em('pedro'));
    const inativo = await criarUsuario(tenant, 'Patient', em('inativo'), false);
    await criarUsuario(tenantB, 'Patient', em('externo'));
    await comoTenant(tenant);
    await cliente.query('update pacientes set usuario_id=$2 where id=$1', [dados.pacienteId, contaPacienteId]);
    await ficha(dados.profissionalId, comFicha, 'Helena Sintética');
    await ficha(outro.profissionalId, fichaAlheia, 'Rita Sintética');
    await ficha(dados.profissionalId, fichaArquivada, 'Joana Sintética', true);
    const comoUsuario = (usuarioId: string, papel: UsuarioAutenticado['papel'], t: string = tenant): UsuarioAutenticado => ({ tenantId: t, usuarioId, papel, emailHash: '', permissoes: [] });
    const titular = comoUsuario(dados.usuarioId, 'Professional'), titularOutro = comoUsuario(outro.usuarioId, 'Professional');
    const colaborador = comoUsuario(colaboradorId, 'Collaborator');
    const delegacoes = new ServicoDelegacoesCarteira(executorTenant, crypto);
    const vinculos = new ServicoVinculosRepresentacao(executorTenant, crypto, protecaoSemCota);
    const auditorias = async (acao: string) => { await comoTenant(tenant);
      return (await cliente!.query('select usuario_id, recurso_id, metadados from user_action_logs where tenant_id=$1 and acao=$2', [tenant, acao])).rows; };

    // Candidatos: só Collaborators ATIVOS deste tenant (RLS + filtro), pelo e-mail completo; colaborador não lista.
    const candidatos = await delegacoes.candidatos(titular);
    expect(candidatos).toEqual({ itens: [{ usuarioId: colaboradorId, email: em('carla') }], noLimite: false });
    await expect(delegacoes.candidatos(colaborador)).rejects.toMatchObject({ status: 403 });
    expect(await auditorias('carteira.delegacao.candidatos.listar')).toEqual([{ usuario_id: dados.usuarioId, recurso_id: dados.profissionalId, metadados: {} }]);
    // Concessão e lista trazem o e-mail completo do colaborador.
    await expect(delegacoes.conceder(titular, colaboradorId)).resolves.toMatchObject({ colaboradorUsuarioId: colaboradorId, colaboradorEmail: em('carla') });
    expect((await delegacoes.listar(titular)).map(d => [d.colaboradorUsuarioId, d.colaboradorEmail])).toEqual([[colaboradorId, em('carla')]]);

    // Busca por e-mail exato (maiúsculas e espaços normalizados), pela equipe do paciente.
    const buscar = (u: UsuarioAutenticado, email: string, paciente = dados.pacienteId) => vinculos.buscarCandidato(u, paciente, email);
    await expect(buscar(titular, `  ${em('helena').toUpperCase()} `)).resolves
      .toEqual({ candidato: { usuarioId: comFicha, identificacao: { tipo: 'nome_ficha', nome: 'Helena Sintética' } } });
    // Colaborador delegado vê o mesmo (a carteira é a do titular atual do paciente).
    await expect(buscar(colaborador, em('helena'))).resolves.toMatchObject({ candidato: { identificacao: { tipo: 'nome_ficha' } } });
    // Ficha de outra carteira ou arquivada não revela nome: e-mail mascarado.
    await expect(buscar(titular, em('rita'))).resolves.toEqual({ candidato: { usuarioId: fichaAlheia, identificacao: { tipo: 'email_mascarado', email: 'r***@e***.test' } } });
    await expect(buscar(titular, em('joana'))).resolves.toEqual({ candidato: { usuarioId: fichaArquivada, identificacao: { tipo: 'email_mascarado', email: 'j***@e***.test' } } });
    await expect(buscar(titular, em('pedro'))).resolves.toEqual({ candidato: { usuarioId: semFicha, identificacao: { tipo: 'email_mascarado', email: 'p***@e***.test' } } });
    // Mesma resposta para quem não existe e para quem não é elegível (outro tenant, inativo, Collaborator, a própria conta do paciente).
    for (const email of [em('nao-existe'), em('externo'), em('inativo'), em('carla'), em('conta')]) await expect(buscar(titular, email)).resolves.toEqual({ candidato: null });
    expect(inativo).toBeTruthy();
    // Quem não é da equipe do paciente não busca; o tenant do token manda (RLS esconde o paciente de outro tenant).
    await expect(buscar(titularOutro, em('helena'))).rejects.toMatchObject({ status: 403 });
    await expect(buscar(comoUsuario(dados.usuarioId, 'Professional', tenantB), em('helena'))).rejects.toMatchObject({ status: 403 });
    // A auditoria da busca nunca guarda o e-mail nem o hash.
    const buscas = await auditorias('representacao.candidato.buscar');
    expect(buscas.length).toBeGreaterThanOrEqual(9);
    for (const linha of buscas) expect(linha).toMatchObject({ recurso_id: dados.pacienteId, metadados: {} });
    expect(JSON.stringify(buscas)).not.toMatch(/example|@/);

    // Representantes: registrar e listar devolvem a identificação pela mesma regra.
    await expect(vinculos.registrar(titular, dados.pacienteId, comFicha, 'presencial')).resolves.toMatchObject({ identificacao: { tipo: 'nome_ficha', nome: 'Helena Sintética' } });
    await vinculos.registrar(colaborador, dados.pacienteId, semFicha, 'procuracao');
    expect((await vinculos.listar(titular, dados.pacienteId)).map(v => [v.representanteUsuarioId, v.identificacao]).sort())
      .toEqual([[comFicha, { tipo: 'nome_ficha', nome: 'Helena Sintética' }], [semFicha, { tipo: 'email_mascarado', email: 'p***@e***.test' }]].sort());
    // Na carteira do outro profissional, Helena não tem ficha: lá aparece mascarada.
    await vinculos.registrar(titularOutro, outro.pacienteId, comFicha, 'presencial');
    expect((await vinculos.listar(titularOutro, outro.pacienteId)).map(v => v.identificacao)).toEqual([{ tipo: 'email_mascarado', email: 'h***@e***.test' }]);
  }, 120_000);

  it('P2d-3b: portal do paciente declara, pede correção, cancela só o próprio pedido e vê o resumo Q11, sob RLS e locks reais', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenant = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenant, 'Prova P2d-3b sintetica', `prova-p2d3b-${tenant}`]);
    const dados = await prepararDadosRepresentativos(tenant, `p2d3b-${randomUUID()}`);
    const outro = await prepararDadosRepresentativos(tenant, `p2d3b-outro-${randomUUID()}`);
    const criarUsuario = async (role: string) => {
      await comoTenant(tenant);
      return (await cliente!.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
        values ($1, $2, $3, 'prova-rls-senha', $4) returning id`, [tenant, `prova-p2d3b-${randomUUID()}`, new CriptografiaDadosSensiveis().criptografar(`p2d3b-${randomUUID()}@example.test`), role])).rows[0].id;
    };
    const crypto = new CriptografiaDadosSensiveis();
    const contaPacienteId = await criarUsuario('Patient');
    const representanteId = await criarUsuario('Patient');
    await comoTenant(tenant);
    await cliente.query('update pacientes set usuario_id=$2 where id=$1', [dados.pacienteId, contaPacienteId]);
    const comoUsuario = (usuarioId: string, papel: UsuarioAutenticado['papel']): UsuarioAutenticado => ({ tenantId: tenant, usuarioId, papel, emailHash: '', permissoes: [] });
    const titular = comoUsuario(dados.usuarioId, 'Professional'), titularOutro = comoUsuario(outro.usuarioId, 'Professional');
    const contaPaciente = comoUsuario(contaPacienteId, 'Patient'), representante = comoUsuario(representanteId, 'Patient');
    const concessoes = new ServicoConcessoesPermissao(executorTenant);
    const registro = new ServicoRegistroPendenciaRestricao(executorTenant, crypto);
    const confirmar = new ServicoConfirmacaoRestricao(executorTenant, crypto, concessoes);
    const solicitacoes = new ServicoSolicitacoesRestricao(executorTenant, crypto, concessoes);
    const vinculos = new ServicoVinculosRepresentacao(executorTenant, new CriptografiaDadosSensiveis(), protecaoSemCota);
    const portal = new ServicoPortalRestricoes(executorTenant, crypto);
    await comoTenant(tenant);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenant, dados.usuarioId]);
    const alergia = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'alergeno', id: 'alvo-sintetico' },
      gravidade: 'grave', observacao: 'CANARIO_OBSERVACAO_EQUIPE' };
    // Pelo portal, o alvo é sempre texto declarado (P3-0a: o backend recusa alvo de catálogo, gravidade e observação na declaração).
    const declaracao = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'intolerancia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Lactose sintética' };
    const itens = [{ item: 'i1', texto: 'Texto sintético do pedido' }];

    // Equipe registra e confirma uma alergia; o representante ainda não tem vínculo.
    const confirmada = await registro.registrar(titular, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo: alergia }) as { id: string };
    await confirmar.confirmar(titular, dados.pacienteId, confirmada.id, 1);
    const deOutro = await registro.registrar(titularOutro, outro.pacienteId, { chaveCriacao: randomUUID(), conteudo: alergia }) as { id: string };
    await expect(portal.resumo(representante, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(registro.registrar(representante, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo: declaracao })).rejects.toMatchObject({ status: 403 });
    await vinculos.registrar(titular, dados.pacienteId, representanteId, 'presencial');
    await vinculos.registrar(titularOutro, outro.pacienteId, representanteId, 'procuracao');

    // Declaração do representante: pendência com origem declaracao_paciente; preferência continua recusada.
    const declarada = await registro.registrar(representante, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo: declaracao }) as { id: string };
    await expect(registro.registrar(representante, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo: { ...declaracao, gravidade: 'leve' } }))
      .rejects.toMatchObject({ status: 400 });
    await comoTenant(tenant);
    expect((await cliente.query('select origem, confirmacao, autor_usuario_id from restricoes_pacientes where id=$1', [declarada.id])).rows)
      .toEqual([{ origem: 'declaracao_paciente', confirmacao: 'pendente', autor_usuario_id: representanteId }]);
    await expect(registro.registrar(contaPaciente, dados.pacienteId, { chaveCriacao: randomUUID(),
      conteudo: { schemaVersao: 1, natureza: 'preferencia', alvo: { tipo: 'alimento', id: 'sintetico' } } })).rejects.toMatchObject({ status: 400 });
    // Declarar não dá ação clínica.
    await expect(confirmar.confirmar(representante, dados.pacienteId, declarada.id, 1)).rejects.toMatchObject({ status: 403 });

    // Resumo Q11 pela própria conta: registrada + informada, sem observação; o seletor troca de paciente sem vazar.
    const resumo = await portal.resumo(contaPaciente, dados.pacienteId);
    expect(resumo.restricoes.map(r => [r.id, r.selo]).sort()).toEqual([[confirmada.id, 'restricoes.portal.registrada'], [declarada.id, 'restricoes.portal.informada_por_voce']].sort());
    expect(JSON.stringify(resumo)).not.toMatch(/CANARIO_|observacao/);
    // R4-F06-01 (Q-E): a alergia confirmada é grave e de catálogo; nada disso sai pelo portal.
    expect(JSON.stringify(resumo)).not.toMatch(/gravidade|grave|alvo-sintetico/);
    expect(resumo.restricoes.find(r => r.id === confirmada.id)?.alvo).toEqual({ tipo: 'alergeno' });
    expect((await portal.resumo(representante, outro.pacienteId)).restricoes.map(r => r.id)).toEqual([deOutro.id]);
    await expect(portal.resumo(contaPaciente, outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    // Patient de outro tenant com o pacienteId deste tenant: negado (o tenant vem do token; RLS esconde o paciente).
    await expect(portal.resumo({ ...contaPaciente, tenantId: tenantB }, dados.pacienteId)).rejects.toMatchObject({ status: 403 });

    // Pedido de correção do representante: idempotente; restrição de outro paciente pelo seletor errado é negada.
    const chave = randomUUID();
    const pedido = await portal.criarPedido(representante, dados.pacienteId, { chaveCriacao: chave, tipo: 'correcao', restricaoId: confirmada.id, itens });
    await expect(portal.criarPedido(representante, dados.pacienteId, { chaveCriacao: chave, tipo: 'correcao', restricaoId: confirmada.id, itens })).resolves.toMatchObject({ id: pedido.id });
    await expect(portal.criarPedido(representante, dados.pacienteId, { chaveCriacao: chave, tipo: 'remocao', restricaoId: confirmada.id, itens })).rejects.toMatchObject({ status: 409 });
    await expect(portal.criarPedido(representante, dados.pacienteId, { chaveCriacao: randomUUID(), tipo: 'correcao', restricaoId: deOutro.id, itens })).rejects.toMatchObject({ status: 403 });
    await comoTenant(tenant);
    expect((await cliente.query('select tipo, estado, autor_usuario_id from solicitacoes_restricoes_pacientes where id=$1', [pedido.id])).rows)
      .toEqual([{ tipo: 'correcao', estado: 'criada', autor_usuario_id: representanteId }]);
    expect((await cliente.query('select acao, metadados from user_action_logs where recurso_id=$1', [pedido.id])).rows).toEqual([{ acao: 'restricoes.solicitacao_criar', metadados: {} }]);
    // A conta do paciente vê o pedido do representante, mas não o cancela; o profissional vê o pedido decifrado.
    expect((await portal.listarPedidos(contaPaciente, dados.pacienteId)).itens.map(p => [p.id, p.podeCancelar])).toEqual([[pedido.id, false]]);
    await expect(portal.cancelarPedido(contaPaciente, dados.pacienteId, pedido.id)).rejects.toMatchObject({ status: 403 });
    expect((await solicitacoes.listar(titular, dados.pacienteId) as Array<{ id: string; pedido: unknown }>).find(x => x.id === pedido.id)?.pedido).toEqual({ itens });

    const prazo = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => { await g.query("set local lock_timeout = '200ms'"); return fn(g); }) };
    // Corrida 1: análise em curso → o cancelamento espera; depois do commit, cancelar de "em análise" vale.
    let liberar!: () => void, avisar!: () => void;
    const espera = new Promise<void>(r => { liberar = r; }), pronta = new Promise<void>(r => { avisar = r; });
    const segura = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => { const r = await fn(g); avisar(); await espera; return r; }) };
    const analise = new ServicoSolicitacoesRestricao(segura as ExecutorTenant, crypto, concessoes).iniciarAnalise(titular, dados.pacienteId, pedido.id, 1);
    try {
      await Promise.race([pronta, analise.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      await expect(new ServicoPortalRestricoes(prazo as ExecutorTenant, crypto).cancelarPedido(representante, dados.pacienteId, pedido.id)).rejects.toMatchObject({ status: 409 });
    } finally { liberar(); await analise; }
    await expect(portal.cancelarPedido(representante, dados.pacienteId, pedido.id)).resolves.toMatchObject({ chaveTexto: 'restricoes.solicitacao.cancelada', podeCancelar: false });
    await expect(portal.cancelarPedido(representante, dados.pacienteId, pedido.id)).rejects.toMatchObject({ status: 409 });
    // Corrida 2: cancelamento em curso → a análise espera; depois do commit, a análise é recusada.
    const pedido2 = await portal.criarPedido(representante, dados.pacienteId, { chaveCriacao: randomUUID(), tipo: 'remocao', restricaoId: confirmada.id, itens });
    let liberarC!: () => void, avisarC!: () => void;
    const esperaC = new Promise<void>(r => { liberarC = r; }), prontaC = new Promise<void>(r => { avisarC = r; });
    const seguraC = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executorTenant!.executar(t, async g => { const r = await fn(g); avisarC(); await esperaC; return r; }) };
    const cancelamento = new ServicoPortalRestricoes(seguraC as ExecutorTenant, crypto).cancelarPedido(representante, dados.pacienteId, pedido2.id);
    try {
      await Promise.race([prontaC, cancelamento.then(() => { throw new Error('Transação encerrou cedo.'); })]);
      await expect(new ServicoSolicitacoesRestricao(prazo as ExecutorTenant, crypto, concessoes).iniciarAnalise(titular, dados.pacienteId, pedido2.id, 1)).rejects.toMatchObject({ status: 409 });
    } finally { liberarC(); await cancelamento; }
    await expect(solicitacoes.iniciarAnalise(titular, dados.pacienteId, pedido2.id, 1)).rejects.toMatchObject({ status: 409 });
    // O pedido nunca alterou a restrição.
    await comoTenant(tenant);
    expect((await cliente.query('select revisao, confirmacao, estado from restricoes_pacientes where id=$1', [confirmada.id])).rows)
      .toEqual([{ revisao: 2, confirmacao: 'confirmada', estado: 'ativa' }]);

    // P3-5c (R4 MÉDIA-1): pedido decidido devolve só a restrição a que se refere, para quem acessa o paciente; nada cruza paciente nem tenant.
    const pedido3 = await portal.criarPedido(representante, dados.pacienteId, { chaveCriacao: randomUUID(), tipo: 'correcao', restricaoId: confirmada.id, itens });
    const aberto = (await portal.listarPedidos(contaPaciente, dados.pacienteId)).itens.find(p => p.id === pedido3.id);
    expect(aberto).toBeDefined(); expect(aberto).not.toHaveProperty('restricaoId');
    await solicitacoes.iniciarAnalise(titular, dados.pacienteId, pedido3.id, 1);
    await solicitacoes.decidir(titular, dados.pacienteId, pedido3.id, 2, { estadoFinal: 'recusada', explicacaoPaciente: 'Conferimos e mantivemos (sintético).',
      justificativaInterna: 'CANARIO_JUSTIFICATIVA_P35C', alterados: [], inalterados: ['i1'] });
    for (const quem of [contaPaciente, representante]) {
      const lista = await portal.listarPedidos(quem, dados.pacienteId);
      expect(lista.itens.find(p => p.id === pedido3.id)).toMatchObject({ chaveTexto: 'restricoes.solicitacao.recusada', restricaoId: confirmada.id });
      expect(lista.itens.filter(p => p.id !== pedido3.id).every(p => p.restricaoId === undefined)).toBe(true);
      expect(JSON.stringify(lista)).not.toMatch(/CANARIO_/);
    }
    await expect(portal.listarPedidos({ ...contaPaciente, tenantId: tenantB }, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(portal.listarPedidos(contaPaciente, outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    expect(JSON.stringify(await portal.listarPedidos(representante, outro.pacienteId))).not.toContain(confirmada.id);

    // Vínculo revogado: o representante perde o portal daquele paciente com o mesmo token; o outro representado segue.
    const [vinculo] = await vinculos.listar(titular, dados.pacienteId);
    await vinculos.revogar(titular, dados.pacienteId, vinculo.id);
    await expect(portal.resumo(representante, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(portal.listarPedidos(representante, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(registro.registrar(representante, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo: declaracao })).rejects.toMatchObject({ status: 403 });
    await expect(portal.resumo(representante, outro.pacienteId)).resolves.toBeDefined();
    // Outro tenant não enxerga pedidos nem declarações por SQL direto (RLS).
    await comoTenant(tenantB);
    expect((await cliente.query('select id from solicitacoes_restricoes_pacientes where id=$1', [pedido.id])).rows).toEqual([]);
    expect((await cliente.query('select id from restricoes_pacientes where id=$1', [declarada.id])).rows).toEqual([]);
  }, 120_000);

  it('PUX-01/05: resumo do portal mostra rejeitada há até 30 dias com selo neutro e esconde a mais antiga, sob RLS reais', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenant = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenant, 'Prova PUX-01 sintetica', `prova-pux01-${tenant}`]);
    const dados = await prepararDadosRepresentativos(tenant, `pux01-${randomUUID()}`);
    const crypto = new CriptografiaDadosSensiveis();
    await comoTenant(tenant);
    const contaPacienteId = (await cliente.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
      values ($1, $2, $3, 'prova-rls-senha', 'Patient') returning id`, [tenant, `prova-pux01-${randomUUID()}`,
      crypto.criptografar(`pux01-${randomUUID()}@example.test`)])).rows[0].id;
    await cliente.query('update pacientes set usuario_id=$2 where id=$1', [dados.pacienteId, contaPacienteId]);
    const declaracao = (alimento: string) => ({ schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'outra_restricao_clinica',
      alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: alimento });
    // Insere uma restrição já rejeitada (revisão 2) com o histórico de criação e de rejeição; a data da rejeição é a do
    // histórico (append-only: só inserção, nunca alteração).
    const rejeitada = async (alimento: string, rejeitadaHa: string) => {
      const restricaoId = randomUUID();
      const vinculo = (revisao: number) => ({ tenantId: tenant, pacienteId: dados.pacienteId, restricaoId, revisao });
      await cliente!.query(`insert into restricoes_pacientes
        (id, tenant_id, paciente_id, autor_usuario_id, chave_criacao, origem, confirmacao, revisao, conteudo_criptografado)
        values ($1,$2,$3,$4,$5,'declaracao_paciente','rejeitada',2,$6)`, [restricaoId, tenant, dados.pacienteId, contaPacienteId, randomUUID(),
        cifrarConteudoRestricao(crypto, declaracao(alimento), { ...vinculo(2), finalidade: 'restricao' })]);
      for (const [numero, evento, autor] of [[1, 'criacao', contaPacienteId], [2, 'rejeicao', dados.usuarioId]] as const) {
        await cliente!.query(`insert into restricoes_pacientes_revisoes
          (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado,criado_em)
          values ($1,$2,$3,$4,$5,$6,$7, now() - $8::interval)`, [tenant, dados.pacienteId, restricaoId, numero, evento, autor,
          cifrarConteudoRestricao(crypto, declaracao(alimento), { ...vinculo(numero), finalidade: 'revisao_restricao' }), rejeitadaHa]);
      }
      return restricaoId;
    };
    const recente = await rejeitada('Leite sintético', '2 days');
    const antiga = await rejeitada('Ovo sintético', '31 days');
    // Outro paciente do MESMO tenant com rejeitada recente: nunca aparece no resumo do primeiro (filtro por paciente).
    const outro = await prepararDadosRepresentativos(tenant, `pux01-outro-${randomUUID()}`);
    const restricaoOutro = randomUUID();
    await comoTenant(tenant);
    await cliente.query(`insert into restricoes_pacientes
      (id, tenant_id, paciente_id, autor_usuario_id, chave_criacao, origem, confirmacao, revisao, conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional','rejeitada',2,$6)`, [restricaoOutro, tenant, outro.pacienteId, outro.usuarioId, randomUUID(),
      cifrarConteudoRestricao(crypto, declaracao('Camarão sintético'), { tenantId: tenant, pacienteId: outro.pacienteId, restricaoId: restricaoOutro, revisao: 2, finalidade: 'restricao' })]);
    for (const [numero, evento] of [[1, 'criacao'], [2, 'rejeicao']] as const) {
      await cliente.query(`insert into restricoes_pacientes_revisoes
        (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
        values ($1,$2,$3,$4,$5,$6,$7)`, [tenant, outro.pacienteId, restricaoOutro, numero, evento, outro.usuarioId,
        cifrarConteudoRestricao(crypto, declaracao('Camarão sintético'), { tenantId: tenant, pacienteId: outro.pacienteId, restricaoId: restricaoOutro, revisao: numero, finalidade: 'revisao_restricao' })]);
    }
    const portal = new ServicoPortalRestricoes(executorTenant, crypto);
    const conta: UsuarioAutenticado = { tenantId: tenant, usuarioId: contaPacienteId, papel: 'Patient', emailHash: '', permissoes: [] };
    const resumo = await portal.resumo(conta, dados.pacienteId);
    expect(resumo.restricoes.map(r => [r.id, r.selo, r.alvoDeclarado])).toEqual([[recente, 'restricoes.portal.revisada', 'Leite sintético']]);
    expect(resumo.restricoes.some(r => r.id === antiga || r.id === restricaoOutro)).toBe(false);
    // O item revisado chega ao portal, mas pedido sobre ele é recusado no backend (403) sem gravar.
    await expect(portal.criarPedido(conta, dados.pacienteId, { chaveCriacao: randomUUID(), tipo: 'correcao', restricaoId: recente,
      itens: [{ item: 'descricao', texto: 'Pedido sintético' }] })).rejects.toMatchObject({ status: 403 });
    await comoTenant(tenant);
    expect((await cliente.query('select id from solicitacoes_restricoes_pacientes where restricao_id=$1', [recente])).rows).toEqual([]);
    expect(JSON.stringify(resumo)).not.toMatch(/justificativa|observacao|gravidade/);
    // Outro tenant com o mesmo paciente: negado (o tenant vem do token; RLS esconde o paciente).
    await expect(portal.resumo({ ...conta, tenantId: tenantB }, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
  }, 120_000);

  it('P3-0a: listagem da equipe (completa ou por autoria), leitura da avaliação e sem alteração a partir de não informada, sob RLS e locks reais', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenant = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenant, 'Prova P3-0a sintetica', `prova-p30a-${tenant}`]);
    const dados = await prepararDadosRepresentativos(tenant, `p30a-${randomUUID()}`);
    const outro = await prepararDadosRepresentativos(tenant, `p30a-outro-${randomUUID()}`);
    await comoTenant(tenant);
    const colaboradorId = (await cliente.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
      values ($1, $2, $3, 'prova-rls-senha', 'Collaborator') returning id`, [tenant, `prova-p30a-${randomUUID()}`, new CriptografiaDadosSensiveis().criptografar(`p30a-${randomUUID()}@example.test`)])).rows[0].id;
    const comoUsuario = (usuarioId: string, papel: UsuarioAutenticado['papel']): UsuarioAutenticado => ({ tenantId: tenant, usuarioId, papel, emailHash: '', permissoes: [] });
    const titular = comoUsuario(dados.usuarioId, 'Professional'), semConcessao = comoUsuario(outro.usuarioId, 'Professional');
    const colaborador = comoUsuario(colaboradorId, 'Collaborator');
    const crypto = new CriptografiaDadosSensiveis();
    const concessoes = new ServicoConcessoesPermissao(executorTenant);
    const registro = new ServicoRegistroPendenciaRestricao(executorTenant, crypto);
    const confirmar = new ServicoConfirmacaoRestricao(executorTenant, crypto, concessoes);
    const leitura = new ServicoLeituraRestricao(executorTenant, crypto, concessoes);
    const reconfirmar = new ServicoReconfirmacaoRestricao(executorTenant, crypto, concessoes);
    await comoTenant(tenant);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenant, dados.usuarioId]);
    await new ServicoDelegacoesCarteira(executorTenant, new CriptografiaDadosSensiveis()).conceder(titular, colaboradorId);
    const alergia = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Amendoim sintético', observacao: 'Observação sintética da equipe' };

    const doTitular = await registro.registrar(titular, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo: alergia }) as { id: string };
    await confirmar.confirmar(titular, dados.pacienteId, doTitular.id, 1);
    const doColaborador = await registro.registrar(colaborador, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo: alergia }) as { id: string };
    const doOutro = await registro.registrar(semConcessao, outro.pacienteId, { chaveCriacao: randomUUID(), conteudo: alergia }) as { id: string };
    // NUX-24: a marca "não sabia classificar" é só da declaração do paciente; a equipe recebe 400 e nada é gravado.
    await expect(registro.registrar(titular, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo: { schemaVersao: 1, natureza: 'clinica',
      subtipoClinico: 'outra_restricao_clinica', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Camarão sintético', classificacaoPeloPaciente: 'nao_sabe' } }))
      .rejects.toMatchObject({ status: 400 });

    // Titular com a concessão: todas as do paciente, com o conteúdo (observação incluída, é a equipe clínica).
    const completa = await leitura.listar(titular, dados.pacienteId) as { escopo: string; itens: Array<{ id: string; confirmacao: string; conteudo: { observacao?: string } }> };
    expect(completa.escopo).toBe('completo');
    expect(completa.itens.map(i => [i.id, i.confirmacao]).sort()).toEqual([[doColaborador.id, 'pendente'], [doTitular.id, 'confirmada']].sort());
    expect(completa.itens[0].conteudo.observacao).toBe('Observação sintética da equipe');
    // Colaborador delegado: só a dele. Profissional sem a concessão: só as dele, e só na própria carteira.
    expect((await leitura.listar(colaborador, dados.pacienteId) as { escopo: string; itens: Array<{ id: string }> }))
      .toEqual(expect.objectContaining({ escopo: 'autoria', itens: [expect.objectContaining({ id: doColaborador.id })] }));
    expect((await leitura.listar(semConcessao, outro.pacienteId) as { escopo: string; itens: Array<{ id: string }> }))
      .toEqual(expect.objectContaining({ escopo: 'autoria', itens: [expect.objectContaining({ id: doOutro.id })] }));
    await expect(leitura.listar(semConcessao, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(leitura.listar(colaborador, outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(leitura.listar({ ...titular, tenantId: tenantB }, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await expect(leitura.listar(comoUsuario(dados.usuarioId, 'Patient'), dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    await comoTenant(tenant);
    expect((await cliente.query("select metadados from user_action_logs where acao='restricoes.listar' and recurso_id=$1", [dados.pacienteId])).rows.length).toBeGreaterThanOrEqual(2);
    expect((await cliente.query("select count(*)::int n from user_action_logs where acao='restricoes.listar' and metadados::text <> '{}'")).rows[0].n).toBe(0);

    // Avaliação: lida sem criar; depois de criada, "não informada" e sem vencimento; sem a concessão, negada.
    expect(await leitura.consultarAvaliacao(titular, dados.pacienteId)).toEqual({ avaliacao: null });
    await expect(leitura.consultarAvaliacao(semConcessao, outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    const inicial = await reconfirmar.garantirAvaliacaoInicial(titular, dados.pacienteId) as { id: string; revisao: number };
    expect(await leitura.consultarAvaliacao(titular, dados.pacienteId)).toEqual({ avaliacao: expect.objectContaining({ id: inicial.id, situacao: 'nao_informado', venceEm: null, ultimaReconfirmacaoGeral: null }) });
    const pedido = (revisaoAvaliacao: number) => ({ avaliacaoId: inicial.id, revisaoAvaliacao, chaveIdempotencia: randomUUID(), meio: 'presencial', atestacao: true });

    // F3: com pendência aberta, "sem alteração" é recusado; resolvida a pendência, grava restricoes_registradas por 180 dias.
    await expect(reconfirmar.registrarSemAlteracao(titular, dados.pacienteId, pedido(inicial.revisao))).rejects.toMatchObject({ status: 409 });
    await confirmar.confirmar(titular, dados.pacienteId, doColaborador.id, 1);
    await reconfirmar.registrarSemAlteracao(titular, dados.pacienteId, pedido(inicial.revisao));
    const depois = await leitura.consultarAvaliacao(titular, dados.pacienteId) as { avaliacao: { situacao: string; revisao: number; confirmadoEm: string; venceEm: string } };
    expect(depois.avaliacao).toEqual(expect.objectContaining({ situacao: 'restricoes_registradas', revisao: inicial.revisao + 1 }));
    expect(Date.parse(depois.avaliacao.venceEm) - Date.parse(depois.avaliacao.confirmadoEm)).toBe(180 * 86_400_000);
    // Corrida (revisão R4): duas reconfirmações "sem alteração" com a mesma revisão: uma vence, a outra recebe 409 (CAS sob lock).
    const corrida = await Promise.allSettled([reconfirmar.registrarSemAlteracao(titular, dados.pacienteId, pedido(depois.avaliacao.revisao)),
      reconfirmar.registrarSemAlteracao(titular, dados.pacienteId, pedido(depois.avaliacao.revisao))]);
    expect(corrida.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(corrida.find(r => r.status === 'rejected')).toMatchObject({ reason: { status: 409 } });
    const final = await leitura.consultarAvaliacao(titular, dados.pacienteId) as { avaliacao: { situacao: string; revisao: number } };
    expect(final.avaliacao).toEqual(expect.objectContaining({ situacao: 'restricoes_registradas', revisao: depois.avaliacao.revisao + 1 }));
    // Com restrição confirmada, a declaração de ausência é recusada e a avaliação não muda.
    await expect(reconfirmar.registrarAusenciaDeclarada(titular, dados.pacienteId, { ...pedido(final.avaliacao.revisao), confirmacaoExplicitaAusencia: true }))
      .rejects.toMatchObject({ status: 409 });
    expect((await leitura.consultarAvaliacao(titular, dados.pacienteId) as { avaliacao: { revisao: number } }).avaliacao.revisao).toBe(final.avaliacao.revisao);
    // P3-4c (NUX-01c): a leitura traz só resultado e data da última reconfirmação GERAL; a individual não a substitui.
    expect((await leitura.consultarAvaliacao(titular, dados.pacienteId) as { avaliacao: { ultimaReconfirmacaoGeral: unknown } }).avaliacao.ultimaReconfirmacaoGeral)
      .toEqual({ resultado: 'sem_alteracao', registradaEm: expect.any(String) });
    await reconfirmar.registrarAlteracaoInformada(titular, dados.pacienteId, pedido(final.avaliacao.revisao));
    const alterada = await leitura.consultarAvaliacao(titular, dados.pacienteId) as { avaliacao: { situacao: string; revisao: number; ultimaReconfirmacaoGeral: { resultado: string; registradaEm: string } } };
    expect(alterada.avaliacao).toEqual(expect.objectContaining({ situacao: 'nao_informado', ultimaReconfirmacaoGeral: { resultado: 'alteracao_informada', registradaEm: expect.any(String) } }));
    expect(Object.keys(alterada.avaliacao.ultimaReconfirmacaoGeral).sort()).toEqual(['registradaEm', 'resultado']);
    const confirmadaAtual = (await leitura.listar(titular, dados.pacienteId) as { itens: Array<{ id: string; revisao: number }> }).itens.find(i => i.id === doTitular.id)!;
    await reconfirmar.registrarSemAlteracaoIndividual(titular, dados.pacienteId, { ...pedido(alterada.avaliacao.revisao), restricaoId: doTitular.id, revisaoRestricao: confirmadaAtual.revisao });
    expect((await leitura.consultarAvaliacao(titular, dados.pacienteId) as { avaliacao: { ultimaReconfirmacaoGeral: unknown } }).avaliacao.ultimaReconfirmacaoGeral)
      .toEqual(alterada.avaliacao.ultimaReconfirmacaoGeral);
    await expect(leitura.consultarAvaliacao({ ...titular, tenantId: tenantB }, dados.pacienteId)).rejects.toMatchObject({ status: 403 });
    // Revisão R4 (L1): a data vem do relógio do banco e é anterior a uma restrição registrada depois; RLS por SQL: o tenant B não vê
    // nenhuma reconfirmação do paciente do tenant A.
    const novaDepois = await registro.registrar(titular, dados.pacienteId, { chaveCriacao: randomUUID(), conteudo: { schemaVersao: 1, natureza: 'clinica',
      subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Kiwi sintético', gravidade: 'moderada' } }) as { id: string };
    const listaDepois = await leitura.listar(titular, dados.pacienteId) as { itens: Array<{ id: string; criadoEm: Date }> };
    // O serviço devolve Date (a projeção HTTP converte para ISO com milissegundos); compara instantes, não `toString()`.
    expect(new Date(listaDepois.itens.find(i => i.id === novaDepois.id)!.criadoEm).getTime()).toBeGreaterThan(new Date(alterada.avaliacao.ultimaReconfirmacaoGeral.registradaEm).getTime());
    await comoTenant(tenantB);
    expect((await cliente.query('select id from reconfirmacoes_restricoes where paciente_id=$1', [dados.pacienteId])).rows).toEqual([]);
    await comoTenant(tenant);
    // Sem a concessão, nem a avaliação é criada (o caso "nada confirmado" fica no unitário da reconfirmação).
    await expect(reconfirmar.garantirAvaliacaoInicial(semConcessao, outro.pacienteId)).rejects.toMatchObject({ status: 403 });
    // RLS por SQL direto: outro tenant não vê a avaliação.
    await comoTenant(tenantB);
    expect((await cliente.query('select id from avaliacoes_restricoes_pacientes where id=$1', [inicial.id])).rows).toEqual([]);
  }, 120_000);

  it('P3-9: pendências da carteira só do titular com a concessão, por tenant e carteira, sem arquivados nem itens resolvidos, sob RLS real', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenant = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenant, 'Prova P3-9 sintetica', `prova-p39-${tenant}`]);
    const dados = await prepararDadosRepresentativos(tenant, `p39-${randomUUID()}`);
    const outro = await prepararDadosRepresentativos(tenant, `p39-outro-${randomUUID()}`);
    const crypto = new CriptografiaDadosSensiveis();
    const criarUsuario = async (role: string, t: string = tenant) => {
      await comoTenant(t);
      return (await cliente!.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
        values ($1, $2, $3, 'prova-rls-senha', $4) returning id`, [t, `prova-p39-${randomUUID()}`, crypto.criptografar(`p39-${randomUUID()}@example.test`), role])).rows[0].id;
    };
    const novoPaciente = async (profissionalId: string, nome: string, t: string = tenant) => {
      await comoTenant(t);
      const conta = await criarUsuario('Patient', t);
      await comoTenant(t);
      const id = (await cliente!.query<{ id: string }>(`insert into pacientes (tenant_id, profissional_responsavel_id, nome_criptografado, usuario_id)
        values ($1, $2, $3, $4) returning id`, [t, profissionalId, crypto.criptografar(nome), conta])).rows[0].id;
      return { id, conta };
    };
    const comoUsuario = (usuarioId: string, papel: UsuarioAutenticado['papel'], t: string = tenant): UsuarioAutenticado => ({ tenantId: t, usuarioId, papel, emailHash: '', permissoes: [] });
    const titular = comoUsuario(dados.usuarioId, 'Professional'), titularOutro = comoUsuario(outro.usuarioId, 'Professional');
    const colaboradorId = await criarUsuario('Collaborator');
    const concessoes = new ServicoConcessoesPermissao(executorTenant);
    const registro = new ServicoRegistroPendenciaRestricao(executorTenant, crypto);
    const confirmar = new ServicoConfirmacaoRestricao(executorTenant, crypto, concessoes);
    const solicitacoes = new ServicoSolicitacoesRestricao(executorTenant, crypto, concessoes);
    const portal = new ServicoPortalRestricoes(executorTenant, crypto);
    const pendencias = new ServicoPendenciasCarteiraRestricoes(executorTenant, crypto, concessoes);
    await comoTenant(tenant);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenant, dados.usuarioId]);
    await new ServicoDelegacoesCarteira(executorTenant, new CriptografiaDadosSensiveis()).conceder(titular, colaboradorId);
    const declaracao = (alvo: string) => ({ schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'intolerancia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: alvo });
    const alergia = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Amendoim sintético' };

    // Sem nada do portal: lista vazia, mesmo com pendência registrada pela equipe (fora do escopo da P3-9).
    const julia = await novoPaciente(dados.profissionalId, 'Júlia Sintética');
    const marcos = await novoPaciente(dados.profissionalId, 'Marcos Sintético');
    const arquivado = await novoPaciente(dados.profissionalId, 'Arquivado Sintético');
    const deOutro = await novoPaciente(outro.profissionalId, 'Paciente de Outro Sintético');
    const excluido = await novoPaciente(dados.profissionalId, 'Excluído Sintético');
    await registro.registrar(titular, marcos.id, { chaveCriacao: randomUUID(), conteudo: alergia });
    await registro.registrar(comoUsuario(colaboradorId, 'Collaborator'), julia.id, { chaveCriacao: randomUUID(), conteudo: alergia });
    expect(await pendencias.listar(titular)).toEqual({ pacientes: [], maisPacientes: false });

    // Júlia declara duas vezes; Marcos pede correção de uma restrição confirmada; o arquivado declara e é arquivado; outra carteira declara.
    const d1 = await registro.registrar(comoUsuario(julia.conta, 'Patient'), julia.id, { chaveCriacao: randomUUID(), conteudo: declaracao('Lactose sintética') }) as { id: string };
    const d2 = await registro.registrar(comoUsuario(julia.conta, 'Patient'), julia.id, { chaveCriacao: randomUUID(), conteudo: declaracao('Glúten sintético') }) as { id: string };
    const c1 = await registro.registrar(titular, marcos.id, { chaveCriacao: randomUUID(), conteudo: alergia }) as { id: string };
    await confirmar.confirmar(titular, marcos.id, c1.id, 1);
    const c2 = await registro.registrar(titular, marcos.id, { chaveCriacao: randomUUID(), conteudo: alergia }) as { id: string };
    await confirmar.confirmar(titular, marcos.id, c2.id, 1);
    const itens = [{ item: 'i1', texto: 'Texto sintético do pedido' }];
    const pedido = await portal.criarPedido(comoUsuario(marcos.conta, 'Patient'), marcos.id, { chaveCriacao: randomUUID(), tipo: 'correcao', restricaoId: c1.id, itens }) as { id: string };
    await registro.registrar(comoUsuario(arquivado.conta, 'Patient'), arquivado.id, { chaveCriacao: randomUUID(), conteudo: declaracao('Ovo sintético') });
    // P3-11: o portal só aceita declaração com alguém que possa conferir; a concessão do outro titular vale só para o envio.
    await comoTenant(tenant);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenant, outro.usuarioId]);
    await registro.registrar(comoUsuario(deOutro.conta, 'Patient'), deOutro.id, { chaveCriacao: randomUUID(), conteudo: declaracao('Soja sintética') });
    // Linha mista (P3-10): Marcos também informa pelo portal; a mesma linha conta 1 informação e 1 pedido.
    const dm = await registro.registrar(comoUsuario(marcos.conta, 'Patient'), marcos.id, { chaveCriacao: randomUUID(), conteudo: declaracao('Aveia sintética') }) as { id: string };
    await comoTenant(tenant);
    await cliente.query("update concessoes_permissao_usuario set revogada_por=$2, revogada_em=now() where tenant_id=$1 and usuario_id=$2 and revogada_em is null", [tenant, outro.usuarioId]);
    await comoTenant(tenant);
    await cliente.query('update pacientes set arquivado_em=now() where id=$1', [arquivado.id]);
    // Ficha excluída (DELETED) com declaração pendente também fica de fora, como no seletor do portal.
    await registro.registrar(comoUsuario(excluido.conta, 'Patient'), excluido.id, { chaveCriacao: randomUUID(), conteudo: declaracao('Trigo sintético') });
    await comoTenant(tenant);
    await cliente.query("update pacientes set status_ciclo_vida='DELETED' where id=$1", [excluido.id]);

    const lista = await pendencias.listar(titular);
    expect(lista.maisPacientes).toBe(false);
    expect(lista.pacientes.map(p => [p.pacienteId, p.nome, p.informacoes, p.pedidos])).toEqual([[julia.id, 'Júlia Sintética', 2, 0], [marcos.id, 'Marcos Sintético', 1, 1]]);
    expect(Date.parse(lista.pacientes[0].maisAntigaEm)).toBeLessThanOrEqual(Date.parse(lista.pacientes[1].maisAntigaEm));
    expect(JSON.stringify(lista)).not.toMatch(/Lactose|Glúten|Texto sintético|Soja|Ovo|Trigo|Aveia|Arquivado|Excluído/);

    // Pedido em análise continua; pedido cancelado não conta; declaração confirmada ou rejeitada sai.
    await solicitacoes.iniciarAnalise(titular, marcos.id, pedido.id, 1);
    const cancelado = await portal.criarPedido(comoUsuario(marcos.conta, 'Patient'), marcos.id, { chaveCriacao: randomUUID(), tipo: 'remocao', restricaoId: c2.id, itens }) as { id: string };
    await portal.cancelarPedido(comoUsuario(marcos.conta, 'Patient'), marcos.id, cancelado.id);
    await confirmar.confirmar(titular, julia.id, d1.id, 1);
    await confirmar.confirmar(titular, marcos.id, dm.id, 1);
    expect((await pendencias.listar(titular)).pacientes.map(p => [p.pacienteId, p.informacoes, p.pedidos])).toEqual([[julia.id, 1, 0], [marcos.id, 0, 1]]);
    await confirmar.rejeitar(titular, julia.id, d2.id, 1, { justificativa: 'Justificativa sintética' });
    expect((await pendencias.listar(titular)).pacientes.map(p => p.pacienteId)).toEqual([marcos.id]);

    // Carteira, concessão, papel e tenant: outro profissional sem a concessão 403; com ela, só a própria carteira.
    await expect(pendencias.listar(titularOutro)).rejects.toMatchObject({ status: 403 });
    await comoTenant(tenant);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenant, outro.usuarioId]);
    expect((await pendencias.listar(titularOutro)).pacientes.map(p => [p.pacienteId, p.nome, p.informacoes, p.pedidos])).toEqual([[deOutro.id, 'Paciente de Outro Sintético', 1, 0]]);
    await expect(pendencias.listar(comoUsuario(colaboradorId, 'Collaborator'))).rejects.toMatchObject({ status: 403 });
    await expect(pendencias.listar(comoUsuario(julia.conta, 'Patient'))).rejects.toMatchObject({ status: 403 });
    await expect(pendencias.listar({ ...titular, tenantId: tenantB })).rejects.toMatchObject({ status: 403 });

    // Outro tenant com profissional, concessão e pendência próprios: cada um vê só o seu (prova do filtro, não só da concessão).
    // Tenant próprio da prova (o tenantB compartilhado é contado por PB-26/PB-27).
    const tenantC = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenantC, 'Prova P3-9 sintetica C', `prova-p39-c-${tenantC}`]);
    const dadosB = await prepararDadosRepresentativos(tenantC, `p39-c-${randomUUID()}`);
    const pacienteB = await novoPaciente(dadosB.profissionalId, 'Paciente B Sintético', tenantC);
    await comoTenant(tenantC);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenantC, dadosB.usuarioId]);
    await registro.registrar(comoUsuario(pacienteB.conta, 'Patient', tenantC), pacienteB.id, { chaveCriacao: randomUUID(), conteudo: declaracao('Milho sintético') });
    expect((await pendencias.listar(comoUsuario(dadosB.usuarioId, 'Professional', tenantC))).pacientes.map(p => p.pacienteId)).toEqual([pacienteB.id]);
    expect((await pendencias.listar(titular)).pacientes.map(p => p.pacienteId)).toEqual([marcos.id]);
    await expect(pendencias.listar(comoUsuario(dadosB.usuarioId, 'Professional'))).rejects.toMatchObject({ status: 403 });

    // Pedido decidido (recusado) sai da lista.
    await solicitacoes.decidir(titular, marcos.id, pedido.id, 2, { estadoFinal: 'recusada', explicacaoPaciente: 'Conferimos e mantivemos (sintético).',
      justificativaInterna: 'Justificativa sintética', alterados: [], inalterados: ['i1'] });
    expect(await pendencias.listar(titular)).toEqual({ pacientes: [], maisPacientes: false });
    await comoTenant(tenant);
    expect((await cliente.query("select count(*)::int n from user_action_logs where acao='restricoes.pendencias_carteira_listar' and usuario_id=$1", [dados.usuarioId])).rows[0].n).toBeGreaterThanOrEqual(4);
    expect((await cliente.query("select count(*)::int n from user_action_logs where acao='restricoes.pendencias_carteira_listar' and metadados::text <> '{}'")).rows[0].n).toBe(0);
  }, 120_000);

  it('P3-11: o portal só aceita informação ou pedido quando o titular pode conferir; cancelar continua; o resumo diz sem o motivo, sob RLS real', async () => {
    if (!cliente || !executorTenant) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');
    const tenant = randomUUID();
    await cliente.query('insert into tenants (id, nome, slug) values ($1, $2, $3)', [tenant, 'Prova P3-11 sintetica', `prova-p311-${tenant}`]);
    const dados = await prepararDadosRepresentativos(tenant, `p311-${randomUUID()}`);
    const crypto = new CriptografiaDadosSensiveis();
    await comoTenant(tenant);
    const conta = (await cliente.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
      values ($1, $2, $3, 'prova-rls-senha', 'Patient') returning id`, [tenant, `prova-p311-${randomUUID()}`, crypto.criptografar(`p311-${randomUUID()}@example.test`)])).rows[0].id;
    await comoTenant(tenant);
    const pacienteId = (await cliente.query<{ id: string }>(`insert into pacientes (tenant_id, profissional_responsavel_id, nome_criptografado, usuario_id)
      values ($1, $2, $3, $4) returning id`, [tenant, dados.profissionalId, crypto.criptografar('Júlia Sintética P3-11'), conta])).rows[0].id;
    const ator = (usuarioId: string, papel: UsuarioAutenticado['papel']): UsuarioAutenticado => ({ tenantId: tenant, usuarioId, papel, emailHash: '', permissoes: [] });
    const titular = ator(dados.usuarioId, 'Professional'), paciente = ator(conta, 'Patient');
    const registro = new ServicoRegistroPendenciaRestricao(executorTenant, crypto);
    const portal = new ServicoPortalRestricoes(executorTenant, crypto);
    const declaracao = (alvo: string) => ({ schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: alvo });
    const itens = [{ item: 'i1', texto: 'Texto sintético do pedido' }];
    const contar = async (sql: string) => { await comoTenant(tenant); return (await cliente!.query<{ n: number }>(sql, [tenant, pacienteId])).rows[0].n; };
    const declaracoes = () => contar("select count(*)::int n from restricoes_pacientes where tenant_id=$1 and paciente_id=$2 and origem='declaracao_paciente'");
    const pedidos = () => contar('select count(*)::int n from solicitacoes_restricoes_pacientes where tenant_id=$1 and paciente_id=$2');

    // A equipe registra sem a concessão (Q6), mas o portal não aceita nada: ninguém veria.
    const alvo = await registro.registrar(titular, pacienteId, { chaveCriacao: randomUUID(), conteudo: declaracao('Amendoim sintético') }) as { id: string };
    expect((await portal.resumo(paciente, pacienteId)).envioDisponivel).toBe(false);
    await expect(registro.registrar(paciente, pacienteId, { chaveCriacao: randomUUID(), conteudo: declaracao('Camarão sintético') })).rejects.toMatchObject({ status: 409 });
    await expect(portal.criarPedido(paciente, pacienteId, { chaveCriacao: randomUUID(), tipo: 'correcao', restricaoId: alvo.id, itens })).rejects.toMatchObject({ status: 409 });
    expect([await declaracoes(), await pedidos()]).toEqual([0, 0]);

    // R4 MÉDIA-1: a concessão vigente de OUTRO profissional ativo do mesmo tenant não libera; vale só a do responsável.
    await comoTenant(tenant);
    const vizinho = (await cliente.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
      values ($1, $2, $3, 'prova-rls-senha', 'Professional') returning id`, [tenant, `prova-p311-viz-${randomUUID()}`, crypto.criptografar(`p311v-${randomUUID()}@example.test`)])).rows[0].id;
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenant, vizinho]);
    expect((await portal.resumo(paciente, pacienteId)).envioDisponivel).toBe(false);
    await expect(registro.registrar(paciente, pacienteId, { chaveCriacao: randomUUID(), conteudo: declaracao('Camarão sintético') })).rejects.toMatchObject({ status: 409 });
    await expect(portal.criarPedido(paciente, pacienteId, { chaveCriacao: randomUUID(), tipo: 'correcao', restricaoId: alvo.id, itens })).rejects.toMatchObject({ status: 409 });
    expect([await declaracoes(), await pedidos()]).toEqual([0, 0]);

    // Com a concessão, o portal aceita e o resumo libera.
    await comoTenant(tenant);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenant, dados.usuarioId]);
    expect((await portal.resumo(paciente, pacienteId)).envioDisponivel).toBe(true);
    const chave = randomUUID();
    await registro.registrar(paciente, pacienteId, { chaveCriacao: chave, conteudo: declaracao('Camarão sintético') });
    const pedido = await portal.criarPedido(paciente, pacienteId, { chaveCriacao: randomUUID(), tipo: 'correcao', restricaoId: alvo.id, itens }) as { id: string };
    expect([await declaracoes(), await pedidos()]).toEqual([1, 1]);

    // Revogada: volta a bloquear; repetir a mesma chave devolve o que já existe; cancelar o próprio pedido continua.
    await comoTenant(tenant);
    await cliente.query('update concessoes_permissao_usuario set revogada_por=$2, revogada_em=now() where tenant_id=$1 and usuario_id=$2 and revogada_em is null', [tenant, dados.usuarioId]);
    const resumo = await portal.resumo(paciente, pacienteId);
    expect(resumo.envioDisponivel).toBe(false);
    expect(JSON.stringify(resumo)).not.toMatch(/concess|permiss|profissional/i);
    await expect(registro.registrar(paciente, pacienteId, { chaveCriacao: randomUUID(), conteudo: declaracao('Ovo sintético') })).rejects.toMatchObject({ status: 409 });
    await registro.registrar(paciente, pacienteId, { chaveCriacao: chave, conteudo: declaracao('Camarão sintético') });
    await portal.cancelarPedido(paciente, pacienteId, pedido.id);
    expect([await declaracoes(), await pedidos()]).toEqual([1, 1]);

    // Conta do titular inativa ou cadastro arquivado também bloqueiam, mesmo com concessão vigente.
    await comoTenant(tenant);
    await cliente.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenant, dados.usuarioId]);
    expect((await portal.resumo(paciente, pacienteId)).envioDisponivel).toBe(true);
    await comoTenant(tenant);
    await cliente.query('update profissionais set arquivado_em=now() where tenant_id=$1 and id=$2', [tenant, dados.profissionalId]);
    expect((await portal.resumo(paciente, pacienteId)).envioDisponivel).toBe(false);
    // R4 BAIXA-2: a escrita também recusa nesse estado, não só o resumo.
    await expect(registro.registrar(paciente, pacienteId, { chaveCriacao: randomUUID(), conteudo: declaracao('Ovo sintético') })).rejects.toMatchObject({ status: 409 });
    await comoTenant(tenant);
    await cliente.query('update profissionais set arquivado_em=null where tenant_id=$1 and id=$2', [tenant, dados.profissionalId]);
    await cliente.query('update usuarios set ativo=false where tenant_id=$1 and id=$2', [tenant, dados.usuarioId]);
    expect((await portal.resumo(paciente, pacienteId)).envioDisponivel).toBe(false);
    await expect(portal.criarPedido(paciente, pacienteId, { chaveCriacao: randomUUID(), tipo: 'remocao', restricaoId: alvo.id, itens })).rejects.toMatchObject({ status: 409 });
    expect([await declaracoes(), await pedidos()]).toEqual([1, 1]);

    // R4 MÉDIA-2: outro tenant. Com o titular de volta e a concessão vigente, a conferência é true no próprio tenant e false
    // sob a sessão de outro tenant, mesmo passando o tenant e o paciente da prova como parâmetros (RLS real decide).
    await comoTenant(tenant);
    await cliente.query('update usuarios set ativo=true where tenant_id=$1 and id=$2', [tenant, dados.usuarioId]);
    expect(await executorTenant.executar(tenant, (g) => conferenciaPortalDisponivel(g, tenant, pacienteId))).toBe(true);
    expect(await executorTenant.executar(tenantA, (g) => conferenciaPortalDisponivel(g, tenant, pacienteId))).toBe(false);
    expect(await executorTenant.executar(tenantA, (g) => conferenciaPortalDisponivel(g, tenantA, pacienteId))).toBe(false);
  }, 120_000);

  it('FOOD03 protege favoritos com FORCE RLS e oculta registros ao trocar tenant', async () => {
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');
    const alimentoId = randomUUID();
    const favoritoId = randomUUID();
    await comoTenant(tenantA);
    await cliente.query(`insert into alimentos_personalizados
      (id,tenant_id,profissional_id,chave_idempotencia,escopo,conteudo_criptografado,criacao_snapshot_criptografado)
      values ($1,$2,$3,$4,'pessoal',$5,$6)`, [alimentoId, tenantA, profissionalIdTenantA, randomUUID(), Buffer.from('sintetico'), Buffer.from('sintetico')]);
    await cliente.query(`insert into favoritos_alimentos_profissional
      (id,tenant_id,profissional_id,alimento_personalizado_id) values ($1,$2,$3,$4)`, [favoritoId, tenantA, profissionalIdTenantA, alimentoId]);
    const proprio = await cliente.query('select id from favoritos_alimentos_profissional where id=$1', [favoritoId]);
    expect(proprio.rows).toEqual([{ id: favoritoId }]);
    await comoTenant(tenantB);
    const cruzado = await cliente.query('select id from favoritos_alimentos_profissional where id=$1', [favoritoId]);
    expect(cruzado.rows).toHaveLength(0);
    await expect(cliente.query('insert into favoritos_alimentos_profissional (tenant_id,profissional_id,alimento_personalizado_id) values ($1,$2,$3)', [tenantB, profissionalIdTenantA, alimentoId])).rejects.toMatchObject({ code: '23503' });
  });

  it('PB-26 agrega somente pacientes e profissionais do tenant corrente', async () => {
    if (!executorTenant) throw new Error('Executor tenant da prova RLS nao foi inicializado.');
    const criptografiaSintetica = { descriptografar: (valor: Buffer) => valor.toString('utf8') };
    const painel = new ServicoPainelOperacao(executorTenant, criptografiaSintetica as never);
    const mes = new Date().toISOString().slice(0, 7);

    const resultadoA = await painel.obter(tenantA, mes);
    const resultadoB = await painel.obter(tenantB, mes);

    expect(resultadoA.pacientes.ativos).toBe(1);
    expect(resultadoB.pacientes.ativos).toBe(1);
    expect(resultadoA.profissionais).toHaveLength(1);
    expect(resultadoB.profissionais).toHaveLength(1);
    expect(resultadoA.profissionais[0].nome).toBe('profissional-a');
    expect(resultadoB.profissionais[0].nome).toBe('profissional-b');
  });

  it('Fase 306 agrega somente eventos do tenant em indicadores de retorno e formulários', async () => {
    if (!cliente || !executorTenant) throw new Error('Prova RLS nao foi inicializada.');

    const mesAnterior = await cliente.query<{ mes: string }>(`
      select to_char((now() at time zone 'America/Sao_Paulo') - interval '1 month', 'YYYY-MM') as mes
    `);
    const periodoLocal = `((date_trunc('month', now() at time zone 'America/Sao_Paulo') - interval '1 month')::date + interval '10 hours')`;

    const inserirEventos = async (tenantId: string, pacienteId: string, profissionalId: string, versao: 'a' | 'b') => {
      await comoTenant(tenantId);
      const base = periodoLocal;
      if (versao === 'a') {
        await cliente!.query(`
          insert into agenda_consultas (tenant_id, paciente_id, profissional_id, titulo, inicio_em, fim_em, status)
          values
            ($1, $2, $3, 'Consulta de prova RLS', (${base}) at time zone 'America/Sao_Paulo', (${base} + interval '30 minutes') at time zone 'America/Sao_Paulo', 'concluida'),
            ($1, $2, $3, 'Consulta de prova RLS', (${base} + interval '10 days') at time zone 'America/Sao_Paulo', (${base} + interval '10 days 30 minutes') at time zone 'America/Sao_Paulo', 'concluida'),
            ($1, $2, $3, 'Consulta de prova RLS', (${base} + interval '20 days') at time zone 'America/Sao_Paulo', (${base} + interval '20 days 30 minutes') at time zone 'America/Sao_Paulo', 'concluida'),
            ($1, $2, $3, 'Consulta de prova RLS', (${base} + interval '20 days 30 minutes') at time zone 'America/Sao_Paulo', (${base} + interval '20 days 60 minutes') at time zone 'America/Sao_Paulo', 'falta'),
            ($1, $2, $3, 'Consulta de prova RLS', (${base} + interval '20 days 60 minutes') at time zone 'America/Sao_Paulo', (${base} + interval '20 days 90 minutes') at time zone 'America/Sao_Paulo', 'falta'),
            ($1, $2, $3, 'Consulta de prova RLS', now() + interval '5 days', now() + interval '5 days 30 minutes', 'agendada')
        `, [tenantId, pacienteId, profissionalId]);
      } else {
        await cliente!.query(`
          insert into agenda_consultas (tenant_id, paciente_id, profissional_id, titulo, inicio_em, fim_em, status)
          values
            ($1, $2, $3, 'Consulta de prova RLS', (${base}) at time zone 'America/Sao_Paulo', (${base} + interval '30 minutes') at time zone 'America/Sao_Paulo', 'concluida'),
            ($1, $2, $3, 'Consulta de prova RLS', (${base} + interval '7 days') at time zone 'America/Sao_Paulo', (${base} + interval '7 days 30 minutes') at time zone 'America/Sao_Paulo', 'concluida'),
            ($1, $2, $3, 'Consulta de prova RLS', (${base} + interval '10 days 30 minutes') at time zone 'America/Sao_Paulo', (${base} + interval '10 days 60 minutes') at time zone 'America/Sao_Paulo', 'falta')
        `, [tenantId, pacienteId, profissionalId]);
      }

      const questionario = await cliente!.query<{ id: string }>(
        `insert into questionarios (tenant_id, profissional_id, titulo) values ($1, $2, 'Questionário de prova RLS') returning id`,
        [tenantId, profissionalId]
      );
      const envio = `((date_trunc('month', now() at time zone 'America/Sao_Paulo') - interval '1 month')::date + interval '20 days 08 hours')`;
      const duracao = versao === 'a' ? '2 hours' : '48 hours';
      await cliente!.query(`
        insert into envios_questionario (tenant_id, questionario_id, paciente_id, status, enviado_em, respondido_em)
        values ($1, $2, $3, 'respondido', (${envio}) at time zone 'America/Sao_Paulo', ((${envio}) + $4::interval) at time zone 'America/Sao_Paulo')
      `, [tenantId, questionario.rows[0].id, pacienteId, duracao]);
    };

    await inserirEventos(tenantA, pacienteIdTenantA, profissionalIdTenantA, 'a');
    await inserirEventos(tenantB, pacienteIdTenantB, profissionalIdTenantB, 'b');

    const painel = new ServicoPainelOperacao(executorTenant, { descriptografar: (valor: Buffer) => valor.toString('utf8') } as never);
    const resultadoA = await painel.obter(tenantA, mesAnterior.rows[0].mes);
    const resultadoB = await painel.obter(tenantB, mesAnterior.rows[0].mes);

    expect(resultadoA.retorno).toEqual(expect.objectContaining({
      pacientesElegiveis: 1,
      pacientesSemProximaConsulta: 0,
      percentualSemProximaConsulta: 0,
      pacientesComHistorico: 1,
      intervaloMedianoDias: 10
    }));
    expect(resultadoB.retorno).toEqual(expect.objectContaining({
      pacientesElegiveis: 1,
      pacientesSemProximaConsulta: 1,
      percentualSemProximaConsulta: 100,
      pacientesComHistorico: 1,
      intervaloMedianoDias: 7
    }));
    expect(resultadoA.faltasPorHorario).toEqual(expect.objectContaining({ desfechos: 5, faltas: 2, faixas: expect.any(Array) }));
    expect(resultadoA.faltasPorHorario.faixas).toHaveLength(1);
    expect(resultadoB.faltasPorHorario).toEqual(expect.objectContaining({ desfechos: 3, faltas: 1, faixas: [] }));
    expect(resultadoA.respostaFormularios).toEqual({ respostasValidas: 1, medianaSegundos: 7200 });
    expect(resultadoB.respostaFormularios).toEqual({ respostasValidas: 1, medianaSegundos: 172800 });
    expect(JSON.stringify(resultadoA)).not.toContain(pacienteIdTenantA);
    expect(JSON.stringify(resultadoA)).not.toContain(pacienteIdTenantB);
  });

  it('PB-27 projeta somente auditoria e identidades do tenant corrente', async () => {
    if (!executorTenant) throw new Error('Executor tenant da prova RLS nao foi inicializado.');
    const servico = new ServicoAuditoriaCliente(executorTenant);
    const resultadoA = await servico.listar(tenantA, { acao: 'prova.rls' });
    const resultadoB = await servico.listar(tenantB, { acao: 'prova.rls' });
    expect(resultadoA.itens).toHaveLength(1);
    expect(resultadoB.itens).toHaveLength(1);
    expect(resultadoA.itens[0].usuarioId).toBe(usuarioIdTenantA);
    expect(resultadoB.itens[0].usuarioId).toBe(usuarioIdTenantB);
    expect(Object.keys(resultadoA.itens[0]).sort()).toEqual(['acao', 'criadoEm', 'recursoTipo', 'usuarioId']);
    expect((await servico.listar(tenantA, { usuarioId: usuarioIdTenantB })).itens).toEqual([]);

    await comoTenant(tenantA);
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');
    await cliente.query(`INSERT INTO user_action_logs (tenant_id, usuario_id, acao)
      VALUES ($1, $2, 'prova.pb27.externo'), ($1, NULL, 'prova.pb27.sistema')`, [tenantA, usuarioIdTenantB]);
    expect((await servico.listar(tenantA, { acao: 'prova.pb27.externo' })).itens[0].usuarioId).toBeNull();
    expect((await servico.listar(tenantA, { acao: 'prova.pb27.sistema' })).itens[0].usuarioId).toBeNull();
    expect((await servico.listar(tenantB, { acao: 'prova.pb27.externo' })).itens).toEqual([]);
  });

  it('Fase 302 isola pedidos LGPD com RLS real e serializa triagem com decisao operacional', async () => {
    if (!executorTenant) throw new Error('Executor tenant da prova RLS nao foi inicializado.');
    const criptografia = new CriptografiaDadosSensiveis();
    const servico = new ServicoLgpdCliente(executorTenant, criptografia);
    const operacoes = new ServicoOperacoes(
      executorTenant, {} as never, {} as never, {} as never, {} as never, criptografia
    );
    const protocoloA = `LGPD-${randomUUID()}`;
    const protocoloB = `LGPD-${randomUUID()}`;
    for (const [tenantId, usuarioId, protocolo] of [
      [tenantA, usuarioIdTenantA, protocoloA], [tenantB, usuarioIdTenantB, protocoloB]
    ]) {
      await executorTenant.executar(tenantId, async (gerenciador) => {
        await gerenciador.query(`
          insert into consentimentos_lgpd
            (tenant_id, usuario_id, tipo, versao, aceito_em, metadados, detalhes_criptografados)
          values ($1, $2, 'solicitacao_lgpd_retificacao', 'prova-rls', '2025-01-01T10:00:00Z', $3::jsonb, $4)
        `, [tenantId, usuarioId, JSON.stringify({ protocolo, pacienteId: usuarioId, status: 'recebida' }),
          criptografia.criptografar('Descricao sintetica.')]);
      });
    }

    expect((await servico.listar(tenantA)).itens.map((item) => item.protocolo)).toContain(protocoloA);
    expect((await servico.listar(tenantA)).itens.map((item) => item.protocolo)).not.toContain(protocoloB);
    await expect(servico.obterDetalhe(tenantA, protocoloB)).rejects.toThrow('não encontrada');
    await expect(servico.prepararResposta(tenantA, protocoloB)).rejects.toThrow('não encontrada');
    await expect(servico.assumirTratativa(tenantA, usuarioIdTenantA, protocoloB)).rejects.toThrow('não encontrada');
    const linhasOutroTenant = await executorTenant.executar(tenantA, (gerenciador) =>
      gerenciador.query('select id from consentimentos_lgpd where tenant_id = $1 and metadados->>\'protocolo\' = $2',
        [tenantB, protocoloB]));
    expect(linhasOutroTenant).toEqual([]);

    const concorrentes = await Promise.allSettled([
      servico.assumirTratativa(tenantA, usuarioIdTenantA, protocoloA),
      operacoes.atualizarSolicitacaoLgpd(tenantA, usuarioIdTenantA, protocoloA,
        { status: 'concluida', detalhes: 'Validacao sintetica.' })
    ]);
    expect(concorrentes[1].status).toBe('fulfilled');
    expect((await servico.obterDetalhe(tenantA, protocoloA)).status).toBe('concluida');
    const totalDecisoes = await executorTenant.executar(tenantA, (gerenciador) =>
      gerenciador.query(`select count(*)::int as total from consentimentos_lgpd
        where tenant_id = $1 and metadados->>'protocolo' = $2 and tipo = 'tratativa_lgpd'
          and metadados->>'status' = 'concluida'`, [tenantA, protocoloA]));
    expect(totalDecisoes[0].total).toBe(1);
  });

  it('Fase 303 isola concessoes de integração e faz revogação prevalecer em operações seguintes', async () => {
    if (!cliente || !executorTenant) throw new Error('Clientes da prova RLS nao foram inicializados.');
    await comoTenant(tenantA);
    const gestor = await cliente.query<{ id: string }>(
      `insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
       values ($1, $2, $3, 'prova-rls-gestor', 'Client') returning id`,
      [tenantA, `prova-rls-gestor-${randomUUID()}`, Buffer.from('gestor-a')]
    );
    const profissionalTenantA = await cliente.query<{ id: string }>(
      `insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
       values ($1, $2, $3, 'prova-rls-profissional', 'Professional') returning id`,
      [tenantA, `prova-rls-profissional-a-${randomUUID()}`, Buffer.from('profissional-a')]
    );
    const usuarioProfissionalTenantAId = profissionalTenantA.rows[0].id;
    await comoTenant(tenantB);
    const profissionalSemConcessaoOutroTenant = await cliente.query<{ id: string }>(
      `insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
       values ($1, $2, $3, 'prova-rls-profissional', 'Professional') returning id`,
      [tenantB, `prova-rls-sem-concessao-${randomUUID()}`, Buffer.from('profissional-b')]
    );
    const usuarioSemConcessaoOutroTenantId = profissionalSemConcessaoOutroTenant.rows[0].id;
    await comoTenant(tenantA);
    const servico = new ServicoPermissoesIntegracao(executorTenant);

    await servico.atualizar(tenantA, gestor.rows[0].id, usuarioProfissionalTenantAId, {
      escoposApi: ['agenda:ler'], eventosWebhook: ['consulta.criada']
    });
    expect(await servico.obterAcessoAtual(tenantA, usuarioProfissionalTenantAId)).toEqual({
      escoposApi: ['agenda:ler'], eventosWebhook: ['consulta.criada']
    });
    expect(await servico.obterAcessoAtual(tenantB, usuarioSemConcessaoOutroTenantId)).toEqual({
      escoposApi: [], eventosWebhook: []
    });
    await expect(
      servico.exigirAcesso(tenantA, usuarioSemConcessaoOutroTenantId, 'api')
    ).rejects.toThrow('Profissional ativo deste tenant');

    await cliente.query(
      'insert into api_chaves (tenant_id, nome, prefixo, segredo_hash, escopos, criado_por_usuario_id, profissional_usuario_id) values ($1, $2, $3, $4, $5, $6, $6)',
      [tenantA, 'Prova vinculacao profissional', `rls-${randomUUID().slice(0, 12)}`, 'a'.repeat(64), ['agenda:ler'], usuarioProfissionalTenantAId]
    );
    await cliente.query(
      'insert into webhook_assinaturas (tenant_id, nome, url, eventos, segredo_criptografado, criado_por_usuario_id, profissional_usuario_id) values ($1, $2, $3, $4, $5, $6, $6)',
      [tenantA, 'Prova vinculacao profissional', 'https://example.invalid/hook', ['consulta.criada'], Buffer.from('sintetico'), usuarioProfissionalTenantAId]
    );
    await expect(cliente.query(
      'insert into api_chaves (tenant_id, nome, prefixo, segredo_hash, escopos, profissional_usuario_id) values ($1, $2, $3, $4, $5, $6)',
      [tenantA, 'Vinculo cruzado', `rls-${randomUUID().slice(0, 12)}`, 'b'.repeat(64), ['agenda:ler'], usuarioSemConcessaoOutroTenantId]
    )).rejects.toMatchObject({ code: '23503' });
    await expect(cliente.query(
      'insert into webhook_assinaturas (tenant_id, nome, url, eventos, segredo_criptografado, profissional_usuario_id) values ($1, $2, $3, $4, $5, $6)',
      [tenantA, 'Vinculo cruzado', 'https://example.invalid/hook', ['consulta.criada'], Buffer.from('sintetico'), usuarioSemConcessaoOutroTenantId]
    )).rejects.toMatchObject({ code: '23503' });

    const concorrentes = await Promise.allSettled([
      servico.exigirAcesso(tenantA, usuarioProfissionalTenantAId, 'api'),
      servico.atualizar(tenantA, gestor.rows[0].id, usuarioProfissionalTenantAId, {
        escoposApi: [], eventosWebhook: []
      })
    ]);
    expect(concorrentes[1].status).toBe('fulfilled');
    await expect(servico.exigirAcesso(tenantA, usuarioProfissionalTenantAId, 'api')).rejects.toThrow('ainda não concedeu');
    const historico = await executorTenant.executar(tenantA, (gerenciador) =>
      gerenciador.query(`select tipo, revogada_em from permissoes_integracao_profissional
        where tenant_id = $1 and usuario_id = $2 order by concedida_em`, [tenantA, usuarioProfissionalTenantAId]));
    expect(historico.map((item: { tipo: string }) => item.tipo).sort()).toEqual(['api', 'webhook']);
    expect(historico.every((item: { revogada_em: Date | null }) => item.revogada_em instanceof Date)).toBe(true);
  });

  it('tenant ve os proprios registros em auditoria, jobs, storage e integracao', async () => {
    await comoTenant(tenantA);
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');

    for (const representativa of TABELAS_REPRESENTATIVAS) {
      const resultado = await cliente.query<{ tenant_id: string }>(
        `select tenant_id from ${identificadorSql(representativa.tabela)}
          where ${identificadorSql(representativa.colunaId)} = $1`,
        [idsTenantA[representativa.tabela]]
      );
      expect({ fronteira: representativa.fronteira, linhas: resultado.rows }).toEqual({
        fronteira: representativa.fronteira,
        linhas: [{ tenant_id: tenantA }]
      });
    }
  });

  it('tenant nao ve objetos de outro tenant nem os edita por id direto', async () => {
    await comoTenant(tenantA);
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');

    const buscaUsuario = await cliente.query('select id from usuarios where id = $1', [usuarioIdTenantB]);
    expect(buscaUsuario.rows).toHaveLength(0);
    const atualizacao = await cliente.query('update usuarios set ativo = false where id = $1', [usuarioIdTenantB]);
    expect(atualizacao.rowCount).toBe(0);

    for (const representativa of TABELAS_REPRESENTATIVAS) {
      const resultado = await cliente.query(
        `select ${identificadorSql(representativa.colunaId)}
           from ${identificadorSql(representativa.tabela)}
          where ${identificadorSql(representativa.colunaId)} = $1`,
        [idsTenantB[representativa.tabela]]
      );
      expect({ fronteira: representativa.fronteira, total: resultado.rowCount }).toEqual({
        fronteira: representativa.fronteira,
        total: 0
      });
    }
  });

  it('Fase 295: RLS isola conversas e mensagens clínicas do portal por tenant', async () => {
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');
    await comoTenant(tenantB);
    const pacienteB = await cliente.query<{ id: string }>(
      'select id from pacientes where tenant_id = $1 limit 1', [tenantB]
    );
    const profissionalB = await cliente.query<{ id: string }>(
      'select id from profissionais where tenant_id = $1 limit 1', [tenantB]
    );
    const usuarioB = await cliente.query<{ id: string }>(
      'select id from usuarios where tenant_id = $1 limit 1', [tenantB]
    );

    await comoTenant(tenantA);
    const paciente = await cliente.query<{ id: string }>(
      'select id from pacientes where tenant_id = $1 limit 1', [tenantA]
    );
    await expect(cliente.query(
      `insert into conversas_portal_paciente (tenant_id, paciente_id, status, ultima_mensagem_em)
       values ($1, $2, 'aguardando_clinica', now())`, [tenantA, pacienteB.rows[0].id]
    )).rejects.toMatchObject({ code: '23503' });
    await expect(cliente.query(
      `insert into conversas_portal_paciente (tenant_id, paciente_id, profissional_responsavel_id, status, ultima_mensagem_em)
       values ($1, $2, $3, 'aguardando_clinica', now())`, [tenantA, paciente.rows[0].id, profissionalB.rows[0].id]
    )).rejects.toMatchObject({ code: '23503' });
    const conversa = await cliente.query<{ id: string }>(
      `insert into conversas_portal_paciente (tenant_id, paciente_id, status, ultima_mensagem_em)
       values ($1, $2, 'aguardando_clinica', now()) returning id`,
      [tenantA, paciente.rows[0].id]
    );
    await expect(cliente.query(
      `insert into mensagens_portal_paciente (tenant_id, conversa_id, autor_usuario_id, autor_tipo, conteudo_criptografado)
       values ($1, $2, $3, 'paciente', $4)`,
      [tenantA, conversa.rows[0].id, usuarioB.rows[0].id, Buffer.from('conteudo-cifrado-sintetico')]
    )).rejects.toMatchObject({ code: '23503' });
    const mensagem = await cliente.query<{ id: string }>(
      `insert into mensagens_portal_paciente (tenant_id, conversa_id, autor_usuario_id, autor_tipo, conteudo_criptografado)
       values ($1, $2, $3, 'paciente', $4) returning id`,
      [tenantA, conversa.rows[0].id, usuarioIdTenantA, Buffer.from('conteudo-clinico-cifrado-sintetico')]
    );

    await comoTenant(tenantB);
    expect((await cliente.query('select id from conversas_portal_paciente where id = $1', [conversa.rows[0].id])).rows).toHaveLength(0);
    expect((await cliente.query('select id from mensagens_portal_paciente where id = $1', [mensagem.rows[0].id])).rows).toHaveLength(0);
    expect((await cliente.query('update mensagens_portal_paciente set autor_tipo = autor_tipo where id = $1', [mensagem.rows[0].id])).rowCount).toBe(0);
  });

  it('PB-17: RLS do catalogo oculta outro tenant e FK composta recusa vinculo cruzado', async () => {
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');
    await comoTenant(tenantB);
    const catalogoB = await cliente.query<{ id: string }>(
      `insert into catalogo_marcadores_exames (tenant_id, criado_por_usuario_id, definicao_criptografada)
       values ($1, $2, $3) returning id`,
      [tenantB, usuarioIdTenantB, Buffer.from('definicao-sintetica-b')]
    );

    await comoTenant(tenantA);
    const catalogoInvisivel = await cliente.query('select id from catalogo_marcadores_exames where id = $1', [catalogoB.rows[0].id]);
    expect(catalogoInvisivel.rows).toHaveLength(0);
    const usuarioA = await cliente.query<{ id: string }>('select id from usuarios where tenant_id = $1 limit 1', [tenantA]);
    const pacienteA = await cliente.query<{ id: string }>('select id from pacientes where tenant_id = $1 limit 1', [tenantA]);
    const coletaA = await cliente.query<{ id: string }>(
      `insert into coletas_exames_laboratoriais (tenant_id, paciente_id, autor_usuario_id, coletada_em)
       values ($1, $2, $3, current_date) returning id`,
      [tenantA, pacienteA.rows[0].id, usuarioA.rows[0].id]
    );
    const catalogoA = await cliente.query<{ id: string }>(
      `insert into catalogo_marcadores_exames (tenant_id, criado_por_usuario_id, definicao_criptografada)
       values ($1, $2, $3) returning id`,
      [tenantA, usuarioA.rows[0].id, Buffer.from('definicao-sintetica-a')]
    );
    const resultadoA = await cliente.query<{ id: string }>(
      `insert into marcadores_exames_laboratoriais (tenant_id, coleta_id, catalogo_marcador_id, resultado_criptografado)
       values ($1, $2, $3, $4) returning id`,
      [tenantA, coletaA.rows[0].id, catalogoA.rows[0].id, Buffer.from('resultado-sintetico')]
    );
    expect(resultadoA.rows).toHaveLength(1);
    await expect(cliente.query(
      `insert into marcadores_exames_laboratoriais (tenant_id, coleta_id, catalogo_marcador_id, resultado_criptografado)
       values ($1, $2, $3, $4)`,
      [tenantA, coletaA.rows[0].id, catalogoB.rows[0].id, Buffer.from('resultado-sintetico')]
    )).rejects.toMatchObject({ code: '23503' });
  });

  it('WITH CHECK rejeita escrita que declara tenant diferente do contexto', async () => {
    await comoTenant(tenantA);
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');
    await expect(
      cliente.query(
        `insert into outbox_eventos (tenant_id, tipo, payload)
         values ($1, 'prova.rls.invalida', '{"conteudo":"sintetico"}'::jsonb)`,
        [tenantB]
      )
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('sem app.tenant_id nenhuma tabela tenant-scoped fica visivel', async () => {
    await comoTenant(undefined);
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');

    for (const tabela of tabelasTenant) {
      const resultado = await cliente.query<{ total: number }>(
        `select count(*)::int as total from ${identificadorSql(tabela.tabela)}`
      );
      expect({ tabela: tabela.tabela, total: resultado.rows[0]?.total }).toEqual({
        tabela: tabela.tabela,
        total: 0
      });
    }
  });

  it('Fase 309 isola preferencias/resumos e recusa escrita fora do tenant', async () => {
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');
    await comoTenant(tenantA);
    await cliente.query(
      `insert into preferencias_notificacao_usuario (tenant_id, usuario_id, modo_tarefa_concluida)
       values ($1, $2, 'diario')`, [tenantA, usuarioIdTenantA]
    );
    const resumo = await cliente.query<{ id: string }>(
      `insert into resumos_notificacao_usuario (tenant_id, usuario_id, periodo_inicio_em, periodo_fim_em, contagens)
       values ($1, $2, now() - interval '1 day', now(), '{"tarefa_concluida":1}'::jsonb) returning id`,
      [tenantA, usuarioIdTenantA]
    );
    expect(resumo.rows).toHaveLength(1);

    await comoTenant(tenantB);
    const preferenciasVisiveis = await cliente.query(
      'select 1 from preferencias_notificacao_usuario where tenant_id = $1 and usuario_id = $2',
      [tenantA, usuarioIdTenantA]
    );
    const resumosVisiveis = await cliente.query(
      'select 1 from resumos_notificacao_usuario where tenant_id = $1 and usuario_id = $2',
      [tenantA, usuarioIdTenantA]
    );
    expect(preferenciasVisiveis.rows).toHaveLength(0);
    expect(resumosVisiveis.rows).toHaveLength(0);
    await expect(cliente.query(
      `insert into preferencias_notificacao_usuario (tenant_id, usuario_id) values ($1, $2)`,
      [tenantA, usuarioIdTenantA]
    )).rejects.toMatchObject({ code: '42501' });
  });

  it('Fase 309 gera um unico resumo sob dois POST concorrentes no mesmo usuario', async () => {
    if (!cliente || !executorTenant || !fonteDadosRuntime) throw new Error('Prova Postgres da Fase 309 indisponivel.');
    await comoTenant(tenantA);
    const inicioLock = Date.now();
    await Promise.all(Array.from({ length: 2 }, () => executorTenant!.executar(tenantA, async (gerenciador) => {
      await gerenciador.query(
        "select pg_advisory_xact_lock(hashtextextended($1::text || ':' || $2::text, 0))",
        [tenantA, usuarioIdTenantA]
      );
      await gerenciador.query('select pg_sleep(0.5)');
    })));
    expect(Date.now() - inicioLock).toBeGreaterThanOrEqual(900);

    const notificacaoId = randomUUID();
    const recursoId = randomUUID();
    await cliente.query(
      `insert into notificacoes (id, tenant_id, usuario_id, tipo, recurso_tipo, recurso_id, modo_entrega,
        timezone_resumo, resumo_previsto_em, email_resumo, criado_em)
       values ($1, $2, $3, 'tarefa_concluida', 'tarefa', $4, 'diario', 'America/Sao_Paulo', now() - interval '1 hour', false, now() - interval '1 day')`,
      [notificacaoId, tenantA, usuarioIdTenantA, recursoId]
    );
    const servico = new ServicoNotificacoes(executorTenant, { descriptografar: () => '' } as never);
    const usuarioAutenticado = {
      tenantId: tenantA,
      usuarioId: usuarioIdTenantA,
      papel: 'Professional' as const,
      emailHash: 'hash-sintetico',
      permissoes: ['console.acessar' as const]
    };
    const resultados = await Promise.all([
      servico.gerarResumoPendente(usuarioAutenticado),
      servico.gerarResumoPendente(usuarioAutenticado)
    ]);
    expect(resultados.filter(({ gerado }) => gerado)).toHaveLength(1);
    const vinculacao = await executorTenant.executar(tenantA, (manager) => manager.query(
      `select n.resumo_id, r.contagens from notificacoes n join resumos_notificacao_usuario r
       on r.tenant_id = n.tenant_id and r.usuario_id = n.usuario_id and r.id = n.resumo_id
       where n.tenant_id = $1 and n.usuario_id = $2 and n.id = $3`,
      [tenantA, usuarioIdTenantA, notificacaoId]
    ));
    expect(vinculacao).toHaveLength(1);
    expect(vinculacao[0].contagens).toMatchObject({ tarefa_concluida: 1 });
    await cliente.query('delete from notificacoes where tenant_id = $1 and id = $2', [tenantA, notificacaoId]);
    await cliente.query('delete from resumos_notificacao_usuario where tenant_id = $1 and usuario_id = $2', [tenantA, usuarioIdTenantA]);
  });

  it('pool e jobs concorrentes nao vazam contexto entre tenants nem apos a transacao', async () => {
    if (!executorTenant || !fonteDadosRuntime) throw new Error('ExecutorTenant da prova RLS nao foi inicializado.');

    const execucoes = await Promise.all(
      Array.from({ length: 12 }, async (_, indice) => {
        const tenantId = indice % 2 === 0 ? tenantA : tenantB;
        const outboxId = indice % 2 === 0 ? idsTenantA.outbox_eventos : idsTenantB.outbox_eventos;
        return executorTenant!.executar(tenantId, async (gerenciador) => {
          const contexto = (await gerenciador.query(
            "select current_setting('app.tenant_id', true) as tenant_id"
          )) as Array<{ tenant_id: string }>;
          await gerenciador.query('select pg_sleep(0.01)');
          const eventos = (await gerenciador.query('select id, tenant_id from outbox_eventos where id = $1', [
            outboxId
          ])) as Array<{ id: string; tenant_id: string }>;
          return { tenantId, contexto: contexto[0]?.tenant_id, eventos };
        });
      })
    );

    for (const execucao of execucoes) {
      expect(execucao.contexto).toBe(execucao.tenantId);
      expect(execucao.eventos).toEqual([expect.objectContaining({ tenant_id: execucao.tenantId })]);
    }

    const queryRunners = [fonteDadosRuntime.createQueryRunner(), fonteDadosRuntime.createQueryRunner()];
    await Promise.all(queryRunners.map((queryRunner) => queryRunner.connect()));
    try {
      for (const queryRunner of queryRunners) {
        const contexto = (await queryRunner.query(
          "select nullif(current_setting('app.tenant_id', true), '') as tenant_id"
        )) as Array<{ tenant_id: string | null }>;
        const eventos = (await queryRunner.query('select count(*)::int as total from outbox_eventos')) as Array<{
          total: number;
        }>;
        expect(contexto[0]?.tenant_id ?? null).toBeNull();
        expect(eventos[0]?.total).toBe(0);
      }
    } finally {
      await Promise.all(queryRunners.map((queryRunner) => queryRunner.release()));
    }
  });

  /*
   * Prova de imutabilidade da trilha (EXC-AUD-003 do PR 52).
   *
   * Mora neste arquivo, e nao num harness proprio, por um motivo que vale mais
   * que a arrumacao: a role `octaclin_rls_prova` daqui recebe
   * `select, insert, update, delete` em todas as tabelas, ou seja, ela **tem**
   * privilegio de `UPDATE` sobre `user_action_logs`. E exatamente a condicao que
   * um `REVOKE` hardcoded nao cobriria e que o trigger precisa cobrir. Rodar a
   * prova aqui demonstra que quem barra a mutacao e o trigger, e nao o grant.
   */
  it('rejeita UPDATE na trilha mesmo para role que tem privilegio de UPDATE', async () => {
    await comoTenant(tenantA);
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');

    await expect(
      cliente.query(`update user_action_logs set acao = 'prova.adulterada' where id = $1`, [
        idsTenantA.user_action_logs
      ])
    ).rejects.toMatchObject({ code: '42501' });

    const conferencia = await cliente.query<{ acao: string }>(
      'select acao from user_action_logs where id = $1',
      [idsTenantA.user_action_logs]
    );
    expect(conferencia.rows).toEqual([{ acao: 'prova.rls' }]);
  });

  it('rejeita DELETE na trilha e preserva a linha', async () => {
    await comoTenant(tenantA);
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');

    await expect(
      cliente.query('delete from user_action_logs where id = $1', [idsTenantA.user_action_logs])
    ).rejects.toMatchObject({ code: '42501' });

    const conferencia = await cliente.query<{ total: number }>(
      'select count(*)::int as total from user_action_logs where id = $1',
      [idsTenantA.user_action_logs]
    );
    expect(conferencia.rows[0]?.total).toBe(1);
  });

  it('rejeita TRUNCATE da trilha inteira', async () => {
    await comoTenant(tenantA);
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');

    // Honestidade sobre o que esta linha prova: a role de prova tambem nao tem
    // privilegio de `TRUNCATE`, entao o `42501` poderia vir do privilegio em vez
    // do trigger. Quem prova a existencia do trigger de statement e a asercao de
    // catalogo do caso seguinte; esta aqui fecha o comportamento observavel.
    await expect(cliente.query('truncate table user_action_logs')).rejects.toMatchObject({ code: '42501' });
  });

  it('mantem os dois triggers da trilha em ENABLE ALWAYS, ativos ate em sessao de replicacao', async () => {
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');

    const resultado = await cliente.query<{ nome: string; habilitado: string }>(`
      select t.tgname as nome, t.tgenabled as habilitado
        from pg_trigger t
        join pg_class c on c.oid = t.tgrelid
       where c.relname = 'user_action_logs'
         and not t.tgisinternal
       order by t.tgname
    `);

    expect(resultado.rows.map((linha) => ({ nome: linha.nome, habilitado: linha.habilitado }))).toEqual([
      { nome: 'trg_trilha_auditoria_append_only', habilitado: 'A' },
      { nome: 'trg_trilha_auditoria_sem_truncate', habilitado: 'A' }
    ]);
  });

  it('continua aceitando INSERT, que e o unico caminho de escrita legitimo da trilha', async () => {
    await comoTenant(tenantA);
    if (!cliente) throw new Error('Cliente da prova RLS nao foi inicializado.');

    const inserido = await cliente.query<{ id: string }>(
      `insert into user_action_logs (tenant_id, acao, metadados)
       values ($1, 'prova.append', '{"origem":"sintetica"}'::jsonb) returning id`,
      [tenantA]
    );
    expect(inserido.rows).toHaveLength(1);

    const conferencia = await cliente.query<{ acao: string }>(
      'select acao from user_action_logs where id = $1',
      [inserido.rows[0].id]
    );
    expect(conferencia.rows).toEqual([{ acao: 'prova.append' }]);
  });
  testarComOwnerDescartavel('Fase 314 rollback vazio preserva historico legado', async () => {
    if (!fonteDadosAdministrativa) throw new Error('Owner descartavel indisponivel.');
    const runner = fonteDadosAdministrativa.createQueryRunner(); await runner.connect(); await runner.startTransaction();
    try {
      const antes = await runner.query('select count(*)::int total from avaliacoes_antropometricas');
      await new ProtegerRetencaoAvaliacoes1720000001069().down(runner);
      expect(await runner.query('select count(*)::int total from avaliacoes_antropometricas')).toEqual(antes);
    } finally { await runner.rollbackTransaction(); await runner.release(); }
  });

  testarComOwnerDescartavel('Fase 313 reverte migration vazia no PostgreSQL sem apagar registros legados', async () => {
    if (!fonteDadosAdministrativa) throw new Error('Conexao administrativa descartavel indisponivel.');
    const runner = fonteDadosAdministrativa.createQueryRunner();
    await runner.connect();await runner.startTransaction();
    try {
      const antes = await runner.query('select count(*)::int as total from avaliacoes_antropometricas');
      await new AcompanhamentoGestacional1720000001068().down(runner);
      expect((await runner.query("select to_regclass('public.gestacoes_pacientes') as tabela"))[0].tabela).toBeNull();
      expect(await runner.query('select count(*)::int as total from avaliacoes_antropometricas')).toEqual(antes);
    } finally {await runner.rollbackTransaction();await runner.release();}
  });

  it('Fase 313 prova replay, referencias imutaveis, FKs e concorrencia no servico real', async () => {
    if (!executorTenant || !cliente || !fonteDadosRuntime) throw new Error('Banco da prova indisponivel.');
    const cripto = new CriptografiaDadosSensiveis();
    const servico = new ServicoGestacoesPaciente(executorTenant,cripto);
    const pacientes = new ServicoPacientes(executorTenant,cripto,{} as ServicoPortalCliente,servico);
    const u: UsuarioAutenticado = { tenantId: tenantA,usuarioId: usuarioIdTenantA,papel: 'Professional',permissoes: ['pacientes.ler','pacientes.gerenciar'],emailHash: 'sintetico' };
    await comoTenant(tenantA);
    await cliente.query("update pacientes set data_nascimento = '1990-01-01' where id = $1",[pacienteIdTenantA]);
    const pedido = { confirmar: true,chaveCriacao: randomUUID(),referencia: { pesoKg: 60,alturaCm: 160,origem: 'pre_gestacional_informado' as const } };
    const criadas = await Promise.all([servico.criar(tenantA,pacienteIdTenantA,u,pedido),servico.criar(tenantA,pacienteIdTenantA,u,pedido)]);
    expect(criadas[0].id).toBe(criadas[1].id);
    const g = criadas[0];
    await expect(servico.criar(tenantA,pacienteIdTenantA,u,{ ...pedido,referencia: { ...pedido.referencia,pesoKg: 61 } })).rejects.toThrow('Chave usada');
    await expect(servico.detalhe(tenantA,pacienteIdTenantB,g.id,u)).rejects.toThrow();
    const novos = await Promise.allSettled([servico.mudar(tenantA,pacienteIdTenantA,g.id,u,{ confirmar: true,versao: 1,referencia: { ...pedido.referencia,pesoKg: 62 } } as import('../../modulos/pacientes/aplicacao/dtos-gestacoes').NovaReferenciaGestacaoDto,'referencia'),servico.mudar(tenantA,pacienteIdTenantA,g.id,u,{ confirmar: true,versao: 1,referencia: { ...pedido.referencia,pesoKg: 63 } } as import('../../modulos/pacientes/aplicacao/dtos-gestacoes').NovaReferenciaGestacaoDto,'referencia')]);
    expect(novos.filter(r => r.status === 'fulfilled')).toHaveLength(1);expect(novos.filter(r => r.status === 'rejected')).toHaveLength(1);
    const atual = await servico.detalhe(tenantA,pacienteIdTenantA,g.id,u);
    expect(atual.numero).toBe(2);
    await expect(cliente.query('update referencias_gestacao set contexto_criptografado = $1 where gestacao_id = $2',[Buffer.from('sintetico'),g.id])).rejects.toMatchObject({ code: 'P0001' });
    await expect(cliente.query('delete from referencias_gestacao where gestacao_id = $1',[g.id])).rejects.toMatchObject({ code: 'P0001' });
    await expect(cliente.query('insert into referencias_gestacao(tenant_id,paciente_id,gestacao_id,numero,autor_usuario_id,contexto_criptografado) values ($1,$2,$3,9,$4,$5)',[tenantA,pacienteIdTenantB,g.id,usuarioIdTenantA,Buffer.from('sintetico')])).rejects.toMatchObject({ code: '23503' });
    const outroPaciente = await cliente.query<{ id: string }>('insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3) returning id',[tenantA,profissionalIdTenantA,Buffer.from('outro-paciente-sintetico')]);
    await expect(cliente.query('insert into referencias_gestacao(tenant_id,paciente_id,gestacao_id,numero,autor_usuario_id,contexto_criptografado) values ($1,$2,$3,9,$4,$5)',[tenantA,outroPaciente.rows[0].id,g.id,usuarioIdTenantA,Buffer.from('sintetico')])).rejects.toMatchObject({ code: '23503' });
    await expect(servico.detalhe(tenantA,outroPaciente.rows[0].id,g.id,u)).rejects.toThrow();
    const avaliacao = { condicaoGestacional: 'gestante' as const,chaveCriacao: randomUUID(),avaliadaEm: '2026-10-10',pesoKg: 65,alturaCm: 160,observacoes: 'Nota interna sintetica.',gestacao: { gestacaoId: g.id,referenciaNumero: 2,semanas: 22,dias: 0,tipo: 'unica' as const,risco: 'habitual' as const,origemIdadeGestacional: 'pre_natal' as const } };
    const registros = await Promise.all([pacientes.registrarAvaliacaoAntropometrica(tenantA,pacienteIdTenantA,usuarioIdTenantA,avaliacao,u),pacientes.registrarAvaliacaoAntropometrica(tenantA,pacienteIdTenantA,usuarioIdTenantA,avaliacao,u)]);
    expect(registros[0].id).toBe(registros[1].id);expect(registros[0].resultado.gestacional?.referencia?.pesoKg).toBe(atual.referencia.pesoKg);
    expect(JSON.stringify(registros[0].medidas)).not.toContain('_fingerprint');
    await expect(cliente.query('update avaliacoes_antropometricas set medidas_criptografadas = $1 where id = $2',[Buffer.from('sintetico'),registros[0].id])).rejects.toMatchObject({ code: 'P0001' });
    await cliente.query('update avaliacoes_antropometricas set metricas_compartilhadas_portal = $1 where id = $2',[JSON.stringify([]),registros[0].id]);
    // A reference revision racing an assessment must either preserve v2 or reject.
    const corrida = await Promise.allSettled([servico.mudar(tenantA,pacienteIdTenantA,g.id,u,{ confirmar: true,versao: atual.versao,referencia: { ...pedido.referencia,pesoKg: 64 } } as import('../../modulos/pacientes/aplicacao/dtos-gestacoes').NovaReferenciaGestacaoDto,'referencia'),pacientes.registrarAvaliacaoAntropometrica(tenantA,pacienteIdTenantA,usuarioIdTenantA,{ ...avaliacao,chaveCriacao: randomUUID() },u)]);
    expect(corrida[0].status).toBe('fulfilled');
    if (corrida[1].status === 'fulfilled') expect(corrida[1].value.resultado.gestacional?.referenciaNumero).toBe(2);
    else expect(corrida[1].reason.getStatus()).toBe(409);
    const apos = await servico.detalhe(tenantA,pacienteIdTenantA,g.id,u);
    expect(apos.numero).toBe(3);expect(apos.avaliacoes.find(a => a.id === registros[0].id)?.gestacional?.referenciaNumero).toBe(2);
    const fechamento = await Promise.allSettled([
      servico.mudar(tenantA,pacienteIdTenantA,g.id,u,{ confirmar: true,versao: apos.versao },'encerrar'),
      pacientes.registrarAvaliacaoAntropometrica(tenantA,pacienteIdTenantA,usuarioIdTenantA,{ ...avaliacao,chaveCriacao: randomUUID(),gestacao: { ...avaliacao.gestacao,referenciaNumero: 3 } },u)
    ]);
    expect(fechamento[0].status).toBe('fulfilled');
    if (fechamento[1].status === 'rejected') expect(fechamento[1].reason.getStatus()).toBe(409);
    await expect(pacientes.registrarAvaliacaoAntropometrica(tenantA,pacienteIdTenantA,usuarioIdTenantA,{ ...avaliacao,chaveCriacao: randomUUID(),gestacao: { ...avaliacao.gestacao,referenciaNumero: 3 } },u)).rejects.toThrow('encerrada');
    const novoResponsavel = await prepararDadosRepresentativos(tenantA,'transferencia-313');
    const transferencia = await Promise.allSettled([
      executorTenant.executar(tenantA,m => m.query('update pacientes set profissional_responsavel_id = $1 where id = $2',[novoResponsavel.profissionalId,pacienteIdTenantA])),
      servico.criar(tenantA,pacienteIdTenantA,u,{ ...pedido,chaveCriacao: randomUUID() })
    ]);
    expect(transferencia[0].status).toBe('fulfilled');
    if (transferencia[1].status === 'rejected') expect(transferencia[1].reason.getStatus()).toBe(404);
    await expect(servico.criar(tenantA,pacienteIdTenantA,u,pedido)).rejects.toThrow('Paciente nao encontrado');
    await cliente.query('update pacientes set profissional_responsavel_id = $1 where id = $2',[profissionalIdTenantA,pacienteIdTenantA]);
    await comoTenant(tenantB);
    expect((await cliente.query('select id from gestacoes_pacientes where id = $1',[g.id])).rows).toHaveLength(0);
    expect((await cliente.query('select id from referencias_gestacao where gestacao_id = $1',[g.id])).rows).toHaveLength(0);
    await comoTenant(tenantA);
    if (fonteDadosAdministrativa) {
      const runner = fonteDadosAdministrativa.createQueryRunner();await runner.connect();await runner.startTransaction();
      try {await expect(new AcompanhamentoGestacional1720000001068().down(runner)).rejects.toThrow('Rollback recusado');}
      finally {await runner.rollbackTransaction();await runner.release();}
    }
  },60000);

  it.each([
    ['conduta', "insert into condutas_terapeuticas(tenant_id,paciente_id,profissional_id,tipo) values ($1,$2,$3,'orientacao')"],
    ['diário', "insert into logs_diario_rapido(tenant_id,paciente_id,tipo,valor,registrado_em) select $1,$2,'humor','{}',now() where $3::uuid is not null"],
    ['anexo', `insert into arquivos_midia(tenant_id,paciente_id,tipo,categoria,bucket,chave_objeto,mime_type,tamanho_bytes,status,confirmado_em)
      select $1,$2,'documento','documento','bucket-sintetico',gen_random_uuid()::text,'application/pdf',10,'confirmado',now() where $3::uuid is not null`],
    ['consulta', `insert into agenda_consultas(tenant_id,paciente_id,profissional_id,titulo,inicio_em,fim_em,status,payload)
      values ($1,$2,$3,'Consulta sintética','2001-01-01T10:00:00Z','2001-01-01T11:00:00Z','concluida',
        jsonb_build_object('historico',jsonb_build_array(jsonb_build_object('acao','desfecho_registrado','status','concluida','registradoEm','2026-01-01T10:00:00.000Z'))))`]
  ])('CV-03 D1 %s recente segura a ficha pelos 20 anos sob a role runtime', async (_familia, registro) => {
    if (!executorTenant || !cliente) throw new Error('Banco descartavel indisponivel.');
    await comoTenant(tenantA);
    const id = (await cliente.query<{ id: string }>(
      'insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3) returning id',
      [tenantA,profissionalIdTenantA,Buffer.from('d1-nome-sintetico')])).rows[0].id;
    await cliente.query(registro, [tenantA,id,profissionalIdTenantA]);
    const u: UsuarioAutenticado = { tenantId: tenantA,usuarioId: usuarioIdTenantA,papel: 'Professional',permissoes: ['pacientes.ler','pacientes.gerenciar'],emailHash: 'sintetico' };
    const servico = new ServicoPacientes(executorTenant,new CriptografiaDadosSensiveis(),{} as ServicoPortalCliente);

    await expect(servico.solicitarEliminacaoDadosLgpd(tenantA,id,u)).resolves.toMatchObject({ status: 'RETENTION_HELD' });

    const { rows } = await cliente.query('select status_ciclo_vida,nome_criptografado,retention_until from pacientes where id=$1',[id]);
    expect(rows[0].status_ciclo_vida).toBe('RETENTION_HELD');
    expect(Buffer.from(rows[0].nome_criptografado).equals(Buffer.from('d1-nome-sintetico'))).toBe(true);
    expect(rows[0].retention_until.getTime()).toBeGreaterThan(Date.now());
  },60000);

  it('CV-01 eliminacao LGPD grava NULL nas colunas pessoais e de retencao, relido no banco', async () => {
    if (!executorTenant || !cliente) throw new Error('Banco descartavel indisponivel.');
    await comoTenant(tenantA);
    // Ficha que ficou em RETENTION_HELD com prazo ja vencido e sem registro clinico: a nova solicitacao elimina.
    const inserir = (sufixo: string) => cliente!.query<{ id: string }>(
      `insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado,contato_criptografado,data_nascimento,
         referencia_externa,status_ciclo_vida,retention_reason,retention_until,legal_basis,deletion_requested_at)
       values ($1,$2,$3,$4,'1990-01-01',$5,'RETENTION_HELD','prontuario_clinico_20_anos','2020-01-01T00:00:00Z',
         'cfn_594_2017_lei_13787_2018','2001-01-01T00:00:00Z') returning id`,
      [tenantA,profissionalIdTenantA,Buffer.from('cv01-nome-sintetico'),Buffer.from('cv01-contato-sintetico'),`cv01-${sufixo}-${randomUUID()}`]);
    const id = (await inserir('alvo')).rows[0].id;
    const vizinho = (await inserir('vizinho')).rows[0].id;
    const colunas = 'status_ciclo_vida,contato_criptografado,data_nascimento,referencia_externa,retention_reason,retention_until,legal_basis,deleted_at,nome_criptografado,busca_hashes';
    const ler = async (alvo: string) => (await cliente!.query(`select ${colunas} from pacientes where id=$1`,[alvo])).rows[0];
    const vizinhoAntes = await ler(vizinho);
    const u: UsuarioAutenticado = { tenantId: tenantA,usuarioId: usuarioIdTenantA,papel: 'Professional',permissoes: ['pacientes.ler','pacientes.gerenciar'],emailHash: 'sintetico' };
    const servico = new ServicoPacientes(executorTenant,new CriptografiaDadosSensiveis(),{} as ServicoPortalCliente);

    await expect(servico.solicitarEliminacaoDadosLgpd(tenantA,id,u)).resolves.toMatchObject({ status: 'DELETED' });

    const depois = await ler(id);
    expect(depois).toMatchObject({ status_ciclo_vida: 'DELETED',contato_criptografado: null,data_nascimento: null,referencia_externa: null,
      retention_reason: null,retention_until: null,legal_basis: 'lgpd_art_18_v_eliminacao' });
    expect(depois.deleted_at).toBeInstanceOf(Date);
    expect(Buffer.from(depois.nome_criptografado).equals(Buffer.from('cv01-nome-sintetico'))).toBe(false);
    expect(depois.busca_hashes ?? []).toEqual([]);
    expect((await cliente.query("select 1 from tombstones_exclusao_lgpd where tabela='pacientes' and registro_id=$1",[id])).rows).toHaveLength(1);
    // A limpeza fica restrita a esta ficha e a este tenant.
    expect(await ler(vizinho)).toEqual(vizinhoAntes);
    await expect(servico.solicitarEliminacaoDadosLgpd(tenantA,id,u)).rejects.toThrow('ja foram eliminados');
    // R4-680-01: ator valido do tenant B (usuario e profissional do proprio B). A recusa precisa ser de escopo da ficha.
    const uB: UsuarioAutenticado = { ...u,tenantId: tenantB,usuarioId: usuarioIdTenantB };
    expect(profissionalIdTenantB).toBeTruthy();
    const recusaB = servico.solicitarEliminacaoDadosLgpd(tenantB,vizinho,uB);
    await expect(recusaB).rejects.toBeInstanceOf(NotFoundException);
    await expect(recusaB).rejects.toThrow('Paciente nao encontrado');
    // A barreira e do banco, nao so do filtro da aplicacao: sob a role runtime no contexto de B, o id de A nao existe.
    await comoTenant(tenantB);
    expect((await cliente.query('select id from pacientes where id = any($1::uuid[])',[[id,vizinho]])).rows).toHaveLength(0);
    await comoTenant(tenantA);
    expect(await ler(vizinho)).toEqual(vizinhoAntes);
  },60000);

  it.each(['DELETED', 'RETENTION_HELD'] as const)('eliminação LGPD %s encerra a conta Patient e preserva a da equipe', async (status) => {
    if (!executorTenant || !cliente) throw new Error('Banco descartavel indisponivel.');
    await comoTenant(tenantA);
    const conta = async (role: string) => (await cliente!.query<{ id: string }>(
      `insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
       values ($1, $2, $3, 'pbkdf2$1$00$00', $4) returning id`,
      [tenantA, `conta-elim-${role}-${randomUUID()}`, Buffer.from(`email-sintetico-${role}`), role])).rows[0].id;
    const ficha = async (usuarioId: string | null) => {
      const { rows: [{ id }] } = await cliente!.query<{ id: string }>(
        `insert into pacientes(tenant_id,profissional_responsavel_id,usuario_id,nome_criptografado) values ($1,$2,$3,$4) returning id`,
        [tenantA, profissionalIdTenantA, usuarioId, Buffer.from('conta-elim-nome-sintetico')]);
      if (status === 'RETENTION_HELD') {
        await cliente!.query(`insert into evolucoes_clinicas (tenant_id, paciente_id, autor_usuario_id, titulo, conteudo_criptografado)
          values ($1,$2,$3,'Registro sintético',$4)`, [tenantA, id, usuarioIdTenantA, Buffer.from('evolucao-sintetica')]);
      }
      return id;
    };
    const ler = async (id: string) => (await cliente!.query(
      'select ativo, email_hash, email_criptografado, senha_hash from usuarios where id=$1', [id])).rows[0];
    const u: UsuarioAutenticado = { tenantId: tenantA,usuarioId: usuarioIdTenantA,papel: 'Professional',permissoes: ['pacientes.ler','pacientes.gerenciar'],emailHash: 'sintetico' };
    const servico = new ServicoPacientes(executorTenant,new CriptografiaDadosSensiveis(),{} as ServicoPortalCliente);

    // R4-717-01: sessões e refresh tokens abertos da conta, para conferir quem perde o acesso.
    const acessos = async (usuarioId: string) => {
      await cliente!.query("insert into sessoes_usuario(tenant_id,usuario_id,expira_em) values($1,$2,now()+interval '1 hour')", [tenantA, usuarioId]);
      await cliente!.query(
        "insert into refresh_tokens (tenant_id, usuario_id, token_hash, familia_token, expira_em) values ($1, $2, $3, $4, now() + interval '30 days')",
        [tenantA, usuarioId, `conta-elim-${randomUUID()}`, randomUUID()]);
    };
    const abertos = async (usuarioId: string) => (await cliente!.query<{ sessoes: string; tokens: string }>(
      `select (select count(*) from sessoes_usuario where usuario_id = $1 and revogado_em is null) as sessoes,
              (select count(*) from refresh_tokens where usuario_id = $1 and revogado_em is null) as tokens`, [usuarioId])).rows[0];

    const contaPaciente = await conta('Patient');
    await acessos(contaPaciente);
    const revogacaoAnterior = new Date('2020-01-01T00:00:00.000Z');
    const [{ id: refreshHistorico }] = (await cliente.query<{ id: string }>(
      `insert into refresh_tokens (tenant_id, usuario_id, token_hash, familia_token, expira_em, revogado_em)
       values ($1,$2,$3,$4,now()+interval '30 days',$5) returning id`,
      [tenantA, contaPaciente, `conta-elim-${randomUUID()}`, randomUUID(), revogacaoAnterior])).rows;
    const antes = await ler(contaPaciente);
    await expect(servico.solicitarEliminacaoDadosLgpd(tenantA, await ficha(contaPaciente), u)).resolves.toMatchObject({ status });
    const depois = await ler(contaPaciente);
    expect(depois.ativo).toBe(false);
    if (status === 'DELETED') {
      expect(depois.email_hash).toMatch(/^eliminado:/);
      expect(depois.email_criptografado).not.toEqual(antes.email_criptografado);
      expect(new ServicoSenhas().verificar('qualquer-senha', depois.senha_hash)).toBe(false);
    } else {
      expect(depois).toEqual({ ...antes, ativo: false });
    }
    expect(await abertos(contaPaciente)).toEqual({ sessoes: '0', tokens: '0' });
    expect((await cliente.query('select revogado_em from refresh_tokens where tenant_id=$1 and id=$2',
      [tenantA, refreshHistorico])).rows).toEqual([{ revogado_em: revogacaoAnterior }]);
    expect((await cliente.query(
      'select motivo_revogacao from sessoes_usuario where tenant_id=$1 and usuario_id=$2', [tenantA, contaPaciente])).rows)
      .toEqual([{ motivo_revogacao: 'acesso_alterado' }]);

    // Ficha ligada por engano a uma conta da equipe: a eliminação segue, mas a conta não é alterada e mantém o acesso.
    const contaEquipe = await conta('Collaborator');
    await acessos(contaEquipe);
    const equipeAntes = await ler(contaEquipe);
    await expect(servico.solicitarEliminacaoDadosLgpd(tenantA, await ficha(contaEquipe), u)).resolves.toMatchObject({ status });
    expect(await ler(contaEquipe)).toEqual(equipeAntes);
    expect(await abertos(contaEquipe)).toEqual({ sessoes: '1', tokens: '1' });

    const representanteId = await conta('Patient');
    await acessos(representanteId);
    const semConta = await ficha(null);
    const outraFicha = await ficha(null);
    await cliente.query(`insert into vinculos_representacao_paciente (tenant_id, paciente_id, representante_usuario_id, verificado_por, tipo_verificacao)
      values ($1,$2,$4,$5,'presencial'), ($1,$3,$4,$5,'presencial')`, [tenantA, semConta, outraFicha, representanteId, u.usuarioId]);
    const representante: UsuarioAutenticado = { ...u, usuarioId: representanteId, papel: 'Patient', permissoes: [] };
    const acesso = (id: string) => executorTenant!.executar(tenantA, g => autorizarPacientePortal(g, representante, id, 'leitura'));
    await expect(acesso(semConta)).resolves.toBe('representante');
    await expect(servico.solicitarEliminacaoDadosLgpd(tenantA, semConta, u)).resolves.toMatchObject({ status });
    expect((await cliente.query(`select revogado_por, revogado_em from vinculos_representacao_paciente
      where tenant_id=$1 and paciente_id=$2 and representante_usuario_id=$3`, [tenantA, semConta, representanteId])).rows)
      .toEqual([{ revogado_por: u.usuarioId, revogado_em: expect.any(Date) }]);
    await expect(acesso(semConta)).rejects.toMatchObject({ status: 403 });
    await expect(acesso(outraFicha)).resolves.toBe('representante');
    expect(await abertos(representanteId)).toEqual({ sessoes: '1', tokens: '1' });
  },60000);

  it.each(['leitura do portal', 'alteração do vínculo', 'mensagem da conversa'] as const)(
    'eliminação LGPD ordena os locks da conta e da ficha durante %s', async (operacao) => {
    if (!executorTenant || !cliente) throw new Error('Banco descartavel indisponivel.');
    const dados = await prepararDadosRepresentativos(tenantA, `ordem-eliminacao-${randomUUID()}`);
    const novasContas = await cliente.query<{ id: string }>(`insert into usuarios (tenant_id, email_hash, email_criptografado, senha_hash, role)
      values ($1,$2,$4,'senha-sintetica','Patient'), ($1,$3,$4,'senha-sintetica','Patient') returning id`,
      [tenantA, randomUUID(), randomUUID(), Buffer.from('email-sintetico')]);
    const [{ id: contaInicial }, { id: contaNova }] = novasContas.rows;
    await cliente.query('update pacientes set usuario_id=$2 where id=$1', [dados.pacienteId, contaInicial]);
    const profissional: UsuarioAutenticado = { tenantId: tenantA, usuarioId: dados.usuarioId,
      papel: 'Professional', permissoes: ['pacientes.gerenciar'], emailHash: 'sintetico' };
    const titular: UsuarioAutenticado = { ...profissional, usuarioId: contaInicial, papel: 'Patient', permissoes: [] };
    const executor = executorTenant;
    let pidEliminacao: number | undefined;
    const observado = { executar: <T>(t: string, fn: (g: EntityManager) => Promise<T>) => executor.executar(t, async g => {
      await g.query("set local lock_timeout = '10s'");
      [{ pid: pidEliminacao }] = await g.query('select pg_backend_pid() as pid');
      return fn(g);
    }) };
    const servico = new ServicoPacientes(observado as ExecutorTenant, new CriptografiaDadosSensiveis(), {} as ServicoPortalCliente);
    let eliminacao: Promise<unknown> | undefined;
    try {
      await executor.executar(tenantA, async g => {
        if (operacao === 'mensagem da conversa') {
          await g.query('select id from pacientes where tenant_id=$1 and id=$2 for update', [tenantA, dados.pacienteId]);
        } else {
          await g.query('select id from usuarios where tenant_id=$1 and id=$2 for share', [tenantA, contaInicial]);
        }
        eliminacao = servico.solicitarEliminacaoDadosLgpd(tenantA, dados.pacienteId, profissional).then(r => r.status, e => e);
        let bloqueada = false;
        for (let i = 0; i < 100 && !bloqueada; i += 1) {
          if (pidEliminacao !== undefined) {
            [{ bloqueada }] = await g.query('select pg_backend_pid() = any(pg_blocking_pids($1)) as bloqueada', [pidEliminacao]);
          }
          if (!bloqueada) await new Promise(resolve => setTimeout(resolve, 50));
        }
        expect(bloqueada).toBe(true);
        if (operacao === 'mensagem da conversa') {
          // O lock da conta ainda deixa a FK de autoria adquirir FOR KEY SHARE enquanto a ficha é usada pela conversa.
          await g.query('select id from usuarios where tenant_id=$1 and id=$2 for key share nowait', [tenantA, contaInicial]);
          const [{ id: conversaId }] = await g.query(`insert into conversas_portal_paciente
            (tenant_id, paciente_id, profissional_responsavel_id, ultima_mensagem_em) values ($1,$2,$3,now()) returning id`,
            [tenantA, dados.pacienteId, dados.profissionalId]);
          await g.query(`insert into mensagens_portal_paciente (tenant_id, conversa_id, autor_usuario_id, autor_tipo, conteudo_criptografado)
            values ($1,$2,$3,'paciente',$4)`, [tenantA, conversaId, contaInicial, Buffer.from('mensagem-sintetica')]);
        } else {
          // A ficha ainda está livre enquanto a eliminação espera pelo FOR SHARE da conta.
          await g.query('select id from pacientes where tenant_id=$1 and id=$2 for update nowait', [tenantA, dados.pacienteId]);
          await expect(autorizarPacientePortal(g, titular, dados.pacienteId, 'leitura')).resolves.toBe('propria');
        }
        if (operacao === 'alteração do vínculo') {
          await g.query('update pacientes set usuario_id=$3 where tenant_id=$1 and id=$2', [tenantA, dados.pacienteId, contaNova]);
        }
      });
    } finally {
      await eliminacao;
    }
    if (operacao !== 'alteração do vínculo') {
      const statusEsperado = operacao === 'mensagem da conversa' ? 'RETENTION_HELD' : 'DELETED';
      await expect(eliminacao).resolves.toBe(statusEsperado);
      await expect(executor.executar(tenantA, g => autorizarPacientePortal(g, titular, dados.pacienteId, 'leitura')))
        .rejects.toMatchObject({ status: 403 });
    } else {
      await expect(eliminacao).resolves.toMatchObject({ status: 409 });
      expect((await cliente.query('select usuario_id, status_ciclo_vida from pacientes where id=$1', [dados.pacienteId])).rows)
        .toEqual([{ usuario_id: contaNova, status_ciclo_vida: 'ACTIVE' }]);
      expect((await cliente.query('select ativo from usuarios where id=any($1::uuid[])', [[contaInicial, contaNova]])).rows)
        .toEqual([{ ativo: true }, { ativo: true }]);
    }
  },60000);

  it('Fase 314 preserva snapshot, concorrencia, RLS e recusa DELETE fisico', async () => {
    if (!executorTenant || !cliente) throw new Error('Banco descartavel indisponivel.');
    await comoTenant(tenantA);
    const novo = await cliente.query<{ id: string }>("insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado,data_nascimento) values ($1,$2,$3,'2024-01-01') returning id",[tenantA,profissionalIdTenantA,Buffer.from('paciente-sintetico-pediatrico')]);
    const id = novo.rows[0].id;
    const u: UsuarioAutenticado = { tenantId: tenantA,usuarioId: usuarioIdTenantA,papel: 'Professional',permissoes: ['pacientes.ler','pacientes.gerenciar'],emailHash: 'sintetico' };
    const servico = new ServicoPacientes(executorTenant,new CriptografiaDadosSensiveis(),{} as ServicoPortalCliente);
    const pedido = { chaveCriacao: randomUUID(),avaliadaEm: '2024-02-01',pesoKg: 0.8,alturaCm: 28,pediatrico: { confirmado: true as const,nascimento: '2024-01-01',sexoCurva: 'nao_informado' as const,tecnica: 'deitado' as const,edema: 'desconhecido' as const,nascimentoTipo: 'prematuro' as const,tipoMedida: 'pos_natal' as const,semanasNascimento: 30,diasNascimento: 0,origemGestacional: 'documentada' as const } };
    const criadas = await Promise.all([servico.registrarAvaliacaoAntropometrica(tenantA,id,usuarioIdTenantA,pedido,u),servico.registrarAvaliacaoAntropometrica(tenantA,id,usuarioIdTenantA,pedido,u)]);
    expect(criadas[0].id).toBe(criadas[1].id);
    expect(criadas[0].resultado.pediatrico?.idade?.dias).toBe(31);
    // CL10: revalida papel e permissão inclusive antes do replay salvo.
    for (const papel of ['Collaborator','SuperAdmin'] as const) await expect(servico.registrarAvaliacaoAntropometrica(tenantA,id,usuarioIdTenantA,pedido,{ ...u,papel })).rejects.toThrow('Escrita pediatrica');
    await expect(servico.registrarAvaliacaoAntropometrica(tenantA,id,usuarioIdTenantA,pedido,{ ...u,permissoes: ['pacientes.ler'] })).rejects.toThrow('Escrita pediatrica');
    expect((await servico.listarAcompanhamentoPediatrico(tenantA,id,{ ...u,papel: 'Collaborator' })).itens).toHaveLength(1);
    await expect(servico.registrarAvaliacaoAntropometrica(tenantA,id,usuarioIdTenantA,{ ...pedido,pesoKg: 0.9 },u)).rejects.toThrow('Chave usada');
    expect((await servico.listarAcompanhamentoPediatrico(tenantA,id,u)).itens).toHaveLength(1);
    // Two filtered legacy rows one microsecond apart must not skip the snapshot.
    const legadoCifrado = new CriptografiaDadosSensiveis().criptografar('{}');
    const legados = await cliente.query<{ id: string }>(`insert into avaliacoes_antropometricas
      (tenant_id,paciente_id,autor_usuario_id,avaliada_em,medidas_criptografadas,resultado_criptografado,criado_em)
      select tenant_id,paciente_id,autor_usuario_id,avaliada_em,medidas_criptografadas,$2,
        criado_em + n * interval '1 microsecond'
      from avaliacoes_antropometricas cross join generate_series(1,2) n where id=$1
      returning id`,[criadas[0].id,legadoCifrado]);
    const primeira = await servico.listarAcompanhamentoPediatrico(tenantA,id,u,{ limite: 1 });
    expect(primeira.itens).toHaveLength(0);expect(primeira.temMaisHistorico).toBe(true);
    expect(legados.rows.map(r => r.id)).toContain(primeira.proximoCursor);
    const segunda = await servico.listarAcompanhamentoPediatrico(tenantA,id,u,{ limite: 1,cursor: primeira.proximoCursor });
    expect(segunda.itens).toHaveLength(0);expect(segunda.proximoCursor).not.toBe(primeira.proximoCursor);
    const terceira = await servico.listarAcompanhamentoPediatrico(tenantA,id,u,{ limite: 1,cursor: segunda.proximoCursor });
    expect(terceira.itens.map(i => i.id)).toEqual([criadas[0].id]);
    expect(terceira.temMaisHistorico).toBe(false);expect(terceira.proximoCursor).toBeUndefined();

    await expect(servico.listarAcompanhamentoPediatrico(tenantB,id,{ ...u,tenantId: tenantB })).rejects.toThrow();
    await cliente.query("update pacientes set data_nascimento='2024-01-02' where id=$1",[id]);
    expect(await servico.registrarAvaliacaoAntropometrica(tenantA,id,usuarioIdTenantA,pedido,u)).toEqual(criadas[0]);
    await expect(cliente.query('update avaliacoes_antropometricas set resultado_criptografado=$1 where id=$2',[Buffer.from('{}'),criadas[0].id])).rejects.toMatchObject({ code: 'P0001' });
    await comoTenant(tenantB);
    expect((await cliente.query('select id from avaliacoes_antropometricas where id=$1',[criadas[0].id])).rows).toHaveLength(0);
    await comoTenant(tenantA);
    await expect(cliente.query('delete from avaliacoes_antropometricas where id=$1',[criadas[0].id])).rejects.toMatchObject({ code: 'P0001' });
    const outro = await prepararDadosRepresentativos(tenantA,'transferencia-314');
    await cliente.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[outro.profissionalId,id]);
    await expect(servico.registrarAvaliacaoAntropometrica(tenantA,id,usuarioIdTenantA,pedido,u)).rejects.toThrow('Paciente nao encontrado');
    await expect(servico.listarAcompanhamentoPediatrico(tenantA,id,u)).rejects.toThrow('Paciente nao encontrado');
    await cliente.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[profissionalIdTenantA,id]);
    if (fonteDadosAdministrativa) {
      const runner = fonteDadosAdministrativa.createQueryRunner(); await runner.connect(); await runner.startTransaction();
      try { await expect(new ProtegerRetencaoAvaliacoes1720000001069().down(runner)).rejects.toThrow('Rollback recusado'); }
      finally { await runner.rollbackTransaction(); await runner.release(); }
    }

  },60000);

  it('PA05 prévia usa lock compartilhado e nega leitura depois da transferência', async () => {
    if (!cliente || !fonteDadosRuntime || !executorTenant) throw new Error('Banco descartável indisponível.');
    await comoTenant(tenantA);
    const { usuarioId: usuarioIdPa05, pacienteId: pacienteIdPa05, profissionalId: profissionalIdPa05 } = await prepararDadosRepresentativos(tenantA, 'pa05-previa-isolada');
    const planoId=randomUUID(),versaoId=randomUUID(),cripto=new CriptografiaDadosSensiveis();
    const flags={horario:true,macros:false,medidasCaseiras:true,orientacoes:true,substituicoesExpandidas:false,modoCompacto:false};
    await cliente.query('insert into planos_alimentares(id,tenant_id,paciente_id,profissional_id,criado_por_usuario_id,titulo_criptografado) values ($1,$2,$3,$4,$5,$6)',[planoId,tenantA,pacienteIdPa05,profissionalIdPa05,usuarioIdPa05,cripto.criptografar('Prévia sintética')]);
    await cliente.query('insert into plano_alimentar_versoes(id,tenant_id,plano_id,numero,criado_por_usuario_id,apresentacao_snapshot_criptografado,apresentacao_revisao) values($1,$2,$3,1,$4,$5,1)',[versaoId,tenantA,planoId,usuarioIdPa05,cripto.criptografar(JSON.stringify({schemaVersao:1,profissional:flags,paciente:flags}))]);
    await comoTenant(tenantB);
    expect((await cliente.query('select id from plano_alimentar_versoes where id=$1',[versaoId])).rowCount).toBe(0);
    await comoTenant(tenantA);
    const usuario={tenantId:tenantA,usuarioId:usuarioIdPa05,papel:'Professional',emailHash:'sintetico-pa05',permissoes:['planos_alimentares.ler']} as UsuarioAutenticado;
    let liberar!:()=>void,sinalizar!:()=>void;
    const barreira=new Promise<void>(r=>{liberar=r;});
    const carregou=new Promise<void>(r=>{sinalizar=r;});
    const executorPausado={executar:<T>(tenantId:string,operacao:(m:EntityManager)=>Promise<T>)=>fonteDadosRuntime!.transaction(async manager=>{
      await manager.query("select set_config('app.tenant_id',$1,true)",[tenantId]);
      const instrumentado=new Proxy(manager,{get(alvo,chave,receptor){
        if(chave==='getRepository') return (classe:Function)=>{
          const repo=alvo.getRepository(classe as never);
          if(classe!==PlanoAlimentarVersaoOrm) return repo;
          return new Proxy(repo,{get(r,k){
            if(k==='findOne') return async(opcoes:Parameters<typeof repo.findOne>[0])=>{const linhas=await repo.findOne(opcoes);sinalizar();await barreira;return linhas;};
            const v=Reflect.get(r,k,r);return typeof v==='function'?v.bind(r):v;
          }});
        };
        const v=Reflect.get(alvo,chave,receptor);return typeof v==='function'?v.bind(alvo):v;
      }});
      return operacao(instrumentado);
    })} as ExecutorTenant;
    const novo=await prepararDadosRepresentativos(tenantA,'pa05-previa-transferencia');
    const preview=new ServicoPlanosAlimentares(executorPausado,cripto).obterApresentacaoPaciente(tenantA,pacienteIdPa05,planoId,1,usuario);
    await carregou;
    const transferir=fonteDadosRuntime.transaction(async m=>{
      await m.query("select set_config('app.tenant_id',$1,true)",[tenantA]);
      await m.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[novo.profissionalId,pacienteIdPa05]);
    });
    let bloqueada=false;
    try {
      const fim=Date.now()+5000;
      while(Date.now()<fim){
        const q=await cliente.query("select 1 from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query ilike 'update pacientes set profissional_responsavel_id%'");
        if(q.rowCount){bloqueada=true;break;} await new Promise(r=>setTimeout(r,10));
      }
    } finally { liberar(); }
    const resultados=await Promise.allSettled([preview,transferir]);
    try {
      expect(bloqueada).toBe(true);
      expect(resultados[0].status).toBe('fulfilled');expect(resultados[1].status).toBe('fulfilled');
      await expect(new ServicoPlanosAlimentares(executorTenant,cripto).obterApresentacaoPaciente(tenantA,pacienteIdPa05,planoId,1,usuario)).rejects.toThrow('Paciente nao encontrado');
    } finally {await cliente.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[profissionalIdPa05,pacienteIdPa05]);}
  },60000);

  async function prepararCenarioPa06(sufixo: string) {
    if (!cliente || !executorTenant) throw new Error('Banco descartável indisponível.');
    await comoTenant(tenantA);
    const dados = await prepararDadosRepresentativos(tenantA, sufixo);
    const cripto = new CriptografiaDadosSensiveis();
    const planoId = randomUUID(), versaoId = randomUUID(), avaliacaoId = randomUUID();
    await cliente.query(`insert into planos_alimentares (id,tenant_id,paciente_id,profissional_id,criado_por_usuario_id,titulo_criptografado) values ($1,$2,$3,$4,$5,$6)`, [planoId, tenantA, dados.pacienteId, dados.profissionalId, dados.usuarioId, cripto.criptografar('Plano sintético PA06')]);
    await cliente.query(`insert into plano_alimentar_versoes (id,tenant_id,plano_id,numero,criado_por_usuario_id) values ($1,$2,$3,1,$4)`, [versaoId, tenantA, planoId, dados.usuarioId]);
    await cliente.query(`insert into avaliacoes_antropometricas (id,tenant_id,paciente_id,autor_usuario_id,avaliada_em,sexo,idade_anos,medidas_criptografadas,resultado_criptografado) values ($1,$2,$3,$4,'2026-08-01','masculino',35,$5,$6)`, [avaliacaoId, tenantA, dados.pacienteId, dados.usuarioId, cripto.criptografar(JSON.stringify({ pesoKg: 80, alturaCm: 180 })), cripto.criptografar('{}')]);
    const usuario = { tenantId: tenantA, usuarioId: dados.usuarioId, papel: 'Professional', emailHash: 'sintetico-pa06', permissoes: ['planos_alimentares.ler', 'planos_alimentares.gerenciar'] } as UsuarioAutenticado;
    const documento = {
      schemaVersao: 1 as const, avaliacaoAntropometricaId: avaliacaoId,
      formula: 'mifflin_st_jeor_1990' as const, fatorAtividade: 1.4,
      carboidratosBasisPoints: 5000, proteinasBasisPoints: 2000, gordurasBasisPoints: 3000,
      possuiCondicaoEspecial: false, aplicabilidadeFormulaConfirmada: true,
      objetivos: 'Objetivo sintético', observacoes: 'Observação inicial sintética',
      justificativaDivergenciaClinica: 'Exemplo sintético com ajuste planejado',
      refeicoes: [{ chaveCliente: 'r-sintetica', nome: 'Refeição sintética', itens: [{ chaveCliente: 'i-sintetico', descricao: 'Item sintético', quantidade: 1, unidade: 'porção', porcaoGramas: 100, nutrientesPor100g: { energiaKcal: 100, proteinasG: 10, carboidratosG: 20, gordurasG: 2 }, substituicoes: [] }] }]
    };
    return { ...dados, cripto, usuario, documento, planoId, versaoId, servico: new ServicoPlanosAlimentares(executorTenant, cripto) };
  }

  async function prepararCenarioFood05(sufixo:string){
    const c=await prepararCenarioPa06(sufixo),documento:any=c.documento;
    const alternativa:any={chaveCliente:'a-food05',descricao:'Alternativa sintética FOOD05',quantidade:1,unidade:'porção',liberadaParaPaciente:false,preferida:false,nutrientesPor100g:{energiaKcal:40,proteinasG:4,carboidratosG:8,gordurasG:1}};
    documento.refeicoes[0].itens[0].substituicoes=[alternativa];
    const fontes=new FontesGruposSubstituicoes(c.cripto);
    const previa=new ServicoEquivalenciasPlano(executorTenant!,c.cripto,fontes,new ServicoGruposSubstituicoes(executorTenant!,c.cripto,fontes));
    const pedido={versaoId:c.versaoId,rascunhoRevisaoEsperada:0,documentoEdicao:documento,itemChave:'i-sintetico',nutriente:'energiaKcal',alternativas:[alternativa],politica:{passoPorcaoGramas:'1'}};
    const r=await previa.prever(tenantA,c.pacienteId,c.planoId,c.usuario,pedido),linha=r.alternativas[0];
    if(linha.resultado.estado!=='calculavel')throw new Error('Fixture FOOD05 não calculável.');
    alternativa.porcaoGramas=linha.resultado.porcaoEfetivaGramas;
    alternativa.equivalencia={acao:'calcular',aplicacaoId:randomUUID(),nutriente:'energiaKcal',politica:{passoPorcaoGramas:'1'},porcaoEfetiva:linha.resultado.porcaoEfetivaGramas,fingerprintEsperado:linha.fingerprint};
    const salvar=(doc=documento,revisao=0,executor=executorTenant!)=>new ServicoPlanosAlimentares(executor,c.cripto).salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:revisao,documento:doc});
    return {...c,documento,pedido,previa,salvar};
  }
  it('FOOD05 PostgreSQL: CAS real, corpo manipulado, tenant e carteira não gravam resultados indevidos',async()=>{
    const c=await prepararCenarioFood05('food05-cas');
    const outro=await prepararDadosRepresentativos(tenantA,'food05-outro-profissional');
    await expect(c.previa.prever(tenantA,c.pacienteId,c.planoId,{...c.usuario,usuarioId:outro.usuarioId},c.pedido)).rejects.toMatchObject({status:404});
    await expect(c.previa.prever(tenantB,c.pacienteId,c.planoId,{...c.usuario,tenantId:tenantB},c.pedido)).rejects.toMatchObject({status:404});
    const adulterado=JSON.parse(JSON.stringify(c.documento));adulterado.refeicoes[0].itens[0].substituicoes[0].equivalencia.fingerprintEsperado='0'.repeat(64);
    await expect(c.salvar(adulterado)).rejects.toMatchObject({status:409});
    const antes=await executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao,edicao_snapshot_criptografado from plano_alimentar_versoes where id=$1',[c.versaoId]));expect(antes[0]).toMatchObject({rascunho_revisao:0,edicao_snapshot_criptografado:null});
    const disputa=await Promise.allSettled([c.salvar(),c.salvar()]);expect(disputa.filter(x=>x.status==='fulfilled')).toHaveLength(1);expect((disputa.find(x=>x.status==='rejected') as PromiseRejectedResult).reason).toMatchObject({status:409});
    const linhas=await executorTenant!.executar(tenantA,g=>g.query('select s.motor_calculo_versao from plano_alimentar_substituicoes s join plano_alimentar_itens i on i.id=s.item_id join plano_alimentar_refeicoes r on r.id=i.refeicao_id where r.versao_id=$1',[c.versaoId]));expect(linhas).toEqual([{motor_calculo_versao:'nutricao-decimal-v1'}]);
  },60000);
  it('FOOD05 PostgreSQL: rollback após falha materializando filho conserva cipher e revisão anteriores',async()=>{
    const c=await prepararCenarioFood05('food05-rollback');const primeira:any=await c.salvar();
    const ler=()=>executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao,edicao_snapshot_criptografado from plano_alimentar_versoes where id=$1',[c.versaoId]));const antes=await ler();
    const falhar={executar:<T>(tenantId:string,operacao:(g:EntityManager)=>Promise<T>)=>executorTenant!.executar(tenantId,g=>{
      const proxy=new Proxy(g,{get(alvo,k){if(k==='getRepository')return(classe:Function)=>{const r=alvo.getRepository(classe as never);if(classe!==PlanoAlimentarSubstituicaoOrm)return r;return new Proxy(r,{get(repo,campo){if(campo==='save')return async()=>{throw new Error('Falha sintética de persistência FOOD05');};const v=Reflect.get(repo,campo,repo);return typeof v==='function'?v.bind(repo):v;}});};const v=Reflect.get(alvo,k,alvo);return typeof v==='function'?v.bind(alvo):v;}});return operacao(proxy);
    })} as ExecutorTenant;
    primeira.documentoEdicao.refeicoes[0].nome='Nova edição sintética';await expect(c.salvar(primeira.documentoEdicao,1,falhar)).rejects.toThrow('Falha sintética de persistência FOOD05');expect(await ler()).toEqual(antes);
    const vigente:any=await c.servico.obter(tenantA,c.pacienteId,c.planoId,c.usuario);expect(JSON.stringify(vigente)).toContain('calculada_revisada');
  },60000);
  it('FOOD05 PostgreSQL: falha na segunda alternativa selecionada não persiste aplicação parcial',async()=>{
    const c=await prepararCenarioFood05('food05-multi-rollback');
    const documento=JSON.parse(JSON.stringify(c.documento));
    const item=documento.refeicoes[0].itens[0];
    const primeira=item.substituicoes[0];
    delete primeira.equivalencia;
    const segunda:any={
      chaveCliente:'a-food05-segunda',
      descricao:'Segunda alternativa sintética',
      quantidade:1,
      unidade:'porção',
      porcaoGramas:100,
      nutrientesPor100g:{energiaKcal:80,proteinasG:8,carboidratosG:16,gordurasG:2},
      liberadaParaPaciente:false,
      preferida:false
    };
    item.substituicoes.push(segunda);
    const pedido={...c.pedido,documentoEdicao:documento,alternativas:[primeira,segunda]};
    const previa=await c.previa.prever(tenantA,c.pacienteId,c.planoId,c.usuario,pedido);
    for(const alternativa of [primeira,segunda]){
      const linha=previa.alternativas.find((x:any)=>x.chaveCliente===alternativa.chaveCliente);
      if(!linha||linha.resultado.estado!=='calculavel')throw new Error('Fixture de alternativa FOOD05 não calculável.');
      alternativa.porcaoGramas=linha.resultado.porcaoEfetivaGramas;
      alternativa.equivalencia={acao:'calcular',aplicacaoId:randomUUID(),nutriente:'energiaKcal',politica:{passoPorcaoGramas:'1'},porcaoEfetiva:linha.resultado.porcaoEfetivaGramas,fingerprintEsperado:linha.fingerprint};
    }
    segunda.equivalencia.fingerprintEsperado='0'.repeat(64);

    await expect(c.salvar(documento)).rejects.toMatchObject({status:409});
    const rascunho=await executorTenant!.executar(tenantA,g=>g.query(
      'select rascunho_revisao,edicao_snapshot_criptografado from plano_alimentar_versoes where id=$1',[c.versaoId]
    ));
    expect(rascunho).toEqual([{rascunho_revisao:0,edicao_snapshot_criptografado:null}]);
    const filhos=await executorTenant!.executar(tenantA,g=>g.query(
      `select count(*)::int as total from plano_alimentar_substituicoes s
       join plano_alimentar_itens i on i.id=s.item_id and i.tenant_id=s.tenant_id
       join plano_alimentar_refeicoes r on r.id=i.refeicao_id and r.tenant_id=i.tenant_id
       where r.versao_id=$1`,[c.versaoId]
    ));
    expect(filhos).toEqual([{total:0}]);
  },60000);
  it('FOOD05 PostgreSQL: pendência, publicação e nova versão conservam matemática original e bloqueio legado',async()=>{
    const c=await prepararCenarioFood05('food05-historico');await c.salvar();
    await c.servico.revisar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:1});
    await c.servico.publicar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:2});
    const nova:any=await c.servico.criarNovaVersao(tenantA,c.pacienteId,c.planoId,c.usuario);expect(nova.equivalenciasAplicadas['a-food05']).toMatchObject({estado:'calculada_revisada',porcaoEfetivaGramas:'250'});
    const d=nova.documentoEdicao;d.refeicoes[0].itens[0].porcaoGramas=200;
    const pendente:any=await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:0,documento:d});expect(pendente.equivalenciasAplicadas['a-food05']).toMatchObject({estado:'revisao_pendente',resultado:{obtido:'100'}});
    await expect(c.servico.revisar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:1})).rejects.toMatchObject({status:400});
    const publicada:any=await c.servico.obterVersao(tenantA,c.pacienteId,c.planoId,1,c.usuario);expect(publicada.equivalenciasAplicadas['a-food05'].estado).toBe('calculada_revisada');expect(JSON.stringify(publicada.refeicoes)).not.toMatch(/comandoHash|dependenciasHash|snapshotAlternativa/);
  },60000);
  it('FOOD05 PostgreSQL: cópia de versão publicada revalida escopo, remapeia chaves e persiste nova identidade',async()=>{
    const c=await prepararCenarioFood05('food05-copy-published');const inicial:any=await c.salvar();
    inicial.documentoEdicao.refeicoes[0].itens[0].substituicoes[0].liberadaParaPaciente=true;
    inicial.documentoEdicao.refeicoes[0].itens[0].substituicoes[0].preferida=true;
    await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:1,documento:inicial.documentoEdicao});
    await c.servico.revisar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:2});
    await c.servico.publicar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:3});
    const nova:any=await c.servico.criarNovaVersao(tenantA,c.pacienteId,c.planoId,c.usuario);
    const documento=JSON.parse(JSON.stringify(nova.documentoEdicao));
    const origem=documento.refeicoes[0].itens[0],alternativaOrigem=origem.substituicoes[0];
    const destino=JSON.parse(JSON.stringify(origem)),alternativaDestino=destino.substituicoes[0];
    destino.chaveCliente='item-copiado-pg';alternativaDestino.chaveCliente='alternativa-copiada-pg';delete alternativaDestino.equivalencia;
    alternativaDestino.liberadaParaPaciente=false;alternativaDestino.preferida=false;
    documento.refeicoes[0].itens.push(destino);
    const salva:any=await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{
      rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:0,documento,
      copiasEquivalencia:[{pacienteOrigemId:c.pacienteId,planoOrigemId:c.planoId,versaoIdOrigem:c.versaoId,numeroVersaoOrigem:1,itemChaveOrigem:origem.chaveCliente,alternativaChaveOrigem:alternativaOrigem.chaveCliente,itemChaveDestino:destino.chaveCliente,alternativaChaveDestino:alternativaDestino.chaveCliente}]
    } as any);
    expect(salva.equivalenciasAplicadas['alternativa-copiada-pg']).toMatchObject({estado:'revisao_pendente'});
    expect(salva.documentoEdicao.refeicoes[0].itens[1].substituicoes[0]).toMatchObject({liberadaParaPaciente:false,preferida:false});
    const linhasCopiadas=await executorTenant!.executar(tenantA,g=>g.query(
      `select s.id,s.liberada_para_paciente,s.preferida,s.composicao_snapshot_criptografada
       from plano_alimentar_substituicoes s join plano_alimentar_itens i on i.id=s.item_id and i.tenant_id=s.tenant_id
       join plano_alimentar_refeicoes r on r.id=i.refeicao_id and r.tenant_id=i.tenant_id
       where r.versao_id=$1 order by s.id`,[nova.id]));
    const linhaCopia=linhasCopiadas.find((linha:any)=>JSON.parse(c.cripto.descriptografar(linha.composicao_snapshot_criptografada)).equivalencia?.alternativaChave==='alternativa-copiada-pg');
    expect(linhaCopia).toMatchObject({liberada_para_paciente:false,preferida:false});
    const armazenado=await executorTenant!.executar(tenantA,g=>g.query('select edicao_snapshot_criptografado from plano_alimentar_versoes where id=$1',[nova.id]));
    const contextos=JSON.parse(c.cripto.descriptografar(armazenado[0].edicao_snapshot_criptografado)).equivalencias;
    expect(contextos['alternativa-copiada-pg']).toMatchObject({itemChave:'item-copiado-pg',alternativaChave:'alternativa-copiada-pg',estado:'revisao_pendente',copiaOrigem:{pacienteId:c.pacienteId,planoId:c.planoId,versaoId:c.versaoId,aplicacaoId:contextos['a-food05'].aplicacaoId}});
    const revisaoAntesFlags=await executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao from plano_alimentar_versoes where id=$1',[nova.id]));
    const snapshotAntesFlags=armazenado[0].edicao_snapshot_criptografado;
    const linhasAntesFlags=linhasCopiadas.map((linha:any)=>({id:linha.id,liberada_para_paciente:linha.liberada_para_paciente,preferida:linha.preferida}));
    const documentoFlags=JSON.parse(JSON.stringify(salva.documentoEdicao));
    const itemFlags=JSON.parse(JSON.stringify(origem)),alternativaFlags=itemFlags.substituicoes[0];
    itemFlags.chaveCliente='item-copiado-flags-forjadas';alternativaFlags.chaveCliente='alternativa-copiada-flags-forjadas';delete alternativaFlags.equivalencia;
    alternativaFlags.liberadaParaPaciente=true;alternativaFlags.preferida=true;documentoFlags.refeicoes[0].itens.push(itemFlags);
    await expect(c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{
      rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:1,documento:documentoFlags,
      copiasEquivalencia:[{pacienteOrigemId:c.pacienteId,planoOrigemId:c.planoId,versaoIdOrigem:c.versaoId,numeroVersaoOrigem:1,itemChaveOrigem:origem.chaveCliente,alternativaChaveOrigem:alternativaOrigem.chaveCliente,itemChaveDestino:itemFlags.chaveCliente,alternativaChaveDestino:alternativaFlags.chaveCliente}]
    } as any)).rejects.toMatchObject({status:400});
    expect(await executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao from plano_alimentar_versoes where id=$1',[nova.id]))).toEqual(revisaoAntesFlags);
    const snapshotDepoisFlags=await executorTenant!.executar(tenantA,g=>g.query('select edicao_snapshot_criptografado from plano_alimentar_versoes where id=$1',[nova.id]));
    expect(snapshotDepoisFlags[0].edicao_snapshot_criptografado).toEqual(snapshotAntesFlags);
    const linhasDepoisFlags=await executorTenant!.executar(tenantA,g=>g.query(
      `select s.id,s.liberada_para_paciente,s.preferida from plano_alimentar_substituicoes s
       join plano_alimentar_itens i on i.id=s.item_id and i.tenant_id=s.tenant_id
       join plano_alimentar_refeicoes r on r.id=i.refeicao_id and r.tenant_id=i.tenant_id
       where r.versao_id=$1 order by s.id`,[nova.id]));
    expect(linhasDepoisFlags).toEqual(linhasAntesFlags);
    const atual=await prepararDadosRepresentativos(tenantA,'food05-copy-published-access-revoked');
    await cliente!.query('update pacientes set profissional_responsavel_id=$1 where tenant_id=$2 and id=$3',[atual.profissionalId,tenantA,c.pacienteId]);
    try {
      const revisaoAntes=await executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao from plano_alimentar_versoes where id=$1',[nova.id]));
      const documentoReplay=JSON.parse(JSON.stringify(salva.documentoEdicao));
      const itemReplay=JSON.parse(JSON.stringify(origem)),alternativaReplay=itemReplay.substituicoes[0];
      itemReplay.chaveCliente='item-copiado-revogado';alternativaReplay.chaveCliente='alternativa-copiada-revogada';delete alternativaReplay.equivalencia;
      documentoReplay.refeicoes[0].itens.push(itemReplay);
      await expect(c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{
        rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:1,documento:documentoReplay,
        copiasEquivalencia:[{pacienteOrigemId:c.pacienteId,planoOrigemId:c.planoId,versaoIdOrigem:c.versaoId,numeroVersaoOrigem:1,itemChaveOrigem:origem.chaveCliente,alternativaChaveOrigem:alternativaOrigem.chaveCliente,itemChaveDestino:itemReplay.chaveCliente,alternativaChaveDestino:alternativaReplay.chaveCliente}]
      } as any)).rejects.toMatchObject({status:404});
      expect(await executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao from plano_alimentar_versoes where id=$1',[nova.id]))).toEqual(revisaoAntes);
    } finally {
      await cliente!.query('update pacientes set profissional_responsavel_id=$1 where tenant_id=$2 and id=$3',[c.profissionalId,tenantA,c.pacienteId]);
    }
  },60000);
  it('FOOD05 PostgreSQL: cópias recíprocas entre rascunhos usam ordem global de locks e rejeitam revisão obsoleta',async()=>{
    const a=await prepararCenarioFood05('food05-copy-lock-a');
    const salvoA:any=await a.salvar();
    const b=await prepararCenarioFood05('food05-copy-lock-b');
    const salvoB:any=await b.salvar();
    const bPlano={id:b.planoId},bVersao=b.versaoId;
    // Dois pacientes diferentes acessíveis pelo mesmo profissional. Assim a prova
    // detecta também promoção cruzada de locks nos pacientes, não só nos planos.
    await cliente!.query('update pacientes set profissional_responsavel_id=$1 where tenant_id=$2 and id=$3',[a.profissionalId,tenantA,b.pacienteId]);

    const prepararCopia=(origem:any,destino:any,alvo:string,revisaoDestino=1)=>{
      const documento=JSON.parse(JSON.stringify(destino.documento));
      const documentoOrigem=JSON.parse(JSON.stringify(origem.documento));
      const itemOrigem=documentoOrigem.refeicoes[0].itens[0],alternativaOrigem=itemOrigem.substituicoes[0];
      const itemDestino=JSON.parse(JSON.stringify(itemOrigem)),alternativaDestino=itemDestino.substituicoes[0];
      itemDestino.chaveCliente=`${alvo}-item`;alternativaDestino.chaveCliente=`${alvo}-alternativa`;delete alternativaDestino.equivalencia;
      documento.refeicoes[0].itens.push(itemDestino);
      return {documento,request:{rascunhoIdEsperado:destino.versaoId,rascunhoRevisaoEsperada:revisaoDestino,documento,
        copiasEquivalencia:[{pacienteOrigemId:origem.pacienteId,planoOrigemId:origem.planoId,versaoIdOrigem:origem.versaoId,numeroVersaoOrigem:1,rascunhoRevisaoOrigemEsperada:1,itemChaveOrigem:itemOrigem.chaveCliente,alternativaChaveOrigem:alternativaOrigem.chaveCliente,itemChaveDestino:itemDestino.chaveCliente,alternativaChaveDestino:alternativaDestino.chaveCliente}]}};
    };
    const origemA={...a,documento:salvoA.documentoEdicao};
    const origemB={pacienteId:b.pacienteId,planoId:bPlano.id,versaoId:bVersao,documento:salvoB.documentoEdicao};
    const destinoA={pacienteId:a.pacienteId,planoId:a.planoId,versaoId:a.versaoId,documento:salvoA.documentoEdicao};
    const destinoB={pacienteId:b.pacienteId,planoId:bPlano.id,versaoId:bVersao,documento:salvoB.documentoEdicao};
    const ab=prepararCopia(origemA,destinoB,'ab'),ba=prepararCopia(origemB,destinoA,'ba');
    const resultados=await disputarPa06(
      executor=>new ServicoPlanosAlimentares(executor,a.cripto).salvarEdicaoRascunho(tenantA,b.pacienteId,bPlano.id,a.usuario,ab.request as any),
      ()=>new ServicoPlanosAlimentares(executorTenant!,a.cripto).salvarEdicaoRascunho(tenantA,a.pacienteId,a.planoId,a.usuario,ba.request as any),
      PacienteOrm,
      'pessimistic_write'
    );
    const resultadosDescritos=resultados.map(r=>r.status==='fulfilled'?'fulfilled':`rejected:${String(r.reason?.cause?.stack??r.reason?.stack??r.reason).split('\n').slice(0,5).join(' | ')}`);
    expect(resultadosDescritos).toEqual(['fulfilled',expect.stringMatching(/^rejected:/)]);
    const rejeitada=resultados.find(r=>r.status==='rejected') as PromiseRejectedResult;
    expect(rejeitada.reason).toMatchObject({status:409});
    const estado=await executorTenant!.executar(tenantA,g=>g.query('select id,rascunho_revisao from plano_alimentar_versoes where id = any($1::uuid[]) order by id',[ [a.versaoId,bVersao] ]));
    expect(estado).toHaveLength(2);expect(estado.reduce((total:number,r:any)=>total+r.rascunho_revisao,0)).toBe(3);

    const salvouAB=resultados[0].status==='fulfilled';
    const origemAlterada=salvouAB?origemB:origemA;
    const destinoTerceiro=await a.servico.criar(tenantA,origemAlterada.pacienteId,a.usuario,{titulo:'Plano sintético C'});
    const terceiroVersao=destinoTerceiro.draft!.id;
    // Um plano recém-criado ainda não tem snapshot editorial. Inicialize seu
    // rascunho sem equivalências para que o caso stale copie para um destino real.
    const documentoBaseTerceiro=JSON.parse(JSON.stringify(origemAlterada.documento));
    for(const refeicao of documentoBaseTerceiro.refeicoes)for(const item of refeicao.itens)item.substituicoes=[];
    await a.servico.salvarEdicaoRascunho(tenantA,origemAlterada.pacienteId,destinoTerceiro.id,a.usuario,{
      rascunhoIdEsperado:terceiroVersao,rascunhoRevisaoEsperada:0,documento:documentoBaseTerceiro
    } as any);
    const documentoTerceiro=await a.servico.obterRascunho(tenantA,origemAlterada.pacienteId,destinoTerceiro.id,a.usuario);
    const stale=prepararCopia(origemAlterada,{pacienteId:origemAlterada.pacienteId,planoId:destinoTerceiro.id,versaoId:terceiroVersao,documento:documentoTerceiro.documentoEdicao},'stale',1);
    await expect(new ServicoPlanosAlimentares(executorTenant!,a.cripto).salvarEdicaoRascunho(tenantA,origemAlterada.pacienteId,destinoTerceiro.id,a.usuario,stale.request as any)).rejects.toMatchObject({status:409});
    const depois=await executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao from plano_alimentar_versoes where id=$1',[terceiroVersao]));
    expect(depois).toEqual([{rascunho_revisao:1}]);
  },60000);
  it('FOOD05 PostgreSQL: falha após gravar o rascunho reverte integralmente a cópia',async()=>{
    const c=await prepararCenarioFood05('food05-copy-rollback'),salvo:any=await c.salvar();
    const documento=JSON.parse(JSON.stringify(salvo.documentoEdicao));
    const original=documento.refeicoes[0].itens[0],alternativaOriginal=original.substituicoes[0];
    const copiado=JSON.parse(JSON.stringify(original)),alternativaCopiada=copiado.substituicoes[0];
    copiado.chaveCliente='rollback-copia-item';alternativaCopiada.chaveCliente='rollback-copia-alt';delete alternativaCopiada.equivalencia;
    documento.refeicoes[0].itens.push(copiado);
    const executorComFalha={executar:(tenantId:string,operacao:(gerenciador:EntityManager)=>Promise<unknown>)=>executorTenant!.executar(tenantId,async gerenciador=>{
      const proxy=new Proxy(gerenciador,{get(alvo,chave){
        if(chave==='getRepository')return (entidade:Function)=>{
          const repositorio=alvo.getRepository(entidade as never);
          if(entidade!==PlanoAlimentarVersaoOrm)return repositorio;
          return new Proxy(repositorio,{get(r,metodo){
            if(metodo==='save')return async(...argumentos:unknown[])=>{await (r.save as (...args:unknown[])=>Promise<unknown>)(...argumentos);throw new Error('falha sintética após gravação do rascunho');};
            const valor=Reflect.get(r,metodo,r);return typeof valor==='function'?valor.bind(r):valor;
          }});
        };
        const valor=Reflect.get(alvo,chave,alvo);return typeof valor==='function'?valor.bind(alvo):valor;
      }}) as EntityManager;
      return operacao(proxy);
    })} as ExecutorTenant;
    const servicoComFalha=new ServicoPlanosAlimentares(executorComFalha,c.cripto);
    await expect(servicoComFalha.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{
      rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:1,documento,
      copiasEquivalencia:[{pacienteOrigemId:c.pacienteId,planoOrigemId:c.planoId,versaoIdOrigem:c.versaoId,numeroVersaoOrigem:1,rascunhoRevisaoOrigemEsperada:1,itemChaveOrigem:original.chaveCliente,alternativaChaveOrigem:alternativaOriginal.chaveCliente,itemChaveDestino:copiado.chaveCliente,alternativaChaveDestino:alternativaCopiada.chaveCliente}]
    } as any)).rejects.toThrow('falha sintética após gravação do rascunho');
    expect(await executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao from plano_alimentar_versoes where id=$1',[c.versaoId]))).toEqual([{rascunho_revisao:1}]);
    expect(await executorTenant!.executar(tenantA,g=>g.query(`select count(*)::int as total from plano_alimentar_substituicoes s
      join plano_alimentar_itens i on i.id=s.item_id and i.tenant_id=s.tenant_id
      join plano_alimentar_refeicoes r on r.id=i.refeicao_id and r.tenant_id=i.tenant_id where r.versao_id=$1`,[c.versaoId]))).toEqual([{total:1}]);
  },60000);
  it('FOOD05 PostgreSQL: cópia serializa antes da edição concorrente da origem',async()=>{
    const origem=await prepararCenarioFood05('food05-copy-origin-race'),salvaOrigem:any=await origem.salvar();
    const destino=await prepararCenarioFood05('food05-copy-destination-race');
    const salvoDestino:any=await destino.salvar();
    await cliente!.query('update pacientes set profissional_responsavel_id=$1 where tenant_id=$2 and id=$3',[origem.profissionalId,tenantA,destino.pacienteId]);
    const preparada=(()=>{
      const documento=JSON.parse(JSON.stringify(salvoDestino.documentoEdicao));
      const documentoOrigem=JSON.parse(JSON.stringify(salvaOrigem.documentoEdicao));
      const item=documentoOrigem.refeicoes[0].itens[0],alternativa=item.substituicoes[0];
      const copiado=JSON.parse(JSON.stringify(item)),alternativaCopiada=copiado.substituicoes[0];
      copiado.chaveCliente='origem-race-copia-item';alternativaCopiada.chaveCliente='origem-race-copia-alt';delete alternativaCopiada.equivalencia;
      documento.refeicoes[0].itens.push(copiado);
      return {documento,request:{rascunhoIdEsperado:destino.versaoId,rascunhoRevisaoEsperada:1,documento,
        copiasEquivalencia:[{pacienteOrigemId:origem.pacienteId,planoOrigemId:origem.planoId,versaoIdOrigem:origem.versaoId,numeroVersaoOrigem:1,rascunhoRevisaoOrigemEsperada:1,itemChaveOrigem:item.chaveCliente,alternativaChaveOrigem:alternativa.chaveCliente,itemChaveDestino:copiado.chaveCliente,alternativaChaveDestino:alternativaCopiada.chaveCliente}]}};
    })();
    const resultados=await disputarPa06(
      executor=>new ServicoPlanosAlimentares(executor,origem.cripto).salvarEdicaoRascunho(tenantA,destino.pacienteId,destino.planoId,origem.usuario,preparada.request as any),
      ()=>origem.servico.salvarEdicaoRascunho(tenantA,origem.pacienteId,origem.planoId,origem.usuario,{rascunhoIdEsperado:origem.versaoId,rascunhoRevisaoEsperada:1,documento:salvaOrigem.documentoEdicao!}),
      PlanoAlimentarVersaoOrm,
      'pessimistic_read'
    );
    expect(resultados.map(r=>r.status==='fulfilled'?'fulfilled':`rejected:${String(r.reason?.cause?.stack??r.reason?.stack??r.reason).split('\n').slice(0,5).join(' | ')}`)).toEqual(['fulfilled','fulfilled']);
    const copia:any=(resultados[0] as PromiseFulfilledResult<any>).value;
    expect(copia.equivalenciasAplicadas['origem-race-copia-alt']).toMatchObject({estado:'revisao_pendente'});
    expect(await executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao from plano_alimentar_versoes where id=$1',[origem.versaoId]))).toEqual([{rascunho_revisao:2}]);
  },90000);
  it('FOOD05 PostgreSQL: edição da origem vence e cópia stale não grava',async()=>{
    const origem=await prepararCenarioFood05('food05-copy-edit-first-origin'),salvaOrigem:any=await origem.salvar();
    // Use a segunda versão/plano do mesmo paciente para reduzir o custo do
    // fixture sem enfraquecer o cenário: a edição primeiro retém o lock do
    // paciente de origem, e a cópia precisa revalidar a revisão ao prosseguir.
    const destinoNovo=await origem.servico.criar(tenantA,origem.pacienteId,origem.usuario,{titulo:'Destino sintético FOOD05'});
    const documentoDestino=JSON.parse(JSON.stringify(salvaOrigem.documentoEdicao));
    for(const refeicao of documentoDestino.refeicoes)for(const item of refeicao.itens)item.substituicoes=[];
    const salvoDestinoNovo:any=await origem.servico.salvarEdicaoRascunho(tenantA,origem.pacienteId,destinoNovo.id,origem.usuario,{
      rascunhoIdEsperado:destinoNovo.draft!.id,rascunhoRevisaoEsperada:0,documento:documentoDestino
    });
    const documentoNovo=JSON.parse(JSON.stringify(salvoDestinoNovo.documentoEdicao));
    const documentoOrigemNovo=JSON.parse(JSON.stringify(salvaOrigem.documentoEdicao));
    const itemNovo=documentoOrigemNovo.refeicoes[0].itens[0],alternativaNova=itemNovo.substituicoes[0];
    const itemCopia=JSON.parse(JSON.stringify(itemNovo)),alternativaCopia=itemCopia.substituicoes[0];
    itemCopia.chaveCliente='origem-editada-primeiro-item';alternativaCopia.chaveCliente='origem-editada-primeiro-alt';delete alternativaCopia.equivalencia;
    documentoNovo.refeicoes[0].itens.push(itemCopia);
    const pedidoDepoisEdicao={rascunhoIdEsperado:destinoNovo.draft!.id,rascunhoRevisaoEsperada:1,documento:documentoNovo,
      copiasEquivalencia:[{pacienteOrigemId:origem.pacienteId,planoOrigemId:origem.planoId,versaoIdOrigem:origem.versaoId,numeroVersaoOrigem:1,rascunhoRevisaoOrigemEsperada:1,itemChaveOrigem:itemNovo.chaveCliente,alternativaChaveOrigem:alternativaNova.chaveCliente,itemChaveDestino:itemCopia.chaveCliente,alternativaChaveDestino:alternativaCopia.chaveCliente}]};
    const edicaoDaOrigem={...salvaOrigem.documentoEdicao,refeicoes:salvaOrigem.documentoEdicao!.refeicoes.map((r:any)=>({...r,nome:`${r.nome} revisado`}))};
    const editouPrimeiro=await disputarPa06(
      executor=>new ServicoPlanosAlimentares(executor,origem.cripto).salvarEdicaoRascunho(tenantA,origem.pacienteId,origem.planoId,origem.usuario,{rascunhoIdEsperado:origem.versaoId,rascunhoRevisaoEsperada:1,documento:edicaoDaOrigem}),
      ()=>new ServicoPlanosAlimentares(executorTenant!,origem.cripto).salvarEdicaoRascunho(tenantA,origem.pacienteId,destinoNovo.id,origem.usuario,pedidoDepoisEdicao as any),
      PlanoAlimentarVersaoOrm,
      'pessimistic_write'
    );
    expect(editouPrimeiro.map(r=>r.status)).toEqual(['fulfilled','rejected']);
    expect((editouPrimeiro[1] as PromiseRejectedResult).reason).toMatchObject({status:409});
    expect(await executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao from plano_alimentar_versoes where id=$1',[origem.versaoId]))).toEqual([{rascunho_revisao:2}]);
    expect(await executorTenant!.executar(tenantA,g=>g.query('select rascunho_revisao from plano_alimentar_versoes where id=$1',[destinoNovo.draft!.id]))).toEqual([{rascunho_revisao:1}]);
  },90000);
  it('FOOD05 PostgreSQL: prévia serializa com transferência e acesso anterior é revogado',async()=>{
    const c=await prepararCenarioFood05('food05-transferencia'),novo=await prepararDadosRepresentativos(tenantA,'food05-novo-responsavel');
    const resultados=await disputarPa06(e=>{const f=new FontesGruposSubstituicoes(c.cripto);return new ServicoEquivalenciasPlano(e,c.cripto,f,new ServicoGruposSubstituicoes(e,c.cripto,f)).prever(tenantA,c.pacienteId,c.planoId,c.usuario,c.pedido);},()=>executorTenant!.executar(tenantA,g=>g.query('update pacientes set profissional_responsavel_id=$1 where tenant_id=$2 and id=$3',[novo.profissionalId,tenantA,c.pacienteId])),PacienteOrm,'pessimistic_read');
    expect(resultados.map(r=>r.status)).toEqual(['fulfilled','fulfilled']);
    await expect(c.previa.prever(tenantA,c.pacienteId,c.planoId,c.usuario,c.pedido)).rejects.toMatchObject({status:404});await expect(c.salvar()).rejects.toMatchObject({status:404});
  },60000);
  it('FOOD05 PostgreSQL: resolução manual auditável não ressuscita pelo replay da referência antiga',async()=>{
    const c=await prepararCenarioFood05('food05-desvincular');const salva:any=await c.salvar();const a=salva.documentoEdicao.refeicoes[0].itens[0].substituicoes[0],antiga=a.equivalencia.aplicacaoId;
    a.equivalencia={acao:'desvincular',aplicacaoId:randomUUID(),anteriorAplicacaoId:antiga,fingerprintEsperado:salva.equivalenciasAplicadas['a-food05'].fingerprintResolucao};
    const resolvida:any=await c.salvar(salva.documentoEdicao,1);expect(resolvida.equivalenciasAplicadas['a-food05'].estado).toBe('desvinculada_manualmente');
    const projecao:any=await c.servico.obterRascunho(tenantA,c.pacienteId,c.planoId,c.usuario);expect(projecao.refeicoes[0].itens[0].substituicoes[0].equivalenciaAplicada).toBeUndefined();
    const linhas=await executorTenant!.executar(tenantA,g=>g.query('select s.composicao_snapshot_criptografada from plano_alimentar_substituicoes s join plano_alimentar_itens i on i.id=s.item_id and i.tenant_id=s.tenant_id join plano_alimentar_refeicoes r on r.id=i.refeicao_id and r.tenant_id=i.tenant_id where r.versao_id=$1',[c.versaoId]));
    expect(JSON.parse(c.cripto.descriptografar(linhas[0].composicao_snapshot_criptografada)).equivalencia.resolucao.ator).toEqual({usuarioId:c.usuario.usuarioId,profissionalId:c.profissionalId});
    resolvida.documentoEdicao.refeicoes[0].itens[0].substituicoes[0].equivalencia={aplicacaoId:antiga};await expect(c.salvar(resolvida.documentoEdicao,2)).rejects.toMatchObject({status:409});
  },60000);
  it('FOOD05 PostgreSQL: preferências CAS próprio, JSON fechado, FORCE RLS e role sem DDL',async()=>{
    const c=await prepararCenarioFood05('food05-preferencias'),s=new ServicoPreferenciasEquivalencia(executorTenant!);
    const d={revisaoEsperada:0,preferencias:PREFERENCIAS_EQUIVALENCIA_PADRAO};const r=await Promise.allSettled([s.salvar(c.usuario,d),s.salvar(c.usuario,d)]);expect(r.filter(x=>x.status==='fulfilled')).toHaveLength(1);expect((r.find(x=>x.status==='rejected') as PromiseRejectedResult).reason).toMatchObject({status:409});
    const role=(await fonteDadosRuntime!.query('select rolsuper,rolbypassrls,rolcreatedb,rolcreaterole from pg_roles where rolname=current_user'))[0];expect(role).toEqual({rolsuper:false,rolbypassrls:false,rolcreatedb:false,rolcreaterole:false});
    const force=(await fonteDadosRuntime!.query("select relrowsecurity,relforcerowsecurity from pg_class where relname='profissionais'"))[0];expect(force).toEqual({relrowsecurity:true,relforcerowsecurity:true});
    expect(await fonteDadosRuntime!.query('select id from profissionais where id=$1',[c.profissionalId])).toHaveLength(0);
    await expect(executorTenant!.executar(tenantA,g=>g.query("update profissionais set preferencias_equivalencia=preferencias_equivalencia || '{\"paciente\":\"nao-permitido\"}'::jsonb where id=$1",[c.profissionalId]))).rejects.toMatchObject({code:'23514'});
    await expect(fonteDadosRuntime!.query('create table food05_ddl_indevido(id integer)')).rejects.toMatchObject({code:'42501'});
  },60000);

  async function publicarCenarioPa06(c: Awaited<ReturnType<typeof prepararCenarioPa06>>) {
    const identidade = {rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:0};
    await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{...identidade,documento:c.documento});
    await c.servico.revisar(tenantA,c.pacienteId,c.planoId,c.usuario,{...identidade,rascunhoRevisaoEsperada:1});
    await c.servico.publicar(tenantA,c.pacienteId,c.planoId,c.usuario,{...identidade,rascunhoRevisaoEsperada:2});
  }

  async function vincularPortalPa06(c: Awaited<ReturnType<typeof prepararCenarioPa06>>) {
    const usuarioPortal = randomUUID();
    await comoTenant(tenantA);
    await cliente!.query("insert into usuarios(id,tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,$3,$4,'sintetica','Patient')",[usuarioPortal,tenantA,`hash-sintetico-${usuarioPortal}`,c.cripto.criptografar('sintetico@example.test')]);
    await cliente!.query('update pacientes set usuario_id=$1,nome_criptografado=$2 where tenant_id=$3 and id=$4',[usuarioPortal,c.cripto.criptografar('Paciente sintético'),tenantA,c.pacienteId]);
    return {usuarioPortal,portal:new ServicoPortalPaciente(executorTenant!,c.cripto)};
  }

  async function disputarPa06<T>(primeira: (executor: ExecutorTenant) => Promise<T>, segunda: () => Promise<unknown>, alvoLock: Function = PlanoAlimentarVersaoOrm, modoLock: 'pessimistic_read' | 'pessimistic_write' = 'pessimistic_write') {
    let liberar!: () => void, sinalizar!: () => void;
    const liberada = new Promise<void>(r => { liberar = r; });
    const travada = new Promise<void>(r => { sinalizar = r; });
    let interceptada = false, pidPrimeira: number | undefined;
    const executor = { executar: <R>(tenantId: string, operacao: (m: EntityManager) => Promise<R>) => fonteDadosRuntime!.transaction(async m => {
      await m.query("select set_config('app.tenant_id',$1,true)", [tenantId]);
      const [{pid}] = await m.query('select pg_backend_pid() as pid');
      pidPrimeira = Number(pid);
      const proxy = new Proxy(m, { get(alvo, chave) {
        if (chave === 'getRepository') return (classe: Function) => {
          const repo = alvo.getRepository(classe as never);
          if (classe !== alvoLock) return repo;
          return new Proxy(repo, { get(r, k) {
            if (k === 'findOne') return async (opcoes: Parameters<typeof repo.findOne>[0]) => {
              const resultado = await repo.findOne(opcoes);
              if (!interceptada && opcoes.lock?.mode === modoLock) { interceptada = true; sinalizar(); await liberada; }
              return resultado;
            };
            const valor = Reflect.get(r, k, r); return typeof valor === 'function' ? valor.bind(r) : valor;
          } });
        };
        const valor = Reflect.get(alvo, chave, alvo); return typeof valor === 'function' ? valor.bind(alvo) : valor;
      } });
      return operacao(proxy);
    }) } as ExecutorTenant;
    const a = primeira(executor);
    await travada;
    const b = segunda();
    let esperou = false;
    try {
      const fim = Date.now() + 5000;
      while (Date.now() < fim) {
        const q = await cliente!.query("select a.pid from pg_stat_activity a where a.datname=current_database() and a.wait_event_type='Lock' and $1 = any(pg_blocking_pids(a.pid))",[pidPrimeira]);
        if (q.rowCount) { esperou = true; break; }
        await new Promise(r => setTimeout(r, 10));
      }
    } finally { liberar(); }
    const resultados = await Promise.allSettled([a, b]);
    expect(esperou).toBe(true);
    return resultados;
  }

  async function prepararFood04() {
    const c=await prepararCenarioPa06(`food04-${randomUUID()}`);
    const usuario={...c.usuario,permissoes:[...c.usuario.permissoes,'grupos_substituicoes.compartilhar']} as UsuarioAutenticado;
    const alimentos=new ServicoAlimentosPersonalizados(executorTenant!,c.cripto);
    const alimento=await alimentos.criar(tenantA,usuario,entradaCustom());
    const grupos=new ServicoGruposSubstituicoes(executorTenant!,c.cripto,new FontesGruposSubstituicoes(c.cripto));
    const entradaId=randomUUID();
    const criar={chaveIdempotencia:randomUUID(),conteudo:{nome:'Grupo sintético FOOD04',entradas:[{id:entradaId,origem:'custom' as const,alimentoId:alimento.id,revisao:1,quantidade:1,unidade:'porção',porcaoGramas:30}]}};
    const grupo=await grupos.criar(tenantA,usuario,criar);
    (c.documento.refeicoes[0].itens[0] as any).substituicoes=[{chaveCliente:randomUUID(),origemGrupo:{grupoId:grupo.id,revisao:1,entradaId,aplicacaoId:randomUUID()},porcaoGramas:45,quantidade:1,unidade:'porção',preferida:true,liberadaParaPaciente:true}];
    const salvar=(executor=executorTenant!)=>new ServicoPlanosAlimentares(executor,c.cripto).salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:0,documento:c.documento});
    return {...c,usuario,alimentos,alimento,grupos,grupo,criar,salvar};
  }
  it('FOOD04 save real revalida fonte, captura composição/proveniência e preserva após arquivo',async()=>{
    const c=await prepararFood04(),r=await c.salvar();
    expect(r.edicaoEstado).toBe('materializada');
    expect(r.refeicoes[0].itens[0].substituicoes[0]).toMatchObject({preferida:false,liberadaParaPaciente:false,porcaoGramas:45});
    expect(r.refeicoes[0].itens[0].substituicoes[0].composicaoSnapshot).not.toHaveProperty('origemGrupo');
    await c.grupos.atualizar(tenantA,c.usuario,c.grupo.id,{revisaoEsperada:1,estado:'arquivado'});
    await c.alimentos.atualizar(tenantA,c.usuario,c.alimento.id,{revisaoEsperada:1,ativo:false} as any);
    const salvo=await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:1,documento:r.documentoEdicao!});
    expect(salvo.edicaoEstado).toBe('materializada');
    expect(salvo.refeicoes[0].itens[0].substituicoes[0].composicaoSnapshot.nutrientesPorcao.energiaKcal).toBe(135);
    const rows=await executorTenant!.executar(tenantA,g=>g.query('select s.composicao_snapshot_criptografada from plano_alimentar_substituicoes s join plano_alimentar_itens i on i.id=s.item_id and i.tenant_id=s.tenant_id join plano_alimentar_refeicoes r on r.id=i.refeicao_id and r.tenant_id=i.tenant_id where r.versao_id=$1',[c.versaoId]));
    expect(JSON.parse(c.cripto.descriptografar(rows[0].composicao_snapshot_criptografada)).origemGrupo).toMatchObject({grupoId:c.grupo.id,revisao:1});
    const outro=await prepararDadosRepresentativos(tenantA,`food04-transfer-${randomUUID()}`);
    await comoTenant(tenantA);await cliente!.query('update pacientes set profissional_responsavel_id=$1 where tenant_id=$2 and id=$3',[outro.profissionalId,tenantA,c.pacienteId]);
    const atual={...c.usuario,usuarioId:outro.usuarioId};
    await expect(c.servico.obterRascunho(tenantA,c.pacienteId,c.planoId,c.usuario)).rejects.toThrow('Paciente nao encontrado');
    const transferido=await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,atual,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:2,documento:salvo.documentoEdicao!});
    expect(transferido.edicaoEstado).toBe('materializada');
    const replay=JSON.parse(JSON.stringify(transferido.documentoEdicao));
    replay.refeicoes[0].itens[0].substituicoes[0].origemGrupo.aplicacaoId=randomUUID();
    await expect(c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,atual,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:3,documento:replay})).rejects.toThrow('Grupo não encontrado');

  });
  it('FOOD04 grupo privado não vira compartilhado e arquivamento anterior não grava plano',async()=>{
    const c=await prepararFood04();
    await expect(c.grupos.criar(tenantA,c.usuario,{...c.criar,chaveIdempotencia:randomUUID(),escopo:'clinica'})).rejects.toThrow('indisponível');
    const gestor={...c.usuario,papel:'Client',permissoes:['grupos_substituicoes.administrar']} as UsuarioAutenticado;
    expect((await (c.grupos as any).consultarFontesAdministracao(tenantA,gestor,{origem:'custom',busca:'produto'})).itens).toEqual([]);
    const compartilhado=await c.alimentos.criar(tenantA,c.usuario,{...entradaCustom(),escopo:'clinica'});
    const fontes=await (c.grupos as any).consultarFontesAdministracao(tenantA,gestor,{origem:'custom',busca:'produto'});
    expect(fontes.itens.map((f:any)=>f.alimentoId)).toEqual([compartilhado.id]);
    expect(JSON.stringify(fontes)).not.toContain(c.alimento.id);
    for(const f of fontes.itens)expect(f).not.toHaveProperty('profissionalId');
    const catalogo=await prepararFood01();
    const catalogados=await c.grupos.consultarFontesAdministracao(tenantA,gestor,{origem:'catalogo',busca:'FOOD01',limite:100});
    expect(catalogados.itens.some(f=>f.alimentoId===catalogo.alimentoId)).toBe(true);
    expect((await c.grupos.consultarFontesAdministracao(tenantA,gestor,{origem:'catalogo',busca:'%__'})).itens).toEqual([]);


    await c.grupos.atualizar(tenantA,c.usuario,c.grupo.id,{revisaoEsperada:1,estado:'arquivado'});
    await expect(c.salvar()).rejects.toThrow('arquivado');
    expect((await c.servico.obterRascunho(tenantA,c.pacienteId,c.planoId,c.usuario)).rascunhoRevisao).toBe(0);
  });
  it('FOOD04 save anterior serializa com arquivamento sem perder a cópia aplicada',async()=>{
    const c=await prepararFood04();
    const resultados=await disputarPa06(e=>c.salvar(e),()=>c.grupos.atualizar(tenantA,c.usuario,c.grupo.id,{revisaoEsperada:1,estado:'arquivado'}),GrupoSubstituicoesOrm,'pessimistic_read');
    expect(resultados.map(r=>r.status)).toEqual(['fulfilled','fulfilled']);
    const r=await c.servico.obterRascunho(tenantA,c.pacienteId,c.planoId,c.usuario);
    expect(r.rascunhoRevisao).toBe(1);expect(r.refeicoes[0].itens[0].substituicoes).toHaveLength(1);
  },60000);

  async function prepararFood01() {
    const c=await prepararCenarioPa06(`food01-${randomUUID()}`);
    await comoTenant(tenantA);
    const fonteId=randomUUID(),alimentoId=randomUUID(),catalogoId=randomUUID();
    await cliente!.query('insert into catalogos_composicao_alimentos(id,codigo,nome) values($1,$2,$3)',[catalogoId,`fixture-${catalogoId}`,'Catálogo sintético']);
    await cliente!.query(`insert into fontes_composicao_alimentos
      (id,catalogo_id,codigo,nome,versao,base_codigo,licenca,hash_conteudo,url_artefato,checksum_arquivo,capturada_em,esquema_versao,esquema_nutrientes,direito_uso_status,direito_uso_referencia,direito_uso_aprovado_em,responsavel_aprovacao)
      select $1,id,codigo,'Fonte sintética',$2,'fixture','Somente fixture',$3,'https://example.test/sintetico',$3,now(),'fixture','{"fixture":true}'::jsonb,'aprovado','Fixture sintética',now(),'Teste descartável'
      from catalogos_composicao_alimentos where id=$4`,[fonteId,randomUUID(),'a'.repeat(64),catalogoId]);
    await cliente!.query(`insert into alimentos_composicao(id,fonte_id,codigo_origem,nome,energia_kcal,proteinas_g,carboidratos_g,lipidios_g) values($1,$2,'fixture','Alimento sintético FOOD01',100,10,20,2)`,[alimentoId,fonteId]);
    const importacaoId=randomUUID();
    await cliente!.query(`insert into importacoes_catalogo_composicao(id,fonte_versao_id,checksum_arquivo,hash_conteudo,status,total_registros,executor,concluida_em) values($1,$2,$3,$3,'concluida',1,'Fixture sintética',now())`,[importacaoId,fonteId,'a'.repeat(64)]);
    await cliente!.query('update alimentos_composicao set importacao_id=$1,hash_registro=$2 where id=$3',[importacaoId,'b'.repeat(64),alimentoId]);
    await cliente!.query("select set_config('app.catalogo_ator','fixture',false),set_config('app.catalogo_motivo','Fixture sintética descartável',false)");
    await cliente!.query("update fontes_composicao_alimentos set situacao='ativa' where id=$1",[fonteId]);
    const biblioteca=new ServicoMedidasCaseiras(executorTenant!,c.cripto);
    const criar={chaveIdempotencia:randomUUID(),nome:'colher rasa',quantidadeReferencia:1,pesoReferenciaGramas:25};
    const medida=await biblioteca.criar(tenantA,alimentoId,c.usuario,criar);
    Object.defineProperties(c.documento.refeicoes[0].itens[0], {
      alimentoComposicaoId: { value: alimentoId, enumerable: true, configurable: true, writable: true },
      quantidade: { value: 2.5, enumerable: true, configurable: true, writable: true },
      porcaoGramas: { value: 999, enumerable: true, configurable: true, writable: true },
      medidaCaseira: { value: { id: medida.id, revisao: 1, aplicacaoId: randomUUID() }, enumerable: true, configurable: true, writable: true }
    });
    return {...c,biblioteca,criar,medida,alimentoId};
  }

  const entradaCustom = () => ({ chaveIdempotencia: randomUUID(), nome: 'Produto sintético FOOD02', base: { tipo: 'porcao' as const, pesoGramas: 30 }, nutrientes: { energiaKcal: 90, proteinasG: 3, carboidratosG: 12, gordurasG: 3 }, micronutrientes: { ferroMg: 0.6 } });
  async function prepararFood02() {
    const c = await prepararCenarioPa06(`food02-${randomUUID()}`);
    const biblioteca = new ServicoAlimentosPersonalizados(executorTenant!, c.cripto);
    const entrada = entradaCustom(), alimento = await biblioteca.criar(tenantA, c.usuario, entrada);
    Object.defineProperty(c.documento.refeicoes[0].itens[0], 'alimentoPersonalizado', {
      value: { id: alimento.id, revisao: 1, aplicacaoId: randomUUID() }, enumerable: true, configurable: true, writable: true
    });
    return { ...c, biblioteca, entrada, alimento };
  }
  it('FOOD02 RLS, vínculo, pesquisa e projeções isolam tenant e proprietário', async () => {
    const c = await prepararFood02(), outro = await prepararCenarioPa06('food02-outro');
    expect((await c.biblioteca.listar(tenantA, outro.usuario, {})).itens.map(v => v.id)).not.toContain(c.alimento.id);
    await expect(c.biblioteca.obter(tenantA, outro.usuario, c.alimento.id)).rejects.toThrow('não encontrado');
    await expect(c.biblioteca.atualizar(tenantA, outro.usuario, c.alimento.id, { revisaoEsperada: 1, ativo: false } as any)).rejects.toThrow('não encontrado');
    const clinica = await c.biblioteca.criar(tenantA, c.usuario, { ...entradaCustom(), escopo: 'clinica' });
    const busca = await c.biblioteca.buscar(tenantA, outro.usuario, { busca: 'prod sint', limite: 1 });
    expect(busca.total).toBeGreaterThanOrEqual(1);
    expect((await c.biblioteca.obter(tenantA, outro.usuario, clinica.id)).podeEditar).toBe(false);
    expect(JSON.stringify(busca)).not.toMatch(/conteudoCriptografado|buscaHashes|profissionalId|tenantId/);
    for (const tenant of [undefined, tenantB]) {
      await comoTenant(tenant);
      expect((await cliente!.query('select id from alimentos_personalizados where id=$1', [c.alimento.id])).rowCount).toBe(0);
    }
    await comoTenant(tenantA);
    const registro = (await cliente!.query('select conteudo_criptografado,busca_hashes from alimentos_personalizados where id=$1', [c.alimento.id])).rows[0];
    expect(Buffer.isBuffer(registro.conteudo_criptografado)).toBe(true);
    expect(JSON.stringify(registro.busca_hashes)).not.toContain('produto');
    await expect(cliente!.query('update alimentos_personalizados set tenant_id=$1 where id=$2', [tenantB, c.alimento.id])).rejects.toMatchObject({ code: '42501' });
    await cliente!.query('update profissionais set arquivado_em=now() where tenant_id=$1 and id=$2', [tenantA, c.profissionalId]);
    await expect(c.biblioteca.obter(tenantA, c.usuario, c.alimento.id)).rejects.toThrow('Vínculo profissional');
  }, 60000);
  it('FOOD02 criação idempotente e CAS concorrentes reais', async () => {
    const c = await prepararFood02(), e = entradaCustom();
    const [a, b] = await Promise.all([c.biblioteca.criar(tenantA, c.usuario, e), c.biblioteca.criar(tenantA, c.usuario, e)]);
    expect(a.id).toBe(b.id);
    const atualizacao = { ...entradaCustom(), revisaoEsperada: 1 }; delete (atualizacao as any).chaveIdempotencia;
    const corrida = await Promise.allSettled([c.biblioteca.atualizar(tenantA, c.usuario, a.id, atualizacao as any), c.biblioteca.atualizar(tenantA, c.usuario, a.id, { revisaoEsperada: 1, ativo: false } as any)]);
    expect(corrida.filter(v => v.status === 'fulfilled')).toHaveLength(1);
    expect(corrida.filter(v => v.status === 'rejected')).toHaveLength(1);
    const replay = await c.biblioteca.criar(tenantA, c.usuario, e);
    expect(replay.revisao).toBe(2);
    await expect(c.biblioteca.criar(tenantA, c.usuario, { ...e, nome: 'Divergente' })).rejects.toThrow('outros dados');
  }, 60000);
  it('FOOD02 FK composta e XOR de medidas não permitem pai de outro tenant ou pai duplo', async () => {
    const c = await prepararFood02(), publico = await prepararFood01();
    const dadosB = await prepararDadosRepresentativos(tenantB, 'food02-b');
    const uB = { ...c.usuario, tenantId: tenantB, usuarioId: dadosB.usuarioId };
    const b = await c.biblioteca.criar(tenantB, uB, entradaCustom());
    await comoTenant(tenantA);
    const inserir = (customId: string | null, catalogoId: string | null) => cliente!.query(`insert into medidas_caseiras_alimentos
      (tenant_id,profissional_id,alimento_composicao_id,alimento_personalizado_id,chave_idempotencia,escopo,conteudo_criptografado,criacao_snapshot_criptografado)
      values($1,$2,$3,$4,$5,'pessoal',$6,$6)`, [tenantA, c.profissionalId, catalogoId, customId, randomUUID(), c.cripto.criptografar('Fixture sintética')]);
    await expect(inserir(null, null)).rejects.toMatchObject({ code: '23514' });
    await expect(inserir(c.alimento.id, publico.alimentoId)).rejects.toMatchObject({ code: '23514' });
    await expect(inserir(b.id, null)).rejects.toMatchObject({ code: '23503' });
    const medidas = new ServicoMedidasCaseiras(executorTenant!, c.cripto);
    await expect(medidas.criar(tenantA, c.alimento.id, c.usuario, { chaveIdempotencia: randomUUID(), nome: 'colher', quantidadeReferencia: 1, pesoReferenciaGramas: 25, escopo: 'clinica' }, 'custom')).rejects.toThrow('permanecer pessoal');
  }, 60000);
  it('FOOD02 snapshots sobrevivem a edição/desativação/transferência sem conceder nova aplicação', async () => {
    const c = await prepararFood02(), medidas = new ServicoMedidasCaseiras(executorTenant!, c.cripto);
    const medida = await medidas.criar(tenantA, c.alimento.id, c.usuario, { chaveIdempotencia: randomUUID(), nome: 'colher', quantidadeReferencia: 1, pesoReferenciaGramas: 25 }, 'custom');
    Object.defineProperties(c.documento.refeicoes[0].itens[0], {
      quantidade: { value: 2.5, enumerable: true, configurable: true, writable: true },
      medidaCaseira: { value: { id: medida.id, revisao: 1, aplicacaoId: randomUUID() }, enumerable: true, configurable: true, writable: true }
    });
    const salvar = (d: any, revisao: number, u = c.usuario) => c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, u, { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: revisao, documento: d });
    const r = await salvar(c.documento, 0);
    expect(r.edicaoEstado).toBe('materializada');
    expect(r.refeicoes[0].itens[0].composicaoSnapshot.nutrientesPorcao.energiaKcal).toBe(187.5);
    await c.biblioteca.atualizar(tenantA, c.usuario, c.alimento.id, { nome: 'Alterado', base: { tipo: 'por100g' }, nutrientes: { energiaKcal: 10 }, revisaoEsperada: 1 } as any);
    await c.biblioteca.atualizar(tenantA, c.usuario, c.alimento.id, { revisaoEsperada: 2, ativo: false } as any);
    const outro = await prepararCenarioPa06('food02-transferido');
    await comoTenant(tenantA); await cliente!.query('update pacientes set profissional_responsavel_id=$1 where tenant_id=$2 and id=$3', [outro.profissionalId, tenantA, c.pacienteId]);
    await expect(salvar(r.documentoEdicao, 1)).rejects.toThrow('Paciente nao encontrado');
    const preservado = await salvar(r.documentoEdicao, 1, outro.usuario);
    expect(preservado.refeicoes[0].itens[0].composicaoSnapshot.nutrientesPorcao.energiaKcal).toBe(187.5);
    const novaIntencao = JSON.parse(JSON.stringify(preservado.documentoEdicao)); novaIntencao.refeicoes[0].itens[0].alimentoPersonalizado.aplicacaoId = randomUUID();
    await expect(salvar(novaIntencao, 2, outro.usuario)).rejects.toThrow('não encontrado');
    await expect(medidas.listar(tenantA, c.alimento.id, outro.usuario, {}, 'custom')).rejects.toThrow('não encontrado');
    await c.servico.revisar(tenantA, c.pacienteId, c.planoId, outro.usuario, { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 2 });
    await c.servico.publicar(tenantA, c.pacienteId, c.planoId, outro.usuario, { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 3 });
    const p = await c.servico.obterApresentacaoPaciente(tenantA, c.pacienteId, c.planoId, 1, outro.usuario);
    expect(JSON.stringify(p)).not.toMatch(/alimentoPersonalizado|alimentosPersonalizadosAplicados|aplicacaoId|profissionalId|buscaHashes|Criptografado/);
    expect(JSON.stringify(p)).not.toContain(c.alimento.id);
    const n = await c.servico.criarNovaVersao(tenantA, c.pacienteId, c.planoId, outro.usuario);
    expect(n).not.toHaveProperty('alimentosPersonalizadosAplicados');
    expect(n.refeicoes[0].itens[0].composicaoSnapshot.nutrientesPorcao.energiaKcal).toBe(187.5);
  }, 60000);
  it('FOOD02 aplicar antes de desativar serializa e preserva fatos', async () => {
    const c = await prepararFood02();
    const r = await disputarPa06(executor => new ServicoPlanosAlimentares(executor, c.cripto).salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 0, documento: c.documento }), () => c.biblioteca.atualizar(tenantA, c.usuario, c.alimento.id, { revisaoEsperada: 1, ativo: false } as any), AlimentoPersonalizadoOrm, 'pessimistic_read');
    expect(r.every(v => v.status === 'fulfilled')).toBe(true);
    const preservado = await c.servico.obterRascunho(tenantA, c.pacienteId, c.planoId, c.usuario);
    expect(preservado.refeicoes[0].itens[0].composicaoSnapshot.origem).toBe('custom');
  }, 60000);
  it('FOOD02 desativação anterior impede aplicação bloqueada e não avança revisão', async () => {
    const c = await prepararFood02();
    const r = await disputarPa06(executor => new ServicoAlimentosPersonalizados(executor, c.cripto).atualizar(tenantA, c.usuario, c.alimento.id, { revisaoEsperada: 1, ativo: false } as any), () => c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 0, documento: c.documento }), AlimentoPersonalizadoOrm, 'pessimistic_write');
    expect(r.map(v => v.status)).toEqual(['fulfilled', 'rejected']);
    const atual = await c.servico.obterRascunho(tenantA, c.pacienteId, c.planoId, c.usuario);
    expect(atual.rascunhoRevisao).toBe(0);
    expect(atual).not.toHaveProperty('alimentosPersonalizadosAplicados');
  }, 60000);

  it('FOOD01 RLS e serviço isolam tenant, profissional e escopo sem expor cipher',async()=>{
    const c=await prepararFood01();
    const outro=await prepararCenarioPa06('food01-outro');
    expect((await c.biblioteca.listar(tenantA,c.alimentoId,outro.usuario,{})).itens).toHaveLength(0);
    await expect(c.biblioteca.atualizar(tenantA,c.alimentoId,c.medida.id,outro.usuario,{revisaoEsperada:1,ativa:false})).rejects.toThrow('Medida não encontrada');
    const compartilhada=await c.biblioteca.criar(tenantA,c.alimentoId,c.usuario,{...c.criar,chaveIdempotencia:randomUUID(),escopo:'clinica'});
    const lista=await c.biblioteca.listar(tenantA,c.alimentoId,outro.usuario,{});
    expect(lista.itens).toHaveLength(1);expect(lista.itens[0]).toMatchObject({id:compartilhada.id,podeEditar:false});
    expect(JSON.stringify(lista)).not.toMatch(/profissionalId|tenantId|Criptografado|chaveIdempotencia/);
    await comoTenant(tenantB);
    expect((await cliente!.query('select id from medidas_caseiras_alimentos where id=$1',[c.medida.id])).rowCount).toBe(0);
    await comoTenant(undefined);
    expect((await cliente!.query('select id from medidas_caseiras_alimentos')).rowCount).toBe(0);
    await comoTenant(tenantA);
    await expect(cliente!.query('update medidas_caseiras_alimentos set profissional_id=$1 where id=$2',[profissionalIdTenantB,c.medida.id])).rejects.toThrow();
  },60000);

  it('FOOD01 criação idempotente e CAS concorrentes em PostgreSQL real',async()=>{
    const c=await prepararFood01();const entrada={...c.criar,chaveIdempotencia:randomUUID()};
    const [a,b]=await Promise.all([c.biblioteca.criar(tenantA,c.alimentoId,c.usuario,entrada),c.biblioteca.criar(tenantA,c.alimentoId,c.usuario,entrada)]);
    expect(a.id).toBe(b.id);
    await expect(c.biblioteca.criar(tenantA,c.alimentoId,c.usuario,{...entrada,nome:'outra'})).rejects.toThrow('outros dados');
    const corrida=await Promise.allSettled([c.biblioteca.atualizar(tenantA,c.alimentoId,a.id,c.usuario,{revisaoEsperada:1,pesoReferenciaGramas:20}),c.biblioteca.atualizar(tenantA,c.alimentoId,a.id,c.usuario,{revisaoEsperada:1,pesoReferenciaGramas:30})]);
    expect(corrida.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    expect(corrida.filter(r=>r.status==='rejected')).toHaveLength(1);
  },60000);

  it('FOOD01 preserva fatos após desativação/transferência e bloqueia nova aplicação privada',async()=>{
    const c=await prepararFood01();
    const salvar=(doc:any,revisao:number,usuario=c.usuario)=>c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:revisao,documento:doc});
    const salvo=await salvar(c.documento,0);
    expect(salvo.documentoEdicao!.refeicoes[0].itens[0]).toMatchObject({porcaoGramas:62.5,unidade:'colher rasa'});
    await c.biblioteca.atualizar(tenantA,c.alimentoId,c.medida.id,c.usuario,{revisaoEsperada:1,ativa:false});
    const outro=await prepararCenarioPa06('food01-transferencia');
    await comoTenant(tenantA);await cliente!.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[outro.profissionalId,c.pacienteId]);
    await expect(salvar(salvo.documentoEdicao!,1)).rejects.toThrow('Paciente nao encontrado');
    const apos=await salvar({...salvo.documentoEdicao,observacoes:'Mudança sintética'},1,outro.usuario);
    expect(apos.documentoEdicao!.refeicoes[0].itens[0].porcaoGramas).toBe(62.5);
    const nova=JSON.parse(JSON.stringify(apos.documentoEdicao));nova.refeicoes[0].itens[0].medidaCaseira.aplicacaoId=randomUUID();
    await expect(salvar(nova,2,outro.usuario)).rejects.toThrow('Medida não encontrada');
    await c.servico.revisar(tenantA,c.pacienteId,c.planoId,outro.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:2});
    await c.servico.publicar(tenantA,c.pacienteId,c.planoId,outro.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:3});
    const proj=await c.servico.obterApresentacaoPaciente(tenantA,c.pacienteId,c.planoId,1,outro.usuario);
    expect(JSON.stringify(proj)).not.toMatch(/medidaCaseira|aplicacaoId|profissionalId|conteudoCriptografado/);
    expect(JSON.stringify(proj)).toContain('colher rasa');
  },60000);

  it('FOOD01 aplicação e desativação serializam, sem reativação por replay',async()=>{
    const c=await prepararFood01();
    const resultado=await disputarPa06(
      executor=>new ServicoPlanosAlimentares(executor,c.cripto).salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:0,documento:c.documento}),
      ()=>c.biblioteca.atualizar(tenantA,c.alimentoId,c.medida.id,c.usuario,{revisaoEsperada:1,ativa:false}),
      MedidaCaseiraOrm,'pessimistic_read');
    expect(resultado.every(r=>r.status==='fulfilled')).toBe(true);
    await expect(executorTenant!.executar(tenantA,g=>c.biblioteca.resolverAplicacao(g,tenantA,c.usuario,c.alimentoId,{id:c.medida.id,revisao:1},1))).rejects.toThrow('alterada ou desativada');
  },60000);

  async function selecaoFactualFood06(c: Awaited<ReturnType<typeof prepararCenarioPa06>>) {
    const selecao = await c.servico.obterSelecaoCalculo(tenantA,c.pacienteId,c.planoId,c.usuario);
    return {selecoes:[{planoId:c.planoId,versaoIdEsperada:c.versaoId,ativacaoRevisaoEsperada:selecao.ativacaoRevisao,identidadesRefeicoes:selecao.refeicoes.map(r=>r.identidadeId)}]};
  }

  async function prepararPreviaFood06(sufixo:string) {
    const c=await prepararCenarioPa06('food06-previa-'+sufixo);
    Object.assign(c.documento.refeicoes[0].itens[0],{micronutrientesPor100g:{ferroMg:2,calcioMg:0}});
    await publicarCenarioPa06(c);
    const nova=await c.servico.criarNovaVersao(tenantA,c.pacienteId,c.planoId,c.usuario);
    const salva=await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:nova.rascunhoRevisao,documento:c.documento});
    const plano=await c.servico.obterSelecaoCalculo(tenantA,c.pacienteId,c.planoId,c.usuario);
    const comando={rascunhoIdEsperado:salva.id,rascunhoRevisaoEsperada:salva.rascunhoRevisao,ativacaoRevisaoEsperada:plano.ativacaoRevisao,operacao:{tipo:'definir_porcao_manual' as const,refeicaoChave:'r-sintetica',itemChave:'i-sintetico',quantidade:1.5,unidade:'porção',porcaoGramas:150}};
    const previa=await c.servico.preverMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,comando);
    return {...c,comando,previa,confirmacao:{...comando,fingerprintEsperado:previa.fingerprint}};
  }

  async function estadoPreviaFood06(c:Pick<Awaited<ReturnType<typeof prepararPreviaFood06>>,'planoId'>) {
    await comoTenant(tenantA);
    return {
      versoes:(await cliente!.query('select * from plano_alimentar_versoes where tenant_id=$1 and plano_id=$2 order by id',[tenantA,c.planoId])).rows,
      vinculos:(await cliente!.query('select * from plano_alimentar_refeicao_vinculos where tenant_id=$1 and plano_id=$2 order by refeicao_id',[tenantA,c.planoId])).rows,
      estados:(await cliente!.query('select * from plano_alimentar_refeicao_estados where tenant_id=$1 and plano_id=$2 order by id',[tenantA,c.planoId])).rows,
      refeicoes:(await cliente!.query('select r.* from plano_alimentar_refeicoes r join plano_alimentar_versoes v on v.id=r.versao_id where v.tenant_id=$1 and v.plano_id=$2 order by r.id',[tenantA,c.planoId])).rows,
      itens:(await cliente!.query('select i.* from plano_alimentar_itens i join plano_alimentar_refeicoes r on r.id=i.refeicao_id join plano_alimentar_versoes v on v.id=r.versao_id where v.tenant_id=$1 and v.plano_id=$2 order by i.id',[tenantA,c.planoId])).rows
    };
  }

  it('FOOD06 M04 prévia não grava, confirmação materializa sob runtime/RLS e preserva publicação',async()=>{
    const c=await prepararPreviaFood06('persistencia'),antes=await estadoPreviaFood06(c);
    const previa=await c.servico.preverMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.comando);
    expect(previa.comparacao.diferencas.ferroMg.delta).toMatchObject({estado:'calculavel',diferenca:1});
    expect(previa.comparacao.depois.cobertura.nutrientes.calcioMg.total).toBe(0);
    expect(previa.comparacao.depois.cobertura.nutrientes.selenioMcg.estado).toBe('DESCONHECIDO');
    expect(await estadoPreviaFood06(c)).toEqual(antes);
    for(const u of [{...c.usuario,papel:'Client' as const},{...c.usuario,papel:'SuperAdmin' as const},{...c.usuario,permissoes:[]}])await expect(c.servico.confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,u,c.confirmacao)).rejects.toThrow();
    await expect(c.servico.confirmarPreviaMicronutrientes(tenantB,c.pacienteId,c.planoId,{...c.usuario,tenantId:tenantB},c.confirmacao)).rejects.toThrow();
    const salvo=await c.servico.confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao);
    expect(salvo).toMatchObject({edicaoEstado:'materializada',rascunhoRevisao:c.comando.rascunhoRevisaoEsperada+1});
    expect(salvo.refeicoes[0].itens[0].composicaoSnapshot.micronutrientes?.nutrientes.ferroMg.porcao).toBe(3);
    await expect(c.servico.confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao)).rejects.toThrow();
    const depois=await estadoPreviaFood06(c);
    expect(depois.versoes.find(v=>v.id===c.versaoId)).toEqual(antes.versoes.find(v=>v.id===c.versaoId));
    expect(depois.itens.filter(i=>antes.refeicoes.filter(r=>r.versao_id===c.versaoId).some(r=>r.id===i.refeicao_id))).toEqual(antes.itens.filter(i=>antes.refeicoes.filter(r=>r.versao_id===c.versaoId).some(r=>r.id===i.refeicao_id)));
    await comoTenant(tenantB);expect((await cliente!.query('select id from plano_alimentar_versoes where id=$1',[c.comando.rascunhoIdEsperado])).rows).toEqual([]);
  });

  it('FOOD06 M04 duas confirmações concorrentes: um ACK, um CAS409 e nenhuma duplicação',async()=>{
    const c=await prepararPreviaFood06('concorrencia');
    const r=await disputarPa06(e=>new ServicoPlanosAlimentares(e,c.cripto).confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao),()=>c.servico.confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao));
    expect(r.map(v=>v.status)).toEqual(['fulfilled','rejected']);
    if(r[1].status==='rejected')expect(r[1].reason.getStatus()).toBe(409);
    const salva=await c.servico.obterRascunho(tenantA,c.pacienteId,c.planoId,c.usuario);
    expect(salva.rascunhoRevisao).toBe(c.comando.rascunhoRevisaoEsperada+1);expect(salva.refeicoes[0].itens).toHaveLength(1);
  });

  it('FOOD06 M04 autosave e OFF concorrentes invalidam confirmação anterior',async()=>{
    const c=await prepararPreviaFood06('autosave');
    const r=await disputarPa06(e=>new ServicoPlanosAlimentares(e,c.cripto).salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.comando.rascunhoIdEsperado,rascunhoRevisaoEsperada:c.comando.rascunhoRevisaoEsperada,documento:c.documento}),()=>c.servico.confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao));
    expect(r.map(v=>v.status)).toEqual(['fulfilled','rejected']);if(r[1].status==='rejected')expect(r[1].reason.getStatus()).toBe(409);
    const d=await prepararPreviaFood06('off');
    const off=await disputarPa06(e=>new ServicoPlanosAlimentares(e,d.cripto).alterarAtivacao(tenantA,d.pacienteId,d.planoId,d.usuario,{ativo:false,ativacaoRevisaoEsperada:d.comando.ativacaoRevisaoEsperada}),()=>d.servico.confirmarPreviaMicronutrientes(tenantA,d.pacienteId,d.planoId,d.usuario,d.confirmacao),PlanoAlimentarOrm);
    expect(off.map(v=>v.status)).toEqual(['fulfilled','rejected']);if(off[1].status==='rejected')expect(off[1].reason.getStatus()).toBe(409);
  });

  it('FOOD06 M04 transferência concorrente impede confirmar a prévia da carteira anterior',async()=>{
    const c=await prepararPreviaFood06('transferencia'),outro=await prepararCenarioPa06('food06-previa-novo-profissional');
    const r=await disputarPa06(e=>e.executar(tenantA,async g=>{
      await g.getRepository(PacienteOrm).findOne({where:{id:c.pacienteId,tenantId:tenantA},lock:{mode:'pessimistic_write'}});
      return g.query('update pacientes set profissional_responsavel_id=$1 where tenant_id=$2 and id=$3',[outro.profissionalId,tenantA,c.pacienteId]);
    }),()=>c.servico.confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao),PacienteOrm);
    expect(r.map(v=>v.status)).toEqual(['fulfilled','rejected']);if(r[1].status==='rejected')expect(r[1].reason.getStatus()).toBe(404);
  });

  it('FOOD06 M04 falha após remoção dos filhos reverte versões, identidades e materialização',async()=>{
    const c=await prepararPreviaFood06('rollback'),antes=await estadoPreviaFood06(c);
    const executorFalha={executar:<R>(tenantId:string,operacao:(g:EntityManager)=>Promise<R>)=>executorTenant!.executar(tenantId,g=>{
      const proxy=new Proxy(g,{get(alvo,chave){
        if(chave==='getRepository')return (tipo:Function)=>{
          const repo=alvo.getRepository(tipo as never);
          if(tipo!==PlanoAlimentarItemOrm)return repo;
          return new Proxy(repo,{get(r,k){if(k==='save')return async()=>{throw new Error('falha sintética de persistência');};const v=Reflect.get(r,k,r);return typeof v==='function'?v.bind(r):v;}});
        };
        const v=Reflect.get(alvo,chave,alvo);return typeof v==='function'?v.bind(alvo):v;
      }});return operacao(proxy);
    })} as ExecutorTenant;
    await expect(new ServicoPlanosAlimentares(executorFalha,c.cripto).confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao)).rejects.toThrow('falha sintética');
    expect(await estadoPreviaFood06(c)).toEqual(antes);
  });

  async function prepararReceitaPreviaFood06(sufixo:string) {
    const c=await prepararPreviaFood06('receita-'+sufixo);
    const biblioteca=new ServicoReceitasNutricionais(executorTenant!,c.cripto);
    const original={nome:'Receita sintética M04',origem:'pessoal' as const,tipo:'receita' as const,categoria:'Teste',metadados:{schemaVersao:1,baseQuantidades:'receita_inteira',rendimentoPorcoes:3},instrucoes:'Preparação original sintética',itens:[{descricao:'Ingrediente sintético',quantidade:3,unidade:'porção',porcaoGramas:300,nutrientesPor100g:{energiaKcal:100,proteinasG:10,carboidratosG:20,gordurasG:2},micronutrientesPor100g:{ferroMg:2},substituicoes:[{descricao:'Alternativa sintética',quantidade:3,unidade:'porção',porcaoGramas:300,nutrientesPor100g:{energiaKcal:999,proteinasG:10,carboidratosG:20,gordurasG:2},liberadaParaPaciente:true,preferida:true}]}]};
    const receita=await biblioteca.criar(tenantA,c.usuario,original);
    const comando={...c.comando,operacao:{tipo:'inserir_receita' as const,refeicaoChave:'r-sintetica',receitaId:receita.id,receitaVersaoEsperada:receita.versaoAtual,porcoesDesejadas:1.5}};
    const previa=await c.servico.preverMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,comando);
    return {...c,biblioteca,receita,original,comando,previa,confirmacao:{...comando,fingerprintEsperado:previa.fingerprint}};
  }

  it('FOOD06 M04 receita preserva origem e publicação, materializa uma vez com flags fechadas sob RLS',async()=>{
    const c=await prepararReceitaPreviaFood06('persistencia'),antes=await estadoPreviaFood06(c);
    const origem=await c.biblioteca.obter(tenantA,c.receita.id,c.usuario);
    const previa=await c.servico.preverMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.comando);
    expect(await estadoPreviaFood06(c)).toEqual(antes);
    expect(previa.comparacao.diferencas.ferroMg.delta).toMatchObject({estado:'calculavel',diferenca:3});
    await expect(c.servico.confirmarPreviaMicronutrientes(tenantB,c.pacienteId,c.planoId,{...c.usuario,tenantId:tenantB},c.confirmacao)).rejects.toThrow();
    const salvo=await c.servico.confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao);
    expect(salvo.refeicoes[0].itens).toHaveLength(2);
    expect(salvo.refeicoes[0].itens[1].composicaoSnapshot).toMatchObject({micronutrientes:{nutrientes:{ferroMg:{porcao:3}}}});
    expect(salvo.documentoEdicao!.refeicoes[0].itens[1]).toMatchObject({quantidade:1.5,porcaoGramas:150,substituicoes:[{liberadaParaPaciente:false,preferida:false}]});
    const depois=await estadoPreviaFood06(c);
    expect(depois.versoes.filter(v=>v.id!==salvo.id)).toEqual(antes.versoes.filter(v=>v.id!==salvo.id));
    expect(await c.biblioteca.obter(tenantA,c.receita.id,c.usuario)).toEqual(origem);
    await expect(c.servico.confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao)).rejects.toThrow();
    expect(await estadoPreviaFood06(c)).toEqual(depois);
  });

  it('FOOD06 M04 receita arquivada após prévia falha sem gravar o destino',async()=>{
    const c=await prepararReceitaPreviaFood06('arquivada');
    await c.biblioteca.arquivar(tenantA,c.receita.id,c.usuario);
    const antes=await estadoPreviaFood06(c);
    await expect(c.servico.confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao)).rejects.toThrow('nao encontrada');
    expect(await estadoPreviaFood06(c)).toEqual(antes);
  });

  it('FOOD06 M04 receita concorrente usa CAS e falha intermediária reverte a expansão inteira',async()=>{
    const c=await prepararReceitaPreviaFood06('concorrente');
    const resultados=await disputarPa06(e=>new ServicoPlanosAlimentares(e,c.cripto).confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao),()=>c.servico.confirmarPreviaMicronutrientes(tenantA,c.pacienteId,c.planoId,c.usuario,c.confirmacao));
    expect(resultados.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    expect(resultados.filter(r=>r.status==='rejected')).toHaveLength(1);
    const salvo=await c.servico.obterRascunho(tenantA,c.pacienteId,c.planoId,c.usuario);
    expect(salvo.refeicoes[0].itens).toHaveLength(2);
    const d=await prepararReceitaPreviaFood06('rollback'),antes=await estadoPreviaFood06(d);
    const executorFalha={executar:<R>(tenantId:string,op:(g:EntityManager)=>Promise<R>)=>executorTenant!.executar(tenantId,g=>op(new Proxy(g,{get(alvo,chave){
      if(chave==='getRepository')return (tipo:Function)=>{
        const repo=alvo.getRepository(tipo as never);
        if(tipo!==PlanoAlimentarItemOrm)return repo;
        return new Proxy(repo,{get(r,k){if(k==='save')return async()=>{throw new Error('falha sintética receita');};const v=Reflect.get(r,k,r);return typeof v==='function'?v.bind(r):v;}});
      };
      const v=Reflect.get(alvo,chave,alvo);return typeof v==='function'?v.bind(alvo):v;
    }})))} as ExecutorTenant;
    await expect(new ServicoPlanosAlimentares(executorFalha,d.cripto).confirmarPreviaMicronutrientes(tenantA,d.pacienteId,d.planoId,d.usuario,d.confirmacao)).rejects.toThrow('falha sintética receita');
    expect(await estadoPreviaFood06(d)).toEqual(antes);
  });

  // FOOD06 M12 (L1 da reauditoria de 2026-12-06): comparar e aplicar cenário sob runtime/RLS, como a M04.
  async function prepararCenariosFood06(sufixo:string) {
    const c=await prepararPreviaFood06('cenarios-'+sufixo);
    const {operacao,...base}=c.comando;
    const op=(gramas:number)=>({...operacao,quantidade:gramas/100,porcaoGramas:gramas});
    const comparacao={...base,alternativas:[{operacoes:[op(150)]},{operacoes:[op(200)]}]};
    const resultado=await c.servico.compararCenariosRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,comparacao);
    const aplicar=(indice:number,gramas:number)=>({...base,operacoes:[op(gramas)],fingerprintEsperado:resultado.alternativas[indice].fingerprint});
    return {...c,base,op,comparacao,resultado,aplicacao:aplicar(0,150),aplicar};
  }

  it('FOOD06 M12 comparar cenários não grava sob runtime/RLS e recusa papel, permissão, carteira e tenant',async()=>{
    const c=await prepararCenariosFood06('comparar'),antes=await estadoPreviaFood06(c);
    const r=await c.servico.compararCenariosRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.comparacao);
    expect(r).toMatchObject({natureza:'simulacao_nao_gravada',rascunhoId:c.base.rascunhoIdEsperado,rascunhoRevisao:c.base.rascunhoRevisaoEsperada});
    expect(r.alternativas.map(a=>a.indice)).toEqual([0,1]);
    expect(r.alternativas[0].fingerprint).not.toBe(r.alternativas[1].fingerprint);
    expect(await estadoPreviaFood06(c)).toEqual(antes);
    const outro=await prepararCenarioPa06('food06-cenarios-outra-carteira');
    // Papel e permissão: 403. Outra carteira e outro tenant: 404, sem revelar que o plano existe.
    for(const u of [{...c.usuario,papel:'Client' as const},{...c.usuario,papel:'SuperAdmin' as const},{...c.usuario,papel:'Collaborator' as const},{...c.usuario,permissoes:['planos_alimentares.ler'] as UsuarioAutenticado['permissoes']}])
      await expect(c.servico.compararCenariosRascunho(tenantA,c.pacienteId,c.planoId,u,c.comparacao)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(c.servico.compararCenariosRascunho(tenantA,c.pacienteId,c.planoId,outro.usuario,c.comparacao)).rejects.toBeInstanceOf(NotFoundException);
    await expect(c.servico.compararCenariosRascunho(tenantB,c.pacienteId,c.planoId,{...c.usuario,tenantId:tenantB},c.comparacao)).rejects.toBeInstanceOf(NotFoundException);
    expect(await estadoPreviaFood06(c)).toEqual(antes);
  });

  it('FOOD06 L5 comparar cenários com referências DRI lê nascimento e fuso sob RLS, sem gravar, e nega outra carteira e outro tenant',async()=>{
    const c=await prepararCenariosFood06('referencias');
    await comoTenant(tenantA);
    await cliente!.query("update pacientes set data_nascimento='1985-06-15' where tenant_id=$1 and id=$2",[tenantA,c.pacienteId]);
    const antes=await estadoPreviaFood06(c);
    const confirmacoes={populacaoReferencia:'feminina',populacaoConfirmada:true,gestacao:'nao',lactacao:'nao',aplicabilidade:'confirmada',mesmoDiaPlanejado:true,tabagismo:'nao'};
    const pedido={...c.comparacao,incluirReferencias:true,confirmacoes};
    const r=await c.servico.compararCenariosRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,pedido);
    expect(r.referencias).toMatchObject({estado:'calculado',versaoReferencias:'dri-hc-2025-11-19-adulto-v1',contextoElegivel:true,motivosContexto:[]});
    if(r.referencias.estado!=='calculado')throw new Error('esperado calculado');
    // Cálcio conhecido 0 mg (zero válido) contra a RDA feminina de 1000 mg; cada alternativa comparada com os próprios totais.
    const calcio=(n:Array<{codigo:string;referencia:unknown}>)=>n.find(x=>x.codigo==='calcioMg')!;
    expect(calcio(r.referencias.original.nutrientes).referencia).toMatchObject({estado:'comparavel',tipo:'RDA',percentual:0,valorReferencia:1000});
    const ferro=(n:Array<{codigo:string;referencia:unknown}>)=>(n.find(x=>x.codigo==='ferroMg')!.referencia as {percentual?:number}).percentual;
    expect(ferro(r.referencias.alternativas[1].nutrientes)).toBeGreaterThan(ferro(r.referencias.alternativas[0].nutrientes)!);
    expect(JSON.stringify(r.referencias)).not.toMatch(/1985|nascimento|idadeAnos|dataAnalise/);
    // Sem a flag: mesma resposta de sempre, e cálculo/fingerprints iguais aos com a flag.
    const sem=await c.servico.compararCenariosRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.comparacao);
    expect(sem.referencias).toEqual({estado:'indisponivel',motivo:'referencias_nao_habilitadas'});
    expect({...r,referencias:undefined}).toEqual({...sem,referencias:undefined});
    expect(await estadoPreviaFood06(c)).toEqual(antes);
    // Outra carteira e outro tenant: 404, sem resultado nem eco do nascimento.
    const outro=await prepararCenarioPa06('food06-cenarios-referencias-outra-carteira');
    for(const [tenant,usuario] of [[tenantA,outro.usuario],[tenantB,{...c.usuario,tenantId:tenantB}]] as const){
      const erro=await c.servico.compararCenariosRascunho(tenant,c.pacienteId,c.planoId,usuario,pedido).then(()=>undefined,(e:unknown)=>e);
      expect(erro).toBeInstanceOf(NotFoundException);expect(JSON.stringify(erro)+String((erro as Error).message)).not.toMatch(/1985/);
    }
    expect(await estadoPreviaFood06(c)).toEqual(antes);
  });

  it('FOOD06 M12 aplicar cenário materializa uma vez sob RLS, preserva a publicada e recusa replay e alternativa desatualizada',async()=>{
    const c=await prepararCenariosFood06('aplicar'),antes=await estadoPreviaFood06(c);
    const outro=await prepararCenarioPa06('food06-cenarios-aplicar-outra-carteira');
    for(const u of [{...c.usuario,papel:'Client' as const},{...c.usuario,papel:'SuperAdmin' as const},{...c.usuario,papel:'Collaborator' as const},{...c.usuario,permissoes:['planos_alimentares.ler'] as UsuarioAutenticado['permissoes']}])
      await expect(c.servico.aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,u,c.aplicacao)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(c.servico.aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,outro.usuario,c.aplicacao)).rejects.toBeInstanceOf(NotFoundException);
    await expect(c.servico.aplicarCenarioRascunho(tenantB,c.pacienteId,c.planoId,{...c.usuario,tenantId:tenantB},c.aplicacao)).rejects.toBeInstanceOf(NotFoundException);
    // Fingerprint de outra alternativa: o cenário "mudou" e nada é gravado.
    await expect(c.servico.aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.aplicar(1,150))).rejects.toBeInstanceOf(ConflictException);
    expect(await estadoPreviaFood06(c)).toEqual(antes);
    const salvo=await c.servico.aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.aplicacao);
    expect(salvo).toMatchObject({edicaoEstado:'materializada',rascunhoRevisao:c.base.rascunhoRevisaoEsperada+1});
    expect(salvo.refeicoes[0].itens).toHaveLength(1);
    expect(salvo.documentoEdicao!.refeicoes[0].itens[0]).toMatchObject({porcaoGramas:150});
    // Replay do mesmo pedido e a outra alternativa calculada sobre a revisão anterior: 409, sem segunda gravação.
    await expect(c.servico.aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.aplicacao)).rejects.toBeInstanceOf(ConflictException);
    await expect(c.servico.aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.aplicar(1,200))).rejects.toBeInstanceOf(ConflictException);
    const depois=await estadoPreviaFood06(c);
    expect(depois.versoes.find(v=>v.id===c.versaoId)).toEqual(antes.versoes.find(v=>v.id===c.versaoId));
    expect(depois.itens.filter(i=>antes.refeicoes.filter(r=>r.versao_id===c.versaoId).some(r=>r.id===i.refeicao_id))).toEqual(antes.itens.filter(i=>antes.refeicoes.filter(r=>r.versao_id===c.versaoId).some(r=>r.id===i.refeicao_id)));
    const final=await c.servico.obterRascunho(tenantA,c.pacienteId,c.planoId,c.usuario);
    expect(final.rascunhoRevisao).toBe(c.base.rascunhoRevisaoEsperada+1);
    expect(final.documentoEdicao!.refeicoes[0].itens).toHaveLength(1);
    expect(final.documentoEdicao!.refeicoes[0].itens[0]).toMatchObject({porcaoGramas:150});
    await comoTenant(tenantB);expect((await cliente!.query('select id from plano_alimentar_versoes where id=$1',[c.base.rascunhoIdEsperado])).rows).toEqual([]);
  });

  it('FOOD06 M12 duas aplicações concorrentes e autosave concorrente: um ACK, um 409 e nenhuma duplicação',async()=>{
    const c=await prepararCenariosFood06('concorrencia');
    const r=await disputarPa06(e=>new ServicoPlanosAlimentares(e,c.cripto).aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.aplicacao),()=>c.servico.aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.aplicacao));
    expect(r.map(v=>v.status)).toEqual(['fulfilled','rejected']);
    if(r[1].status==='rejected')expect(r[1].reason.getStatus()).toBe(409);
    const salva=await c.servico.obterRascunho(tenantA,c.pacienteId,c.planoId,c.usuario);
    expect(salva.rascunhoRevisao).toBe(c.base.rascunhoRevisaoEsperada+1);expect(salva.refeicoes[0].itens).toHaveLength(1);
    const d=await prepararCenariosFood06('autosave');
    const a=await disputarPa06(e=>new ServicoPlanosAlimentares(e,d.cripto).salvarEdicaoRascunho(tenantA,d.pacienteId,d.planoId,d.usuario,{rascunhoIdEsperado:d.base.rascunhoIdEsperado,rascunhoRevisaoEsperada:d.base.rascunhoRevisaoEsperada,documento:d.documento}),()=>d.servico.aplicarCenarioRascunho(tenantA,d.pacienteId,d.planoId,d.usuario,d.aplicacao));
    expect(a.map(v=>v.status)).toEqual(['fulfilled','rejected']);if(a[1].status==='rejected')expect(a[1].reason.getStatus()).toBe(409);
    // Venceu o autosave: a porção salva continua a do documento, não a do cenário.
    const aposAutosave=await d.servico.obterRascunho(tenantA,d.pacienteId,d.planoId,d.usuario);
    expect(aposAutosave.rascunhoRevisao).toBe(d.base.rascunhoRevisaoEsperada+1);
    expect(aposAutosave.documentoEdicao!.refeicoes[0].itens[0]).toMatchObject({porcaoGramas:100});
    const e=await prepararCenariosFood06('off');
    const off=await disputarPa06(x=>new ServicoPlanosAlimentares(x,e.cripto).alterarAtivacao(tenantA,e.pacienteId,e.planoId,e.usuario,{ativo:false,ativacaoRevisaoEsperada:e.base.ativacaoRevisaoEsperada}),()=>e.servico.aplicarCenarioRascunho(tenantA,e.pacienteId,e.planoId,e.usuario,e.aplicacao),PlanoAlimentarOrm);
    expect(off.map(v=>v.status)).toEqual(['fulfilled','rejected']);if(off[1].status==='rejected')expect(off[1].reason.getStatus()).toBe(409);
  });

  it('FOOD06 M12 transferência concorrente impede aplicar o cenário da carteira anterior',async()=>{
    const c=await prepararCenariosFood06('transferencia'),outro=await prepararCenarioPa06('food06-cenarios-novo-profissional');
    const r=await disputarPa06(e=>e.executar(tenantA,async g=>{
      await g.getRepository(PacienteOrm).findOne({where:{id:c.pacienteId,tenantId:tenantA},lock:{mode:'pessimistic_write'}});
      return g.query('update pacientes set profissional_responsavel_id=$1 where tenant_id=$2 and id=$3',[outro.profissionalId,tenantA,c.pacienteId]);
    }),()=>c.servico.aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.aplicacao),PacienteOrm);
    expect(r.map(v=>v.status)).toEqual(['fulfilled','rejected']);if(r[1].status==='rejected')expect(r[1].reason.getStatus()).toBe(404);
  });

  it('FOOD06 M12 falha intermediária ao aplicar cenário reverte versões, identidades e materialização',async()=>{
    const c=await prepararCenariosFood06('rollback'),antes=await estadoPreviaFood06(c);
    const executorFalha={executar:<R>(tenantId:string,op:(g:EntityManager)=>Promise<R>)=>executorTenant!.executar(tenantId,g=>op(new Proxy(g,{get(alvo,chave){
      if(chave==='getRepository')return (tipo:Function)=>{
        const repo=alvo.getRepository(tipo as never);
        if(tipo!==PlanoAlimentarItemOrm)return repo;
        return new Proxy(repo,{get(r,k){if(k==='save')return async()=>{throw new Error('falha sintética cenário');};const v=Reflect.get(r,k,r);return typeof v==='function'?v.bind(r):v;}});
      };
      const v=Reflect.get(alvo,chave,alvo);return typeof v==='function'?v.bind(alvo):v;
    }})))} as ExecutorTenant;
    await expect(new ServicoPlanosAlimentares(executorFalha,c.cripto).aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.aplicacao)).rejects.toThrow('falha sintética cenário');
    expect(await estadoPreviaFood06(c)).toEqual(antes);
  });

  async function prepararCenarioCompostoFood06(sufixo:string) {
    const c=await prepararReceitaPreviaFood06('cenario-'+sufixo);
    const {operacao:receita,...base}=c.comando;
    const porcao={tipo:'definir_porcao_manual' as const,refeicaoChave:'r-sintetica',itemChave:'i-sintetico',quantidade:1.5,unidade:'porção',porcaoGramas:150};
    const operacoes=[porcao,receita];
    const resultado=await c.servico.compararCenariosRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{...base,alternativas:[{operacoes}]});
    return {...c,base,aplicacao:{...base,operacoes,fingerprintEsperado:resultado.alternativas[0].fingerprint}};
  }

  it('FOOD06 M12 alternativa composta (porção + receita) aplica tudo de uma vez; receita arquivada e falha intermediária não gravam nada',async()=>{
    const c=await prepararCenarioCompostoFood06('aplica'),antes=await estadoPreviaFood06(c);
    const origem=await c.biblioteca.obter(tenantA,c.receita.id,c.usuario);
    const salvo=await c.servico.aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.aplicacao);
    expect(salvo.rascunhoRevisao).toBe(c.base.rascunhoRevisaoEsperada+1);
    expect(salvo.documentoEdicao!.refeicoes[0].itens).toHaveLength(2);
    expect(salvo.documentoEdicao!.refeicoes[0].itens[0]).toMatchObject({porcaoGramas:150});
    expect(salvo.documentoEdicao!.refeicoes[0].itens[1]).toMatchObject({quantidade:1.5,porcaoGramas:150});
    expect(await c.biblioteca.obter(tenantA,c.receita.id,c.usuario)).toEqual(origem);
    const depois=await estadoPreviaFood06(c);
    expect(depois.versoes.find(v=>v.id===c.versaoId)).toEqual(antes.versoes.find(v=>v.id===c.versaoId));
    await expect(c.servico.aplicarCenarioRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,c.aplicacao)).rejects.toBeInstanceOf(ConflictException);
    expect(await estadoPreviaFood06(c)).toEqual(depois);
    const d=await prepararCenarioCompostoFood06('arquivada');
    await d.biblioteca.arquivar(tenantA,d.receita.id,d.usuario);
    const antesArquivo=await estadoPreviaFood06(d);
    await expect(d.servico.aplicarCenarioRascunho(tenantA,d.pacienteId,d.planoId,d.usuario,d.aplicacao)).rejects.toThrow('nao encontrada');
    expect(await estadoPreviaFood06(d)).toEqual(antesArquivo);
    const f=await prepararCenarioCompostoFood06('rollback'),antesFalha=await estadoPreviaFood06(f);
    const executorFalha={executar:<R>(tenantId:string,op:(g:EntityManager)=>Promise<R>)=>executorTenant!.executar(tenantId,g=>op(new Proxy(g,{get(alvo,chave){
      if(chave==='getRepository')return (tipo:Function)=>{
        const repo=alvo.getRepository(tipo as never);
        if(tipo!==PlanoAlimentarItemOrm)return repo;
        return new Proxy(repo,{get(r,k){if(k==='save')return async()=>{throw new Error('falha sintética cenário composto');};const v=Reflect.get(r,k,r);return typeof v==='function'?v.bind(r):v;}});
      };
      const v=Reflect.get(alvo,chave,alvo);return typeof v==='function'?v.bind(alvo):v;
    }})))} as ExecutorTenant;
    await expect(new ServicoPlanosAlimentares(executorFalha,f.cripto).aplicarCenarioRascunho(tenantA,f.pacienteId,f.planoId,f.usuario,f.aplicacao)).rejects.toThrow('falha sintética cenário composto');
    expect(await estadoPreviaFood06(f)).toEqual(antesFalha);
  });

  it.each(['receita_inteira','por_porcao'] as const)('FOOD06 receita %s materializada em1,5porções mantém fatos e histórico sob RLS',async base=>{
    const c=await prepararCenarioPa06('food06-receita-'+base);
    const original={metadados:{schemaVersao:1,baseQuantidades:base,rendimentoPorcoes:4},itens:[{
      descricao:'Receita sintética',quantidade:base==='receita_inteira'?4:1,unidade:'porção',porcaoGramas:base==='receita_inteira'?500:125,
      nutrientesPor100g:{energiaKcal:100,proteinasG:10,carboidratosG:20,gordurasG:2},micronutrientesPor100g:{ferroMg:2,calcioMg:0}
    }]};
    const antesReceita=JSON.stringify(original),p=porcionarReceita(original,1.5);
    if(p.estado!=='calculavel')throw new Error('Porcionamento sintético indisponível');
    Object.assign(c.documento.refeicoes[0],{itens:p.itens.map((item,indice)=>({...item,chaveCliente:'ingrediente-'+indice,substituicoes:[]}))});
    await publicarCenarioPa06(c);
    const entrada=await selecaoFactualFood06(c);
    await comoTenant(tenantA);
    const antes=await cliente!.query('select * from plano_alimentar_versoes where id=$1',[c.versaoId]);
    const analise=await c.servico.analisarMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada);
    expect(analise.calculo.nutrientes.energiaKcal.total).toBe(187.5);
    expect(analise.cobertura.nutrientes.ferroMg).toMatchObject({estado:'COMPLETO',total:3.75});
    expect(analise.cobertura.nutrientes.calcioMg).toMatchObject({estado:'COMPLETO',total:0});
    expect(analise.cobertura.nutrientes.selenioMcg.estado).toBe('DESCONHECIDO');
    const detalhe=await c.servico.detalharMicronutrientes(tenantA,c.pacienteId,c.usuario,{...entrada,codigo:'ferroMg',pagina:1,limite:25});
    expect(detalhe.refeicoes[0].itens[0]).toMatchObject({porcaoGramas:'187.500',cobertura:{total:3.75}});
    await expect(c.servico.detalharMicronutrientes(tenantB,c.pacienteId,{...c.usuario,tenantId:tenantB},{...entrada,codigo:'ferroMg',pagina:1,limite:25})).rejects.toThrow();
    await comoTenant(tenantA);
    expect((await cliente!.query('select * from plano_alimentar_versoes where id=$1',[c.versaoId])).rows).toEqual(antes.rows);
    expect(JSON.stringify(original)).toBe(antesReceita);
  });

  it('FOOD06 detalhe pagina identidades reais sem alterar snapshots sob role runtime/RLS', async () => {
    const c=await prepararCenarioPa06('food06-pagina');
    c.documento.refeicoes[0].itens.push({...c.documento.refeicoes[0].itens[0],chaveCliente:'segundo-sintetico'});
    for (const [indice,item] of c.documento.refeicoes[0].itens.entries()) Object.assign(item,{micronutrientesPor100g:{ferroMg:indice?8:2}});
    await publicarCenarioPa06(c);
    const entrada={...await selecaoFactualFood06(c),codigo:'ferroMg',pagina:1,limite:1};
    await comoTenant(tenantA);
    const antes=await cliente!.query('select * from plano_alimentar_versoes where id=$1',[c.versaoId]);
    const itensAntes=await cliente!.query('select i.* from plano_alimentar_itens i join plano_alimentar_refeicoes r on r.id=i.refeicao_id where r.versao_id=$1 order by i.id',[c.versaoId]);
    const primeira=await c.servico.detalharMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada);
    const segunda=await c.servico.detalharMicronutrientes(tenantA,c.pacienteId,c.usuario,{...entrada,pagina:2});
    expect(primeira).toMatchObject({total:2,cobertura:{estado:'COMPLETO',total:10}});
    expect(segunda.cobertura).toEqual(primeira.cobertura);
    const ordenada=await c.servico.detalharMicronutrientes(tenantA,c.pacienteId,c.usuario,{...entrada,ordem:'contribuicao'});
    expect(ordenada).toMatchObject({ordem:'contribuicao',total:2,cobertura:primeira.cobertura,
      refeicoes:[{versaoNumero:1,itens:[{itemId:segunda.refeicoes[0].itens[0].itemId,posicaoSelecao:1,cobertura:{total:8},composicao:{origem:'manual',baseGramas:100}}]}]});
    const finalOrdenada=await c.servico.detalharMicronutrientes(tenantA,c.pacienteId,c.usuario,{...entrada,ordem:'contribuicao',pagina:2});
    expect(finalOrdenada.refeicoes[0].itens[0]).toMatchObject({itemId:primeira.refeicoes[0].itens[0].itemId,posicaoSelecao:2,cobertura:{total:2}});

    expect(primeira.refeicoes[0].itens[0].itemId).not.toBe(segunda.refeicoes[0].itens[0].itemId);
    expect((await c.servico.detalharMicronutrientes(tenantA,c.pacienteId,c.usuario,{...entrada,pagina:3})).refeicoes).toEqual([]);
    expect(JSON.stringify(primeira)).not.toMatch(/Criptograf|objetivos|contextoInterno|indiceItem/);
    for (const usuario of [{...c.usuario,papel:'Client' as const},{...c.usuario,permissoes:[]}]) await expect(c.servico.detalharMicronutrientes(tenantA,c.pacienteId,usuario,entrada)).rejects.toThrow();
    await expect(c.servico.detalharMicronutrientes(tenantB,c.pacienteId,{...c.usuario,tenantId:tenantB},entrada)).rejects.toThrow();
    await comoTenant(tenantA);
    expect((await cliente!.query('select * from plano_alimentar_versoes where id=$1',[c.versaoId])).rows).toEqual(antes.rows);
    expect((await cliente!.query('select i.* from plano_alimentar_itens i join plano_alimentar_refeicoes r on r.id=i.refeicao_id where r.versao_id=$1 order by i.id',[c.versaoId])).rows).toEqual(itensAntes.rows);
    await comoTenant(tenantB);
    expect((await cliente!.query('select id from plano_alimentar_itens where id=$1',[primeira.refeicoes[0].itens[0].itemId])).rows).toEqual([]);
  });

  it('FOOD06 detalhe invalida próxima página após OFF concorrente', async () => {
    const c=await prepararCenarioPa06('food06-pagina-off'); await publicarCenarioPa06(c);
    const entrada={...await selecaoFactualFood06(c),codigo:'ferroMg',pagina:1,limite:1};
    const resultados=await disputarPa06(exec=>new ServicoPlanosAlimentares(exec,c.cripto).alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:false,ativacaoRevisaoEsperada:entrada.selecoes[0].ativacaoRevisaoEsperada}),()=>c.servico.detalharMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada),PlanoAlimentarOrm);
    expect(resultados[0].status).toBe('fulfilled'); expect(resultados[1].status).toBe('rejected');
    if(resultados[1].status==='rejected')expect(resultados[1].reason.getStatus()).toBe(409);
  });

  it('FOOD06 detalhe mantém leitura consistente e reautoriza após transferência concorrente', async () => {
    const c=await prepararCenarioPa06('food06-pagina-transf'); await publicarCenarioPa06(c);
    const novo=await prepararCenarioPa06('food06-pagina-novo');
    const entrada={...await selecaoFactualFood06(c),codigo:'ferroMg',pagina:1,limite:1};
    const resultados=await disputarPa06(exec=>new ServicoPlanosAlimentares(exec,c.cripto).detalharMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada),()=>executorTenant!.executar(tenantA,m=>m.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[novo.profissionalId,c.pacienteId])),PacienteOrm,'pessimistic_read');
    expect(resultados.map(r=>r.status)).toEqual(['fulfilled','fulfilled']);
    if(resultados[0].status==='fulfilled')expect(resultados[0].value.total).toBe(1);
    await expect(c.servico.detalharMicronutrientes(tenantA,c.pacienteId,c.usuario,{...entrada,pagina:2})).rejects.toThrow();
  });

  it('FOOD06 analisa cobertura factual sob RLS sem modificar snapshots cifrados', async () => {
    const c=await prepararCenarioPa06('food06-factual');
    Object.assign(c.documento.refeicoes[0].itens[0],{micronutrientesPor100g:{ferroMg:2,calcioMg:0}});
    await publicarCenarioPa06(c);
    const entrada=await selecaoFactualFood06(c);
    await comoTenant(tenantA);
    const antes=await cliente!.query('select * from plano_alimentar_versoes where id=$1',[c.versaoId]);
    const r=await c.servico.analisarMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada);
    expect(r.calculo.nutrientes.energiaKcal.total).toBe(100);
    expect(r.cobertura.nutrientes.ferroMg).toMatchObject({estado:'COMPLETO',total:2});
    expect(r.cobertura.nutrientes.calcioMg).toMatchObject({estado:'COMPLETO',total:0});
    expect(r.cobertura.nutrientes.selenioMcg.estado).toBe('DESCONHECIDO');
    expect(r.comparacoes).toEqual({estado:'indisponivel',motivo:'referencias_nao_habilitadas'});
    expect(JSON.stringify(r)).not.toMatch(/Criptograf|Objetivo sintético|Item sintético/);
    expect((await c.servico.analisarMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada)).calculo).toEqual(r.calculo);
    await comoTenant(tenantA);
    expect((await cliente!.query('select * from plano_alimentar_versoes where id=$1',[c.versaoId])).rows).toEqual(antes.rows);
    await comoTenant(tenantB);
    expect((await cliente!.query('select id from plano_alimentar_versoes where id=$1',[c.versaoId])).rows).toEqual([]);
  });

  it('FOOD06 nega outra carteira/tenant, seleção mista, papel e permissão revogados', async () => {
    const c=await prepararCenarioPa06('food06-escopo'); await publicarCenarioPa06(c);
    const outro=await prepararCenarioPa06('food06-alheio'); await publicarCenarioPa06(outro);
    const entrada=await selecaoFactualFood06(c);
    for(const usuario of [{...c.usuario,papel:'Client' as const},{...c.usuario,permissoes:[]},outro.usuario]) {
      await expect(c.servico.analisarMicronutrientes(tenantA,c.pacienteId,usuario,entrada)).rejects.toThrow();
    }
    await expect(c.servico.analisarMicronutrientes(tenantB,c.pacienteId,{...c.usuario,tenantId:tenantB},entrada)).rejects.toThrow();
    await expect(c.servico.analisarMicronutrientes(tenantA,c.pacienteId,c.usuario,{selecoes:[...entrada.selecoes,{...entrada.selecoes[0],planoId:outro.planoId,versaoIdEsperada:outro.versaoId}]})).rejects.toThrow();
    await comoTenant(tenantA);
    await cliente!.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[outro.profissionalId,c.pacienteId]);
    await expect(c.servico.analisarMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada)).rejects.toThrow();
  });

  it('FOOD06 serializa OFF e rejeita confirmação com revisão de ativação obsoleta', async () => {
    const c=await prepararCenarioPa06('food06-toggle'); await publicarCenarioPa06(c);
    const entrada=await selecaoFactualFood06(c);
    const resultados=await disputarPa06(exec=>new ServicoPlanosAlimentares(exec,c.cripto).alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:false,ativacaoRevisaoEsperada:entrada.selecoes[0].ativacaoRevisaoEsperada}),()=>c.servico.analisarMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada),PlanoAlimentarOrm);
    expect(resultados[0].status).toBe('fulfilled'); expect(resultados[1].status).toBe('rejected');
    if(resultados[1].status==='rejected')expect(resultados[1].reason.getStatus()).toBe(409);
    entrada.selecoes[0].ativacaoRevisaoEsperada++;
    expect((await c.servico.analisarMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada)).calculo.itensIncluidos).toBe(0);
  });

  it('FOOD06 detalhe rejeita publicação obsoleta e conserva a versão histórica', async () => {
    const c=await prepararCenarioPa06('food06-detalhe-publicacao'); await publicarCenarioPa06(c);
    const entrada={...await selecaoFactualFood06(c),codigo:'ferroMg',pagina:1,limite:1};
    const antiga=await c.servico.obterVersao(tenantA,c.pacienteId,c.planoId,1,c.usuario);
    const nova=await c.servico.criarNovaVersao(tenantA,c.pacienteId,c.planoId,c.usuario);
    const revisada=await c.servico.revisar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:nova.rascunhoRevisao});
    const resultados=await disputarPa06(exec=>new ServicoPlanosAlimentares(exec,c.cripto).publicar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:revisada.rascunhoRevisao}),()=>c.servico.detalharMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada),PlanoAlimentarOrm);
    expect(resultados[0].status).toBe('fulfilled'); expect(resultados[1].status).toBe('rejected');
    if(resultados[1].status==='rejected')expect(resultados[1].reason.getStatus()).toBe(409);
    expect((await c.servico.obterVersao(tenantA,c.pacienteId,c.planoId,1,c.usuario)).hashConteudo).toBe(antiga.hashConteudo);
  });

  it('FOOD06 rejeita publicação obsoleta e conserva a versão histórica', async () => {
    const c=await prepararCenarioPa06('food06-publicacao'); await publicarCenarioPa06(c);
    const entrada=await selecaoFactualFood06(c);
    const antiga=await c.servico.obterVersao(tenantA,c.pacienteId,c.planoId,1,c.usuario);
    const nova=await c.servico.criarNovaVersao(tenantA,c.pacienteId,c.planoId,c.usuario);
    const revisada=await c.servico.revisar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:nova.rascunhoRevisao});
    const resultados=await disputarPa06(exec=>new ServicoPlanosAlimentares(exec,c.cripto).publicar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:revisada.rascunhoRevisao}),()=>c.servico.analisarMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada),PlanoAlimentarOrm);
    expect(resultados[0].status).toBe('fulfilled'); expect(resultados[1].status).toBe('rejected');
    if(resultados[1].status==='rejected')expect(resultados[1].reason.getStatus()).toBe(409);
    expect((await c.servico.obterVersao(tenantA,c.pacienteId,c.planoId,1,c.usuario)).hashConteudo).toBe(antiga.hashConteudo);
  });

  it('FOOD06 mantém leitura consistente e perde acesso após transferência concorrente', async () => {
    const c=await prepararCenarioPa06('food06-transferencia'); await publicarCenarioPa06(c);
    const novo=await prepararCenarioPa06('food06-novo-responsavel');
    const entrada=await selecaoFactualFood06(c);
    const resultados=await disputarPa06(exec=>new ServicoPlanosAlimentares(exec,c.cripto).analisarMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada),()=>executorTenant!.executar(tenantA,m=>m.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[novo.profissionalId,c.pacienteId])),PacienteOrm,'pessimistic_read');
    expect(resultados.map(r=>r.status)).toEqual(['fulfilled','fulfilled']);
    if(resultados[0].status==='fulfilled')expect(resultados[0].value.calculo.nutrientes.energiaKcal.total).toBe(100);
    await expect(c.servico.analisarMicronutrientes(tenantA,c.pacienteId,c.usuario,entrada)).rejects.toThrow();
  });

  it('PA06c calcula snapshots cifrados com micros, ausência explícita e projeções mínimas sob RLS', async () => {
    const c = await prepararCenarioPa06('pa06c-snapshots');
    Object.defineProperty(c.documento.refeicoes[0].itens[0], 'micronutrientesPor100g', {
      value: { ferroMg: 2, calcioMg: 0 }, enumerable: true, configurable: true, writable: true
    });
    await publicarCenarioPa06(c);
    const selecao = await c.servico.obterSelecaoCalculo(tenantA,c.pacienteId,c.planoId,c.usuario);
    const entrada = {selecoes:[{planoId:c.planoId,versaoIdEsperada:selecao.versao!.id,ativacaoRevisaoEsperada:selecao.ativacaoRevisao,identidadesRefeicoes:selecao.refeicoes.map(r=>r.identidadeId)}]};
    const r = await c.servico.calcularCombinado(tenantA,c.pacienteId,c.usuario,entrada);
    expect(r.nutrientes.energiaKcal.total).toBe(100);
    expect(r.nutrientes.ferroMg).toMatchObject({estado:'completo',total:2,itensComValor:1,itensIncluidos:1});
    expect(r.nutrientes.calcioMg.total).toBe(0);
    expect(r.nutrientes.selenioMcg.estado).toBe('indisponivel');
    expect(JSON.stringify(r)).not.toMatch(/Criptograf|Objetivo sintético|Item sintético/);
    const negativos = [
      () => c.servico.calcularCombinado(tenantB,c.pacienteId,{...c.usuario,tenantId:tenantB},entrada),
      () => c.servico.calcularCombinado(tenantA,c.pacienteId,{...c.usuario,papel:'Client'},entrada),
      () => c.servico.calcularCombinado(tenantA,c.pacienteId,{...c.usuario,permissoes:[]},entrada),
      () => c.servico.obterSelecaoCalculo(tenantB,c.pacienteId,c.planoId,{...c.usuario,tenantId:tenantB})
    ];
    for (const negar of negativos) await expect(negar()).rejects.toThrow();
    await comoTenant(tenantB);
    expect((await cliente!.query('select id from plano_alimentar_itens where refeicao_id in (select id from plano_alimentar_refeicoes where versao_id=$1)',[c.versaoId])).rows).toHaveLength(0);
  });

  it('PA06c não devolve subtotal de seleção com plano alheio ou carteira transferida', async () => {
    const c = await prepararCenarioPa06('pa06c-escopo'); await publicarCenarioPa06(c);
    const outro = await prepararCenarioPa06('pa06c-alheio'); await publicarCenarioPa06(outro);
    const selecao = await c.servico.obterSelecaoCalculo(tenantA,c.pacienteId,c.planoId,c.usuario);
    const item = {planoId:c.planoId,versaoIdEsperada:c.versaoId,ativacaoRevisaoEsperada:selecao.ativacaoRevisao,identidadesRefeicoes:selecao.refeicoes.map(r=>r.identidadeId)};
    await expect(c.servico.calcularCombinado(tenantA,c.pacienteId,c.usuario,{selecoes:[item,{...item,planoId:outro.planoId,versaoIdEsperada:outro.versaoId}]})).rejects.toThrow();
    await comoTenant(tenantA);
    await cliente!.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[outro.profissionalId,c.pacienteId]);
    await expect(c.servico.calcularCombinado(tenantA,c.pacienteId,c.usuario,{selecoes:[item]})).rejects.toThrow();
    await expect(c.servico.obterSelecaoCalculo(tenantA,c.pacienteId,c.planoId,c.usuario)).rejects.toThrow();
  });

  it('PA06c serializa toggle anterior ao cálculo e rejeita revisão obsoleta', async () => {
    const c=await prepararCenarioPa06('pa06c-concorrencia-toggle'); await publicarCenarioPa06(c);
    const selecao=await c.servico.obterSelecaoCalculo(tenantA,c.pacienteId,c.planoId,c.usuario);
    const entrada={selecoes:[{planoId:c.planoId,versaoIdEsperada:c.versaoId,ativacaoRevisaoEsperada:selecao.ativacaoRevisao,identidadesRefeicoes:selecao.refeicoes.map(r=>r.identidadeId)}]};
    const resultados=await disputarPa06(exec=>new ServicoPlanosAlimentares(exec,c.cripto).alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:false,ativacaoRevisaoEsperada:selecao.ativacaoRevisao}),()=>c.servico.calcularCombinado(tenantA,c.pacienteId,c.usuario,entrada),PlanoAlimentarOrm);
    expect(resultados[0].status).toBe('fulfilled'); expect(resultados[1].status).toBe('rejected');
    if(resultados[1].status==='rejected') expect(resultados[1].reason.getStatus()).toBe(409);
    entrada.selecoes[0].ativacaoRevisaoEsperada++;
    expect((await c.servico.calcularCombinado(tenantA,c.pacienteId,c.usuario,entrada)).estado).toBe('sem_itens_incluidos');
  });

  it('PA06c serializa publicação nova, rejeita versão antiga e conserva snapshot clonado', async () => {
    const c=await prepararCenarioPa06('pa06c-concorrencia-publicacao');
    Object.defineProperty(c.documento.refeicoes[0].itens[0], 'micronutrientesPor100g', {
      value: { ferroMg: 2 }, enumerable: true, configurable: true, writable: true
    });
    await publicarCenarioPa06(c);
    const selecao=await c.servico.obterSelecaoCalculo(tenantA,c.pacienteId,c.planoId,c.usuario);
    const antiga=await c.servico.obterVersao(tenantA,c.pacienteId,c.planoId,1,c.usuario);
    const nova=await c.servico.criarNovaVersao(tenantA,c.pacienteId,c.planoId,c.usuario);
    expect(nova.refeicoes[0].itens[0].composicaoSnapshot).toHaveProperty('micronutrientes.nutrientes.ferroMg.porcao',2);
    const revisada=await c.servico.revisar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:nova.rascunhoRevisao});
    const entrada={selecoes:[{planoId:c.planoId,versaoIdEsperada:c.versaoId,ativacaoRevisaoEsperada:selecao.ativacaoRevisao,identidadesRefeicoes:selecao.refeicoes.map(r=>r.identidadeId)}]};
    const resultados=await disputarPa06(exec=>new ServicoPlanosAlimentares(exec,c.cripto).publicar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:nova.id,rascunhoRevisaoEsperada:revisada.rascunhoRevisao}),()=>c.servico.calcularCombinado(tenantA,c.pacienteId,c.usuario,entrada),PlanoAlimentarOrm);
    expect(resultados[0].status).toBe('fulfilled'); expect(resultados[1].status).toBe('rejected');
    if(resultados[1].status==='rejected') expect(resultados[1].reason.getStatus()).toBe(409);
    expect((await c.servico.obterVersao(tenantA,c.pacienteId,c.planoId,1,c.usuario)).hashConteudo).toBe(antiga.hashConteudo);
  });

  /**
   * E3 (auditoria R4 FOOD06): corrida real entre a confirmação de uma restrição e a publicação do plano com a conferência
   * ligada. As duas transações travam a linha do paciente (pessimistic_write); quem chega depois espera e relê. Dados sintéticos.
   */
  async function prepararCorridaConferenciaE3(sufixo: string) {
    const c = await prepararCenarioPa06(sufixo);
    const identidade = { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 0 };
    await c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, documento: c.documento });
    await c.servico.revisar(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 1 });
    await comoTenant(tenantA);
    await cliente!.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`, [tenantA, c.usuarioId]);
    const restricaoId = randomUUID();
    const conteudo = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Alimento sintético E3' };
    const vinculo = { tenantId: tenantA, pacienteId: c.pacienteId, restricaoId, revisao: 1 };
    await cliente!.query(`insert into restricoes_pacientes (id, tenant_id, paciente_id, autor_usuario_id, chave_criacao, origem, conteudo_criptografado)
      values ($1,$2,$3,$4,$5,'profissional',$6)`, [restricaoId, tenantA, c.pacienteId, c.usuarioId, randomUUID(),
      cifrarConteudoRestricao(c.cripto, conteudo, { ...vinculo, finalidade: 'restricao' })]);
    await cliente!.query(`insert into restricoes_pacientes_revisoes (tenant_id,paciente_id,restricao_id,numero,evento,autor_usuario_id,conteudo_criptografado)
      values ($1,$2,$3,1,'criacao',$4,$5)`, [tenantA, c.pacienteId, restricaoId, c.usuarioId,
      cifrarConteudoRestricao(c.cripto, conteudo, { ...vinculo, finalidade: 'revisao_restricao' })]);
    const concessoes = new ServicoConcessoesPermissao(executorTenant!);
    const flags = { habilitada: async (tenant: string, chave: string) => tenant === tenantA && chave === 'restricoes.clinicas' } as unknown as ServicoFeatureFlags;
    const conferencia = new ConferenciaRestricoesPublicacao(flags, concessoes, c.cripto, executorTenant!);
    const impressao = async () => (await executorTenant!.executar(tenantA, g => conferencia.ler(g, c.usuario, c.pacienteId))).impressao;
    const publicar = (executor: ExecutorTenant, restricoesConferidas: string) =>
      new ServicoPlanosAlimentares(executor, c.cripto, undefined, undefined, undefined, undefined, undefined, conferencia)
        .publicar(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 2, restricoesConferidas });
    const confirmar = (executor: ExecutorTenant) => new ServicoConfirmacaoRestricao(executor, c.cripto, concessoes).confirmar(c.usuario, c.pacienteId, restricaoId, 1);
    const estado = async () => {
      await comoTenant(tenantA);
      const versao = await cliente!.query<{ publicada: boolean }>('select publicada_em is not null as publicada from plano_alimentar_versoes where id=$1', [c.versaoId]);
      const restricao = await cliente!.query<{ revisao: number; confirmacao: string }>('select revisao, confirmacao from restricoes_pacientes where id=$1', [restricaoId]);
      return { publicada: versao.rows[0]?.publicada, restricao: restricao.rows[0] };
    };
    return { c, restricaoId, impressao, publicar, confirmar, estado };
  }

  it('E3: confirmação que trava o paciente antes faz a publicação com a conferência antiga responder 409 sem publicar', async () => {
    const e = await prepararCorridaConferenciaE3(`e3-confirmacao-primeiro-${randomUUID()}`);
    const antes = await e.impressao();
    const resultados = await disputarPa06(exec => e.confirmar(exec), () => e.publicar(executorTenant!, antes), PacienteOrm);
    expect(resultados[0]).toMatchObject({ status: 'fulfilled', value: { id: e.restricaoId, revisao: 2, confirmacao: 'confirmada' } });
    expect(resultados[1].status).toBe('rejected');
    if (resultados[1].status === 'rejected') expect(resultados[1].reason.getStatus()).toBe(409);
    expect(await e.estado()).toEqual({ publicada: false, restricao: { revisao: 2, confirmacao: 'confirmada' } });
    // A conferência da lista atual (já com a restrição confirmada) publica.
    const depois = await e.impressao();
    expect(depois).not.toBe(antes);
    await expect(e.publicar(executorTenant!, depois)).resolves.toBeDefined();
    expect((await e.estado()).publicada).toBe(true);
  }, 60000);

  it('E3: publicação que trava o paciente antes conclui com a lista conferida e a confirmação espera e conclui depois', async () => {
    const e = await prepararCorridaConferenciaE3(`e3-publicacao-primeiro-${randomUUID()}`);
    const antes = await e.impressao();
    const resultados = await disputarPa06(exec => e.publicar(exec, antes), () => e.confirmar(executorTenant!), PacienteOrm);
    expect(resultados.map(r => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(resultados[1]).toMatchObject({ value: { id: e.restricaoId, revisao: 2, confirmacao: 'confirmada' } });
    expect(await e.estado()).toEqual({ publicada: true, restricao: { revisao: 2, confirmacao: 'confirmada' } });
    // Depois da confirmação, a impressão antiga não vale mais para uma nova publicação.
    expect(await e.impressao()).not.toBe(antes);
  }, 60000);

  it('PA06c mantém leitura consistente enquanto transferência aguarda lock compartilhado', async () => {
    const c=await prepararCenarioPa06('pa06c-concorrencia-transferencia'); await publicarCenarioPa06(c);
    const novo=await prepararCenarioPa06('pa06c-novo-responsavel');
    const selecao=await c.servico.obterSelecaoCalculo(tenantA,c.pacienteId,c.planoId,c.usuario);
    const entrada={selecoes:[{planoId:c.planoId,versaoIdEsperada:c.versaoId,ativacaoRevisaoEsperada:selecao.ativacaoRevisao,identidadesRefeicoes:selecao.refeicoes.map(r=>r.identidadeId)}]};
    const resultados=await disputarPa06(exec=>new ServicoPlanosAlimentares(exec,c.cripto).calcularCombinado(tenantA,c.pacienteId,c.usuario,entrada),()=>executorTenant!.executar(tenantA,m=>m.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[novo.profissionalId,c.pacienteId])),PacienteOrm,'pessimistic_read');
    expect(resultados.map(r=>r.status)).toEqual(['fulfilled','fulfilled']);
    if(resultados[0].status==='fulfilled') expect(resultados[0].value.nutrientes.energiaKcal.total).toBe(100);
    await expect(c.servico.calcularCombinado(tenantA,c.pacienteId,c.usuario,entrada)).rejects.toThrow();
  });

  it('PA06b preserva OFF em edição parcial, reordenação, remoção/reinserção, clone e rejeita writer legado', async () => {
    const c = await prepararCenarioPa06('pa06b-identidade');
    const primeira=c.documento.refeicoes[0];
    const segunda={...primeira,chaveCliente:'segunda',nome:'Segunda refeição sintética',itens:[{...primeira.itens[0],chaveCliente:'item-segundo'}]};
    const salvar = (revisao: number, documento = c.documento) => c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:revisao,documento});
    await salvar(0,{...c.documento,refeicoes:[primeira,segunda]});
    await comoTenant(tenantA);
    const ler = async (versao: string) => (await cliente!.query(`select l.identidade_id,e.ativa,l.refeicao_id
      from plano_alimentar_refeicao_vinculos l join plano_alimentar_refeicao_estados e
      on e.tenant_id=l.tenant_id and e.id=l.identidade_id join plano_alimentar_refeicoes r on r.tenant_id=l.tenant_id and r.id=l.refeicao_id
      where l.tenant_id=$1 and l.versao_id=$2 order by r.ordem`,[tenantA,versao])).rows;
    const inicial = (await ler(c.versaoId))[0];
    await c.servico.alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:false,ativacaoRevisaoEsperada:0},inicial.identidade_id);
    expect(await salvar(1,{...c.documento,objetivos:'',refeicoes:[segunda,primeira]})).toMatchObject({edicaoEstado:'pendente'});
    await salvar(2,{...c.documento,refeicoes:[segunda,primeira]});
    await comoTenant(tenantA);
    const posterior=(await ler(c.versaoId))[1];
    expect(posterior).toMatchObject({identidade_id:inicial.identidade_id,ativa:false});
    expect(posterior.refeicao_id).not.toBe(inicial.refeicao_id);
    await salvar(3,{...c.documento,refeicoes:[segunda]});
    await salvar(4,{...c.documento,refeicoes:[primeira,segunda]});
    await comoTenant(tenantA);
    expect((await ler(c.versaoId))[0]).toMatchObject({identidade_id:inicial.identidade_id,ativa:false});
    await c.servico.revisar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:5});
    const publicado=await c.servico.publicar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:6});
    const hash=publicado.current!.hashConteudo;
    const nova=await c.servico.criarNovaVersao(tenantA,c.pacienteId,c.planoId,c.usuario);
    expect(nova).not.toHaveProperty('identidadesRefeicoesCriptografadas');
    await comoTenant(tenantA);
    expect((await ler(nova.id))[0]).toMatchObject({identidade_id:inicial.identidade_id,ativa:false});
    await expect(cliente!.query("insert into plano_alimentar_refeicoes(tenant_id,versao_id,ordem,nome_criptografado) values($1,$2,10,$3)",[tenantA,nova.id,c.cripto.criptografar('Writer legado sintético')])).rejects.toThrow('Writer legado recusado');
    expect((await c.servico.obterVersao(tenantA,c.pacienteId,c.planoId,1,c.usuario)).hashConteudo).toBe(hash);
    await comoTenant(tenantA);
    const evento=await cliente!.query('select * from plano_alimentar_ativacao_eventos where tenant_id=$1 and plano_id=$2',[tenantA,c.planoId]);
    expect(evento.rows).toHaveLength(2);
    expect(JSON.stringify(evento.rows)).not.toContain('Refeição sintética');
  });

  it('PA06b permite OFF de refeição salva em edição parcial e nega replay após remoção editorial', async () => {
    const c=await prepararCenarioPa06('pa06b-parcial-operacional');
    const parcial={...c.documento,objetivos:''};
    const primeiro=await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:0,documento:parcial});
    expect(primeiro).toMatchObject({edicaoEstado:'pendente'});
    await comoTenant(tenantA);
    const estados=await cliente!.query('select id,ativa from plano_alimentar_refeicao_estados where tenant_id=$1 and plano_id=$2',[tenantA,c.planoId]);
    expect(estados.rows).toHaveLength(1);
    const identidade=estados.rows[0].id;
    expect(primeiro).toMatchObject({ativacaoEdicao:[{chaveCliente:c.documento.refeicoes[0].chaveCliente,identidadeId:identidade,ativa:true}]});
    await c.servico.alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:false,ativacaoRevisaoEsperada:0},identidade);
    await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:1,documento:{...parcial,refeicoes:[]}});
    await expect(c.servico.alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:true,ativacaoRevisaoEsperada:1},identidade)).rejects.toThrow('Refeição vigente');
    const materializado=await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:2,documento:c.documento});
    expect(materializado).toMatchObject({ativacaoEdicao:[{identidadeId:identidade,ativa:false}],edicaoEstado:'materializada'});
    await comoTenant(tenantA);
    expect((await cliente!.query('select id,ativa from plano_alimentar_refeicao_estados where tenant_id=$1 and plano_id=$2',[tenantA,c.planoId])).rows).toEqual([{id:identidade,ativa:false}]);
  });

  it('PA06b serializa ativação concorrente, replay, evento append-only e RLS dos vínculos', async () => {
    const c=await prepararCenarioPa06('pa06b-cas');
    await publicarCenarioPa06(c);
    const resultados=await disputarPa06(
      e=>new ServicoPlanosAlimentares(e,c.cripto).alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:false,ativacaoRevisaoEsperada:1}),
      ()=>c.servico.alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:false,ativacaoRevisaoEsperada:1}),PlanoAlimentarOrm);
    expect(resultados.map(r=>r.status)).toEqual(['fulfilled','rejected']);
    if(resultados[1].status==='rejected') expect(resultados[1].reason.getStatus()).toBe(409);
    await comoTenant(tenantA);
    const eventos=await cliente!.query('select id,revisao,ativo from plano_alimentar_ativacao_eventos where tenant_id=$1 and plano_id=$2 order by revisao',[tenantA,c.planoId]);
    expect(eventos.rows.map(e=>[e.revisao,e.ativo])).toEqual([[1,true],[2,false]]);
    expect((await cliente!.query('update plano_alimentar_ativacao_eventos set ativo=true where id=$1',[eventos.rows[1].id])).rowCount).toBe(0);
    expect((await cliente!.query('delete from plano_alimentar_ativacao_eventos where id=$1',[eventos.rows[1].id])).rowCount).toBe(0);
    const vinculo=(await cliente!.query('select * from plano_alimentar_refeicao_vinculos where tenant_id=$1 and plano_id=$2',[tenantA,c.planoId])).rows[0];
    await comoTenant(tenantB);
    expect((await cliente!.query('select * from plano_alimentar_refeicao_estados where id=$1',[vinculo.identidade_id])).rowCount).toBe(0);
    expect((await cliente!.query('select * from plano_alimentar_refeicao_vinculos where refeicao_id=$1',[vinculo.refeicao_id])).rowCount).toBe(0);
    await expect(cliente!.query('insert into plano_alimentar_refeicao_estados(tenant_id,plano_id) values($1,$2)',[tenantA,c.planoId])).rejects.toMatchObject({code:'42501'});
    await expect(c.servico.alterarAtivacao(tenantB,c.pacienteId,c.planoId,c.usuario,{ativo:true,ativacaoRevisaoEsperada:2})).rejects.toThrow();
  },60000);

  it('PA06b OFF vence publicação posterior; publicação inicial invalida baseline anterior', async () => {
    const c=await prepararCenarioPa06('pa06b-publicacao-off');
    const identidade={rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:0};
    await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,c.planoId,c.usuario,{...identidade,documento:c.documento});
    await c.servico.revisar(tenantA,c.pacienteId,c.planoId,c.usuario,{...identidade,rascunhoRevisaoEsperada:1});
    const resultados=await disputarPa06(
      e=>new ServicoPlanosAlimentares(e,c.cripto).alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:false,ativacaoRevisaoEsperada:0}),
      ()=>c.servico.publicar(tenantA,c.pacienteId,c.planoId,c.usuario,{...identidade,rascunhoRevisaoEsperada:2}),PlanoAlimentarOrm);
    expect(resultados.map(r=>r.status)).toEqual(['fulfilled','fulfilled']);
    expect(await c.servico.obter(tenantA,c.pacienteId,c.planoId,c.usuario)).toMatchObject({ativoParaPaciente:false,ativacaoRevisao:1});
    const d=await prepararCenarioPa06('pa06b-publicacao-baseline');
    await d.servico.salvarEdicaoRascunho(tenantA,d.pacienteId,d.planoId,d.usuario,{rascunhoIdEsperado:d.versaoId,rascunhoRevisaoEsperada:0,documento:d.documento});
    await d.servico.revisar(tenantA,d.pacienteId,d.planoId,d.usuario,{rascunhoIdEsperado:d.versaoId,rascunhoRevisaoEsperada:1});
    const inverso=await disputarPa06(
      e=>new ServicoPlanosAlimentares(e,d.cripto).publicar(tenantA,d.pacienteId,d.planoId,d.usuario,{rascunhoIdEsperado:d.versaoId,rascunhoRevisaoEsperada:2}),
      ()=>d.servico.alterarAtivacao(tenantA,d.pacienteId,d.planoId,d.usuario,{ativo:false,ativacaoRevisaoEsperada:0}));
    expect(inverso.map(r=>r.status)).toEqual(['fulfilled','rejected']);
    if(inverso[1].status==='rejected') expect(inverso[1].reason.getStatus()).toBe(409);
  },60000);

  it('PA06b pagina dois planos ativos, nega OFF/ID conhecido e serializa escolha com retirada', async () => {
    const c=await prepararCenarioPa06('pa06b-portal');
    await publicarCenarioPa06(c);
    const {portal,usuarioPortal}=await vincularPortalPa06(c);
    const outro=await c.servico.criar(tenantA,c.pacienteId,c.usuario,{titulo:'Segundo plano sintético'});
    const idRascunho=outro.draft!.id;
    await c.servico.salvarEdicaoRascunho(tenantA,c.pacienteId,outro.id,c.usuario,{rascunhoIdEsperado:idRascunho,rascunhoRevisaoEsperada:0,documento:c.documento});
    await c.servico.revisar(tenantA,c.pacienteId,outro.id,c.usuario,{rascunhoIdEsperado:idRascunho,rascunhoRevisaoEsperada:1});
    await c.servico.publicar(tenantA,c.pacienteId,outro.id,c.usuario,{rascunhoIdEsperado:idRascunho,rascunhoRevisaoEsperada:2});
    const listaProfissional=await c.servico.listar(tenantA,c.pacienteId,c.usuario);
    expect(listaProfissional.itens).toEqual(expect.arrayContaining([
      expect.objectContaining({id:c.planoId,ativoParaPaciente:true,ativacaoRevisao:1}),
      expect.objectContaining({id:outro.id,ativoParaPaciente:true,ativacaoRevisao:1})
    ]));
    const a=await portal.listarPlanosAlimentares(tenantA,usuarioPortal,{pagina:1,limite:1});
    const b=await portal.listarPlanosAlimentares(tenantA,usuarioPortal,{pagina:2,limite:1});
    expect(a.total).toBe(2);expect(b.total).toBe(2);expect(new Set([...a.itens,...b.itens].map(p=>p.id)).size).toBe(2);
    const detalhe=await portal.obterPlanoAlimentar(tenantA,usuarioPortal,c.planoId);
    const itemId=detalhe.refeicoes[0].itens[0].id;
    await comoTenant(tenantA);
    const estado=(await cliente!.query('select identidade_id from plano_alimentar_refeicao_vinculos where tenant_id=$1 and refeicao_id=$2',[tenantA,detalhe.refeicoes[0].id])).rows[0];
    await c.servico.alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:false,ativacaoRevisaoEsperada:1},estado.identidade_id);
    expect((await portal.obterPlanoAlimentar(tenantA,usuarioPortal,c.planoId)).refeicoes).toHaveLength(0);
    expect((await c.servico.obterApresentacaoPaciente(tenantA,c.pacienteId,c.planoId,1,c.usuario)).refeicoes).toHaveLength(0);
    expect((await c.servico.obter(tenantA,c.pacienteId,c.planoId,c.usuario)).resumoNutricionalVigente).toMatchObject({energiaKcal:0});
    await expect(portal.registrarEscolhaSubstituicao(tenantA,usuarioPortal,itemId,{})).rejects.toThrow('Item de plano');
    await c.servico.alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:true,ativacaoRevisaoEsperada:2},estado.identidade_id);
    const corrida=await disputarPa06(
      e=>new ServicoPlanosAlimentares(e,c.cripto).alterarAtivacao(tenantA,c.pacienteId,c.planoId,c.usuario,{ativo:false,ativacaoRevisaoEsperada:3}),
      ()=>portal.registrarEscolhaSubstituicao(tenantA,usuarioPortal,itemId,{}),PlanoAlimentarOrm);
    expect(corrida.map(r=>r.status)).toEqual(['fulfilled','rejected']);
    if(corrida[1].status==='rejected') expect(corrida[1].reason.getStatus()).toBe(404);
    await expect(portal.obterPlanoAlimentar(tenantA,usuarioPortal,c.planoId)).rejects.toThrow('Plano alimentar');
    expect(await portal.listarPlanosAlimentares(tenantA,usuarioPortal,{pagina:1,limite:10})).toMatchObject({total:1,itens:[{id:outro.id}]});
    const estranho=await prepararCenarioPa06('pa06b-outro-paciente');
    await publicarCenarioPa06(estranho);
    await expect(portal.obterPlanoAlimentar(tenantA,usuarioPortal,estranho.planoId)).rejects.toThrow('Plano alimentar');
    await expect(portal.listarPlanosAlimentares(tenantB,usuarioPortal)).rejects.toThrow('Usuario nao possui');
  },60000);

  it('Ciclo de vida A: ficha DELETED (não arquivada, mesmo responsável) fica fora de planos, factual, equivalências e portal; RETENTION_HELD segue acessível', async () => {
    const c=await prepararCenarioPa06('cv-a-deleted');
    await publicarCenarioPa06(c);
    const {portal,usuarioPortal}=await vincularPortalPa06(c);
    const itemId=(await portal.obterPlanoAlimentar(tenantA,usuarioPortal,c.planoId)).refeicoes[0].itens[0].id;
    const factual=new ServicoRegistrosAnaliseFactual(executorTenant!,c.cripto);
    const fontes=new FontesGruposSubstituicoes(c.cripto);
    const equivalencias=new ServicoEquivalenciasPlano(executorTenant!,c.cripto,fontes,new ServicoGruposSubstituicoes(executorTenant!,c.cripto,fontes));
    const alternativa={chaveCliente:'a-cv-a',descricao:'Alternativa sintética',quantidade:1,unidade:'porção',liberadaParaPaciente:false,preferida:false,nutrientesPor100g:{energiaKcal:40,proteinasG:4,carboidratosG:8,gordurasG:1}};
    // Versão já publicada: no caminho autorizado a prévia passa pelo escopo e para no rascunho (409).
    const pedido={versaoId:c.versaoId,rascunhoRevisaoEsperada:0,documentoEdicao:c.documento,itemChave:'i-sintetico',nutriente:'energiaKcal',alternativas:[alternativa],politica:{passoPorcaoGramas:'1'}};
    const estado=async(status:string)=>{
      await comoTenant(tenantA);
      await cliente!.query(status==='DELETED'?'update pacientes set status_ciclo_vida=$2, deleted_at=now() where id=$1'
        :'update pacientes set status_ciclo_vida=$2 where id=$1',[c.pacienteId,status]);
      expect((await cliente!.query('select arquivado_em, profissional_responsavel_id, usuario_id from pacientes where id=$1',[c.pacienteId])).rows)
        .toEqual([{arquivado_em:null,profissional_responsavel_id:c.profissionalId,usuario_id:usuarioPortal}]);
    };

    // Guarda do prontuário: a ficha segue acessível à equipe e ao portal.
    await estado('RETENTION_HELD');
    await expect(c.servico.listar(tenantA,c.pacienteId,c.usuario)).resolves.toMatchObject({itens:[expect.objectContaining({id:c.planoId})]});
    await expect(c.servico.obter(tenantA,c.pacienteId,c.planoId,c.usuario)).resolves.toMatchObject({id:c.planoId});
    await expect(factual.listar(tenantA,c.pacienteId,c.usuario)).resolves.toMatchObject({total:0});
    await expect(equivalencias.prever(tenantA,c.pacienteId,c.planoId,c.usuario,pedido)).rejects.toThrow('O rascunho mudou');
    await expect(portal.listarPlanosAlimentares(tenantA,usuarioPortal,{pagina:1,limite:10})).resolves.toMatchObject({total:1});
    await expect(portal.obterPlanoAlimentar(tenantA,usuarioPortal,c.planoId)).resolves.toMatchObject({id:c.planoId});
    // O resumo positivo lê famílias de CV-02 (agenda, tarefas, materiais, diário) fora desta fonte runtime; ele fica no teste
    // de unidade. A recusa em DELETED abaixo para na consulta da ficha e roda aqui.

    // Eliminada: nenhum caminho FOOD06 da equipe ou do portal alcança a ficha, e nada muda no banco.
    await estado('DELETED');
    const retrato=async()=>{
      await comoTenant(tenantA);
      const q=async(sql:string)=>(await cliente!.query(sql,[tenantA,c.pacienteId])).rows;
      return {
        planos:await q('select id, ativo_para_paciente, versao_publicada_atual_id, arquivado_em from planos_alimentares where tenant_id=$1 and paciente_id=$2 order by id'),
        versoes:await q(`select v.id, v.rascunho_revisao, v.publicada_em, v.descartada_em from plano_alimentar_versoes v
          join planos_alimentares p on p.tenant_id=v.tenant_id and p.id=v.plano_id where v.tenant_id=$1 and p.paciente_id=$2 order by v.id`),
        escolhas:await q(`select count(*)::int as total from plano_alimentar_escolhas_paciente e join plano_alimentar_versoes v
          on v.tenant_id=e.tenant_id and v.id=e.versao_id join planos_alimentares p on p.tenant_id=v.tenant_id and p.id=v.plano_id
          where e.tenant_id=$1 and p.paciente_id=$2`),
        factuais:await q('select count(*)::int as total from registros_analises_factuais where tenant_id=$1 and paciente_id=$2'),
        auditoria:await q('select count(*)::int as total from user_action_logs where tenant_id=$1 and $2::uuid is not null')
      };
    };
    const antes=await retrato();
    await expect(c.servico.listar(tenantA,c.pacienteId,c.usuario)).rejects.toThrow('Paciente nao encontrado');
    await expect(c.servico.obter(tenantA,c.pacienteId,c.planoId,c.usuario)).rejects.toThrow('Paciente nao encontrado');
    await expect(c.servico.obterApresentacaoPaciente(tenantA,c.pacienteId,c.planoId,1,c.usuario)).rejects.toThrow('Paciente nao encontrado');
    await expect(c.servico.criar(tenantA,c.pacienteId,c.usuario,{titulo:'Plano sintético recusado'})).rejects.toThrow('Paciente nao encontrado');
    await expect(factual.listar(tenantA,c.pacienteId,c.usuario)).rejects.toThrow('Paciente indisponível');
    await expect(factual.historico(tenantA,c.pacienteId,c.usuario)).rejects.toThrow('Paciente indisponível');
    await expect(equivalencias.prever(tenantA,c.pacienteId,c.planoId,c.usuario,pedido)).rejects.toThrow('Paciente não encontrado');
    await expect(portal.listarPlanosAlimentares(tenantA,usuarioPortal,{pagina:1,limite:10})).rejects.toThrow('Usuario nao possui');
    await expect(portal.obterPlanoAlimentar(tenantA,usuarioPortal,c.planoId)).rejects.toThrow('Usuario nao possui');
    await expect(portal.registrarEscolhaSubstituicao(tenantA,usuarioPortal,itemId,{})).rejects.toThrow('Usuario nao possui');
    await expect(portal.obterResumoPortal(tenantA,usuarioPortal)).rejects.toThrow('Usuario nao possui');
    expect(await retrato()).toEqual(antes);
  },120000);

  it('Ciclo de vida B: ficha DELETION_PENDING mantém leituras da equipe e do portal e nega escrita clínica (409) sem tocar o banco', async () => {
    const c=await prepararCenarioPa06('cv-b-pending');
    await publicarCenarioPa06(c);
    const {portal,usuarioPortal}=await vincularPortalPa06(c);
    const itemId=(await portal.obterPlanoAlimentar(tenantA,usuarioPortal,c.planoId)).refeicoes[0].itens[0].id;
    const factual=new ServicoRegistrosAnaliseFactual(executorTenant!,c.cripto);
    const concessoes=new ServicoConcessoesPermissao(executorTenant!);
    const registro=new ServicoRegistroPendenciaRestricao(executorTenant!,c.cripto);
    const leitura=new ServicoLeituraRestricao(executorTenant!,c.cripto,concessoes);
    const portalRestricoes=new ServicoPortalRestricoes(executorTenant!,c.cripto);
    const paciente:UsuarioAutenticado={tenantId:tenantA,usuarioId:usuarioPortal,papel:'Patient',emailHash:'',permissoes:[]};
    await comoTenant(tenantA);
    await cliente!.query(`insert into concessoes_permissao_usuario (tenant_id, usuario_id, permissao, concedida_por, motivo)
      values ($1, $2, 'restricoes.confirmar', $2, 'habilitacao_administrativa')`,[tenantA,c.usuario.usuarioId]);
    const conteudo={schemaVersao:1,natureza:'clinica',subtipoClinico:'alergia_alimentar',alvo:{tipo:'nao_catalogado'},alvoDeclarado:'Item sintético'};
    const pendencia=(u:UsuarioAutenticado)=>registro.registrar(u,c.pacienteId,{chaveCriacao:randomUUID(),conteudo}) as Promise<{id:string}>;
    const existente=await pendencia(c.usuario);
    // Representante cadastrado com a ficha ativa: em DELETION_PENDING ele pode ser revogado, mas ninguém novo entra.
    const vinculos=new ServicoVinculosRepresentacao(executorTenant!,c.cripto,protecaoSemCota);
    const novaContaPatient=async(rotulo:string)=>{ await comoTenant(tenantA); return (await cliente!.query<{id:string}>(`insert into usuarios
      (tenant_id, email_hash, email_criptografado, senha_hash, role) values ($1, $2, $3, 'prova-rls-senha', 'Patient') returning id`,
      [tenantA,`prova-cvb-${rotulo}-${randomUUID()}`,c.cripto.criptografar(`cvb-${rotulo}-${randomUUID()}@example.test`)])).rows[0].id; };
    const vinculoAtivo=await vinculos.registrar(c.usuario,c.pacienteId,await novaContaPatient('rep'),'presencial');

    // Estado intermediário da eliminação: não arquivada, mesmo responsável, sem deleted_at.
    await comoTenant(tenantA);
    await cliente!.query("update pacientes set status_ciclo_vida='DELETION_PENDING' where id=$1",[c.pacienteId]);
    expect((await cliente!.query('select arquivado_em, deleted_at, profissional_responsavel_id, usuario_id from pacientes where id=$1',[c.pacienteId])).rows)
      .toEqual([{arquivado_em:null,deleted_at:null,profissional_responsavel_id:c.profissionalId,usuario_id:usuarioPortal}]);

    // Decisão do proprietário (2026-12-08): a equipe e o portal continuam lendo.
    await expect(c.servico.listar(tenantA,c.pacienteId,c.usuario)).resolves.toMatchObject({itens:[expect.objectContaining({id:c.planoId})]});
    await expect(c.servico.obter(tenantA,c.pacienteId,c.planoId,c.usuario)).resolves.toMatchObject({id:c.planoId});
    await expect(factual.listar(tenantA,c.pacienteId,c.usuario)).resolves.toMatchObject({total:0});
    await expect(leitura.consultar(c.usuario,c.pacienteId,existente.id)).resolves.toMatchObject({id:existente.id});
    await expect(portal.listarPlanosAlimentares(tenantA,usuarioPortal,{pagina:1,limite:10})).resolves.toMatchObject({total:1});
    await expect(portal.obterPlanoAlimentar(tenantA,usuarioPortal,c.planoId)).resolves.toMatchObject({id:c.planoId});
    await expect(portalRestricoes.resumo(paciente,c.pacienteId)).resolves.toBeDefined();

    // Novas escritas clínicas: 409, antes de qualquer gravação.
    const retrato=async()=>{
      await comoTenant(tenantA);
      const q=async(sql:string)=>(await cliente!.query(sql,[tenantA,c.pacienteId])).rows;
      return {
        planos:await q('select id, ativo_para_paciente, versao_publicada_atual_id, arquivado_em from planos_alimentares where tenant_id=$1 and paciente_id=$2 order by id'),
        versoes:await q(`select v.id, v.rascunho_revisao, v.publicada_em, v.descartada_em from plano_alimentar_versoes v
          join planos_alimentares p on p.tenant_id=v.tenant_id and p.id=v.plano_id where v.tenant_id=$1 and p.paciente_id=$2 order by v.id`),
        escolhas:await q(`select count(*)::int as total from plano_alimentar_escolhas_paciente e join plano_alimentar_versoes v
          on v.tenant_id=e.tenant_id and v.id=e.versao_id join planos_alimentares p on p.tenant_id=v.tenant_id and p.id=v.plano_id
          where e.tenant_id=$1 and p.paciente_id=$2`),
        factuais:await q('select count(*)::int as total from registros_analises_factuais where tenant_id=$1 and paciente_id=$2'),
        restricoes:await q('select id, revisao, estado, confirmacao from restricoes_pacientes where tenant_id=$1 and paciente_id=$2 order by id'),
        solicitacoes:await q('select id, estado, revisao from solicitacoes_restricoes_pacientes where tenant_id=$1 and paciente_id=$2 order by id'),
        vinculos:await q('select id, revogado_em from vinculos_representacao_paciente where tenant_id=$1 and paciente_id=$2 order by id'),
        auditoria:await q('select count(*)::int as total from user_action_logs where tenant_id=$1 and $2::uuid is not null'),
        ficha:await q('select status_ciclo_vida, deleted_at from pacientes where tenant_id=$1 and id=$2')
      };
    };
    const antes=await retrato();
    const carregar=jest.fn();
    const origem={planoId:c.planoId,versaoId:c.versaoId,numero:1,status:'publicada' as const};
    await expect(c.servico.criar(tenantA,c.pacienteId,c.usuario,{titulo:'Plano sintético recusado'})).rejects.toMatchObject({status:409});
    await expect(c.servico.arquivar(tenantA,c.pacienteId,c.planoId,c.usuario)).rejects.toMatchObject({status:409});
    await expect(factual.registrar(tenantA,c.pacienteId,c.usuario,{chaveIdempotencia:randomUUID(),origem},carregar)).rejects.toMatchObject({status:409});
    expect(carregar).not.toHaveBeenCalled();
    await expect(pendencia(c.usuario)).rejects.toMatchObject({status:409});
    await expect(pendencia(paciente)).rejects.toMatchObject({status:409});
    await expect(portal.registrarEscolhaSubstituicao(tenantA,usuarioPortal,itemId,{})).rejects.toMatchObject({status:409});
    // Revisão Codex R4-682-02: escritores de alto impacto (publicação e nova versão) e pedidos do portal de restrições.
    await expect(c.servico.publicar(tenantA,c.pacienteId,c.planoId,c.usuario,{rascunhoIdEsperado:c.versaoId,rascunhoRevisaoEsperada:0})).rejects.toMatchObject({status:409});
    await expect(c.servico.criarNovaVersao(tenantA,c.pacienteId,c.planoId,c.usuario)).rejects.toMatchObject({status:409});
    await expect(portalRestricoes.criarPedido(paciente,c.pacienteId,{chaveCriacao:randomUUID(),tipo:'correcao',restricaoId:existente.id,
      itens:[{item:'i1',texto:'Texto sintético'}]})).rejects.toMatchObject({status:409});
    await expect(portalRestricoes.cancelarPedido(paciente,c.pacienteId,randomUUID())).rejects.toMatchObject({status:409});
    // R4-682-01: conta Patient sem titularidade nem vínculo recebe o mesmo 403 de sempre; o 409 só aparece depois do vínculo.
    const alheiaId=await novaContaPatient('alheia');
    const alheia:UsuarioAutenticado={...paciente,usuarioId:alheiaId};
    await expect(pendencia(alheia)).rejects.toMatchObject({status:403});
    await expect(portalRestricoes.cancelarPedido(alheia,c.pacienteId,randomUUID())).rejects.toMatchObject({status:403});
    await expect(portalRestricoes.resumo(alheia,c.pacienteId)).rejects.toMatchObject({status:403});
    // Decisão do proprietário (2026-12-09): nenhum representante novo; a lista segue legível.
    await expect(vinculos.registrar(c.usuario,c.pacienteId,await novaContaPatient('rep-novo'),'presencial')).rejects.toMatchObject({status:409});
    await expect(vinculos.listar(c.usuario,c.pacienteId)).resolves.toEqual([expect.objectContaining({id:vinculoAtivo.id})]);
    expect(await retrato()).toEqual(antes);
    // Revogar reduz o acesso e continua permitido na ficha em eliminação.
    await expect(vinculos.revogar(c.usuario,c.pacienteId,vinculoAtivo.id)).resolves.toEqual({id:vinculoAtivo.id,revogado:true});
    await comoTenant(tenantA);
    expect((await cliente!.query('select revogado_em is not null as revogado from vinculos_representacao_paciente where id=$1',[vinculoAtivo.id])).rows).toEqual([{revogado:true}]);
  },120000);

  it('CV-02a: escopo comum da ficha — DELETION_PENDING lê e lista, nega toda escrita (409) sem tocar o banco; DELETED some (404)', async () => {
    const c=await prepararCenarioPa06('cv-02a');
    const gestacoes=new ServicoGestacoesPaciente(executorTenant!,c.cripto);
    const pacientes=new ServicoPacientes(executorTenant!,c.cripto,{} as ServicoPortalCliente,gestacoes);
    const u:UsuarioAutenticado={...c.usuario,permissoes:['pacientes.ler','pacientes.gerenciar']};
    // R4-684-03: o nome da fixture representativa não é cifrado; a leitura real decifra.
    await comoTenant(tenantA);
    await cliente!.query('update pacientes set nome_criptografado=$2 where id=$1',[c.pacienteId,c.cripto.criptografar('Paciente sintético CV-02a')]);

    // Serialização com a eliminação: a escrita espera o FOR UPDATE da transação concorrente e, quando
    // ela confirma DELETION_PENDING, recusa com 409 sem gravar.
    const evolucao={titulo:'Sintético',conteudo:'Evolução sintética recusada'} as never;
    // R4-684-08: a prova exige que a sessão da escrita esteja bloqueada especificamente pelo PID desta
    // transação (pg_blocking_pids), com espera limitada; se algo falhar, a transação é desfeita no finally
    // e a escrita pendente é aguardada depois de liberar o lock.
    await cliente!.query('begin');
    let transacaoAberta=true;
    let escritaEmEspera:Promise<unknown>|undefined;
    try{
      await cliente!.query("select set_config('app.tenant_id',$1,true)",[tenantA]);
      const pidBloqueador=(await cliente!.query<{pid:number}>('select pg_backend_pid() as pid')).rows[0].pid;
      await cliente!.query('select id from pacientes where id=$1 for update',[c.pacienteId]);
      // R4-684-08: os PIDs vêm das transações da própria escrita, não de qualquer sessão em espera.
      const pidsEscrita:number[]=[];
      const executorObservado={executar:<T>(t:string,fn:(g:EntityManager)=>Promise<T>)=>
        executorTenant!.executar(t,async g=>{pidsEscrita.push((await g.query('select pg_backend_pid()::int as pid'))[0].pid as number);return fn(g);})};
      const pacientesObservado=new ServicoPacientes(executorObservado as ExecutorTenant,c.cripto,{} as ServicoPortalCliente,gestacoes);
      escritaEmEspera=pacientesObservado.criarEvolucaoClinica(tenantA,c.pacienteId,u.usuarioId,evolucao,u).then(()=>'gravou',(e:{status?:number})=>e.status);
      let pidEscrita:number|undefined;
      for(let i=0;i<100&&pidEscrita===undefined;i+=1){
        pidEscrita=(await cliente!.query<{pid:number}>(
          'select p.pid from unnest($2::int[]) as p(pid) where $1::int = any(pg_blocking_pids(p.pid))',
          [pidBloqueador,pidsEscrita]
        )).rows[0]?.pid;
        if(pidEscrita===undefined) await new Promise(r=>setTimeout(r,50));
      }
      expect(pidEscrita).toEqual(expect.any(Number));
      expect(pidEscrita).not.toBe(pidBloqueador);
      await cliente!.query("update pacientes set status_ciclo_vida='DELETION_PENDING' where id=$1",[c.pacienteId]);
      await cliente!.query('commit');
      transacaoAberta=false;
    } finally {
      if(transacaoAberta) await cliente!.query('rollback');
      if(transacaoAberta&&escritaEmEspera) await escritaEmEspera.catch(()=>undefined);
    }
    await expect(escritaEmEspera).resolves.toBe(409);
    await comoTenant(tenantA);
    expect((await cliente!.query('select count(*)::int as total from evolucoes_clinicas where tenant_id=$1 and paciente_id=$2',[tenantA,c.pacienteId])).rows).toEqual([{total:0}]);

    // Outro profissional do mesmo tenant: o 404 de carteira vem antes do 409 de ciclo de vida.
    const outro=await prepararDadosRepresentativos(tenantA,'cv-02a-outro');
    const alheio:UsuarioAutenticado={tenantId:tenantA,usuarioId:outro.usuarioId,papel:'Professional',permissoes:['pacientes.ler','pacientes.gerenciar'],emailHash:'sintetico-cv02a'};
    await expect(pacientes.obterPorId(tenantA,c.pacienteId,alheio)).rejects.toMatchObject({status:404});
    await expect(pacientes.criarEvolucaoClinica(tenantA,c.pacienteId,alheio.usuarioId,evolucao,alheio)).rejects.toMatchObject({status:404});
    await expect(pacientes.arquivar(tenantA,c.pacienteId,alheio)).rejects.toMatchObject({status:404});

    // Decisão do proprietário (2026-12-10): leitura e listagem continuam.
    await expect(pacientes.obterPorId(tenantA,c.pacienteId,u)).resolves.toMatchObject({id:c.pacienteId});
    expect((await pacientes.listar(tenantA,u,1,100)).itens.map(p=>p.id)).toContain(c.pacienteId);
    await expect(pacientes.listarEvolucoesClinicas(tenantA,c.pacienteId,u)).resolves.toBeDefined();
    await expect(pacientes.listarTarefasAcompanhamento(tenantA,c.pacienteId,u)).resolves.toBeDefined();
    await expect(gestacoes.listar(tenantA,c.pacienteId,u)).resolves.toBeDefined();

    const retrato=async()=>{
      await comoTenant(tenantA);
      const q=async(sql:string)=>(await cliente!.query(sql,[tenantA,c.pacienteId])).rows;
      return {
        ficha:await q('select status_ciclo_vida, arquivado_em, nome_criptografado, atualizado_em from pacientes where tenant_id=$1 and id=$2'),
        evolucoes:await q('select count(*)::int as total from evolucoes_clinicas where tenant_id=$1 and paciente_id=$2'),
        tarefas:await q('select count(*)::int as total from acompanhamento_tarefas where tenant_id=$1 and paciente_id=$2'),
        avaliacoes:await q('select id, excluida_em from avaliacoes_antropometricas where tenant_id=$1 and paciente_id=$2 order by id'),
        gestacoes:await q('select count(*)::int as total from gestacoes_pacientes where tenant_id=$1 and paciente_id=$2'),
        prioridade:await q('select count(*)::int as total from prioridades_acompanhamento_historico where tenant_id=$1 and paciente_id=$2')
      };
    };
    const antes=await retrato();
    const conflito={status:409};
    await expect(pacientes.atualizar(tenantA,c.pacienteId,{nome:'Nome sintético recusado'} as never,u)).rejects.toMatchObject(conflito);
    await expect(pacientes.criarEvolucaoClinica(tenantA,c.pacienteId,u.usuarioId,{titulo:'Sintético',conteudo:'Evolução sintética recusada'} as never,u)).rejects.toMatchObject(conflito);
    await expect(pacientes.criarTarefaAcompanhamento(tenantA,c.pacienteId,c.profissionalId,{titulo:'Tarefa sintética'} as never,u)).rejects.toMatchObject(conflito);
    await expect(pacientes.registrarAvaliacaoAntropometrica(tenantA,c.pacienteId,u.usuarioId,{chaveCriacao:randomUUID(),avaliadaEm:'2026-10-10',pesoKg:70,alturaCm:170} as never,u)).rejects.toMatchObject(conflito);
    await expect(pacientes.arquivar(tenantA,c.pacienteId,u)).rejects.toMatchObject(conflito);
    await expect(gestacoes.criar(tenantA,c.pacienteId,u,{confirmar:true,chaveCriacao:randomUUID(),referencia:{pesoKg:60,alturaCm:160,origem:'peso_habitual_informado',pesoHabitualAnteriorConfirmado:true}} as never)).rejects.toMatchObject(conflito);
    expect(await retrato()).toEqual(antes);

    // DELETED: nenhuma finalidade alcança a ficha; mesmo 404 de ficha inexistente, e some da lista.
    await comoTenant(tenantA);
    await cliente!.query("update pacientes set status_ciclo_vida='DELETED' where id=$1",[c.pacienteId]);
    await expect(pacientes.obterPorId(tenantA,c.pacienteId,u)).rejects.toMatchObject({status:404});
    await expect(pacientes.listarEvolucoesClinicas(tenantA,c.pacienteId,u)).rejects.toMatchObject({status:404});
    await expect(gestacoes.listar(tenantA,c.pacienteId,u)).rejects.toMatchObject({status:404});
    await expect(pacientes.criarEvolucaoClinica(tenantA,c.pacienteId,u.usuarioId,{titulo:'Sintético',conteudo:'Evolução sintética recusada'} as never,u)).rejects.toMatchObject({status:404});
    expect((await pacientes.listar(tenantA,u,1,100)).itens.map(p=>p.id)).not.toContain(c.pacienteId);
  },120000);

  it('CV-02b: prontuário clínico (documentos, exames, condutas, fotos, consentimento) — DELETION_PENDING lê e nega escrita (409) sem tocar o banco; DELETED some (404)', async () => {
    const c=await prepararCenarioPa06('cv-02b');
    const u:UsuarioAutenticado={...c.usuario,permissoes:['pacientes.ler','pacientes.gerenciar']};
    const portal={
      obterConfiguracoes:async()=>({timezone:'America/Sao_Paulo',marca:{nomeExibido:'Clinica sintetica'}}),
      obterPerfilEmpresa:async()=>({documento:'',nomeLegal:'Clinica',nomeFantasia:'Clinica',endereco:{cidade:'Cidade',logradouro:'',numero:'',bairro:'',uf:'',cep:''}}),
      obterModelosDocumento:async()=>({tenantId:tenantA,modelos:[]})
    };
    const servicos=(executor:ExecutorTenant=executorTenant!)=>({
      documentos:new ServicoDocumentosClinicos(executor,c.cripto,portal as never,{} as never),
      exames:new ServicoExamesLaboratoriais(executor,c.cripto),
      condutas:new ServicoCondutasTerapeuticas(executor,c.cripto),
      fotos:new ServicoEvolucoesFotograficas(executor,c.cripto,{} as never,{} as never),
      consentimentos:new ServicoConsentimentosEvolucaoFotografica(executor,c.cripto)
    });
    const s=servicos();
    const coleta={coletadaEm:'2026-10-01',marcadores:[]} as never;
    const conduta={tipo:'orientacao',titulo:'Conduta sintética',conteudo:'Conteúdo sintético'} as never;
    // Consentimento ativo criado antes da eliminação: a revogação (protetiva) continua permitida depois.
    const consentimento=await s.consentimentos.registrar(tenantA,c.pacienteId,{versao:'foto-v1',retencaoAte:'2099-01-01'} as never,u);
    // R4-688-05: segundo consentimento ativo, só para provar que a revogação depois de DELETED é negada pela ficha.
    const consentimentoAposEliminacao=await s.consentimentos.registrar(tenantA,c.pacienteId,{versao:'foto-v1b',retencaoAte:'2099-01-01'} as never,u);

    // Serialização com a eliminação (mesma prova por PID da CV-02a): exames.criar espera o FOR UPDATE e,
    // quando a transação concorrente confirma DELETION_PENDING, recusa com 409 sem gravar.
    await cliente!.query('begin');
    let transacaoAberta=true;
    let escritaEmEspera:Promise<unknown>|undefined;
    try{
      await cliente!.query("select set_config('app.tenant_id',$1,true)",[tenantA]);
      const pidBloqueador=(await cliente!.query<{pid:number}>('select pg_backend_pid() as pid')).rows[0].pid;
      await cliente!.query('select id from pacientes where id=$1 for update',[c.pacienteId]);
      const pidsEscrita:number[]=[];
      const executorObservado={executar:<T>(t:string,fn:(g:EntityManager)=>Promise<T>)=>
        executorTenant!.executar(t,async g=>{pidsEscrita.push((await g.query('select pg_backend_pid()::int as pid'))[0].pid as number);return fn(g);})};
      escritaEmEspera=servicos(executorObservado as ExecutorTenant).exames.criar(tenantA,c.pacienteId,coleta,u).then(()=>'gravou',(e:{status?:number})=>e.status);
      let pidEscrita:number|undefined;
      for(let i=0;i<100&&pidEscrita===undefined;i+=1){
        pidEscrita=(await cliente!.query<{pid:number}>(
          'select p.pid from unnest($2::int[]) as p(pid) where $1::int = any(pg_blocking_pids(p.pid))',
          [pidBloqueador,pidsEscrita]
        )).rows[0]?.pid;
        if(pidEscrita===undefined) await new Promise(r=>setTimeout(r,50));
      }
      expect(pidEscrita).toEqual(expect.any(Number));
      expect(pidEscrita).not.toBe(pidBloqueador);
      await cliente!.query("update pacientes set status_ciclo_vida='DELETION_PENDING' where id=$1",[c.pacienteId]);
      await cliente!.query('commit');
      transacaoAberta=false;
    } finally {
      if(transacaoAberta) await cliente!.query('rollback');
      if(transacaoAberta&&escritaEmEspera) await escritaEmEspera.catch(()=>undefined);
    }
    await expect(escritaEmEspera).resolves.toBe(409);

    // Outro profissional do mesmo tenant: o 404 de carteira vem antes do 409 de ciclo de vida.
    const outro=await prepararDadosRepresentativos(tenantA,'cv-02b-outro');
    const alheio:UsuarioAutenticado={tenantId:tenantA,usuarioId:outro.usuarioId,papel:'Professional',permissoes:['pacientes.ler','pacientes.gerenciar'],emailHash:'sintetico-cv02b'};
    await expect(s.exames.criar(tenantA,c.pacienteId,coleta,alheio)).rejects.toMatchObject({status:404});
    await expect(s.condutas.listar(tenantA,c.pacienteId,alheio)).rejects.toMatchObject({status:404});

    // Leitura continua em DELETION_PENDING.
    await expect(s.documentos.listar(tenantA,c.pacienteId,u)).resolves.toBeDefined();
    await expect(s.exames.listar(tenantA,c.pacienteId,u)).resolves.toBeDefined();
    await expect(s.condutas.listar(tenantA,c.pacienteId,u)).resolves.toBeDefined();
    await expect(s.fotos.listar(tenantA,c.pacienteId,u)).resolves.toBeDefined();
    await expect(s.consentimentos.listar(tenantA,c.pacienteId,u)).resolves.toHaveLength(2);

    const retrato=async()=>{
      await comoTenant(tenantA);
      const q=async(sql:string)=>(await cliente!.query(sql,[tenantA,c.pacienteId])).rows;
      return {
        ficha:await q('select status_ciclo_vida, arquivado_em, atualizado_em from pacientes where tenant_id=$1 and id=$2'),
        coletas:await q('select count(*)::int as total from coletas_exames_laboratoriais where tenant_id=$1 and paciente_id=$2'),
        condutas:await q('select count(*)::int as total from condutas_terapeuticas where tenant_id=$1 and paciente_id=$2'),
        consentimentos:await q('select count(*)::int as total from consentimentos_evolucao_fotografica where tenant_id=$1 and paciente_id=$2'),
        fotos:await q('select count(*)::int as total from evolucoes_fotograficas where tenant_id=$1 and paciente_id=$2'),
        documentos:await q('select count(*)::int as total from documentos_emitidos where tenant_id=$1 and paciente_id=$2')
      };
    };
    const antes=await retrato();
    const conflito={status:409};
    await expect(s.documentos.emitir(tenantA,c.pacienteId,u,{tipo:'declaracao_comparecimento'} as never)).rejects.toMatchObject(conflito);
    await expect(s.exames.criar(tenantA,c.pacienteId,coleta,u)).rejects.toMatchObject(conflito);
    await expect(s.condutas.criar(tenantA,c.pacienteId,u,conduta)).rejects.toMatchObject(conflito);
    await expect(s.consentimentos.registrar(tenantA,c.pacienteId,{versao:'foto-v2',retencaoAte:'2099-01-01'} as never,u)).rejects.toMatchObject(conflito);
    await expect(s.fotos.solicitarUpload(tenantA,c.pacienteId,{consentimentoId:consentimento.id,protocolo:'frente',capturadaEm:'2026-10-01',mimeType:'image/jpeg',tamanhoBytes:10,nomeArquivo:'sintetico.jpg'} as never,u)).rejects.toMatchObject(conflito);
    expect(await retrato()).toEqual(antes);

    // Revogar consentimento reduz o tratamento e segue permitido (como revogar vínculo, CV-B).
    await expect(s.consentimentos.revogar(tenantA,c.pacienteId,consentimento.id,u)).resolves.toMatchObject({ativo:false});

    // DELETED: nenhuma finalidade alcança a ficha; mesmo 404 de ficha inexistente.
    await comoTenant(tenantA);
    await cliente!.query("update pacientes set status_ciclo_vida='DELETED' where id=$1",[c.pacienteId]);
    await expect(s.documentos.listar(tenantA,c.pacienteId,u)).rejects.toMatchObject({status:404});
    await expect(s.exames.listar(tenantA,c.pacienteId,u)).rejects.toMatchObject({status:404});
    await expect(s.condutas.listar(tenantA,c.pacienteId,u)).rejects.toMatchObject({status:404});
    await expect(s.fotos.listar(tenantA,c.pacienteId,u)).rejects.toMatchObject({status:404});
    await expect(s.consentimentos.listar(tenantA,c.pacienteId,u)).rejects.toMatchObject({status:404});
    await expect(s.consentimentos.revogar(tenantA,c.pacienteId,consentimentoAposEliminacao.id,u)).rejects.toThrow('Paciente nao encontrado.');
    await comoTenant(tenantA);
    expect((await cliente!.query('select revogado_em from consentimentos_evolucao_fotografica where tenant_id=$1 and id=$2',[tenantA,consentimentoAposEliminacao.id])).rows)
      .toEqual([{revogado_em:null}]);
    await expect(s.exames.criar(tenantA,c.pacienteId,coleta,u)).rejects.toMatchObject({status:404});
  },120000);

  it('PA06 apaga observação removida na edição e não a restaura ao publicar', async () => {
    const c = await prepararCenarioPa06('pa06-limpeza-observacao');
    const identidade = { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 0 };
    expect(await c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, documento: c.documento })).toMatchObject({ edicaoEstado: 'materializada' });
    await c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 1, documento: { ...c.documento, observacoes: '' } });
    expect(await c.servico.obterRascunho(tenantA, c.pacienteId, c.planoId, c.usuario)).toMatchObject({ observacoes: undefined, edicaoEstado: 'materializada', rascunhoRevisao: 2 });
    await comoTenant(tenantA);
    const q = await cliente!.query('select observacoes_criptografadas from plano_alimentar_versoes where id=$1', [c.versaoId]);
    expect(q.rows[0].observacoes_criptografadas).toBeNull();
    await c.servico.revisar(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 2 });
    await c.servico.publicar(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 3 });
    const preview = await c.servico.obterApresentacaoPaciente(tenantA, c.pacienteId, c.planoId, 1, c.usuario);
    expect(JSON.stringify(preview)).not.toMatch(/documentoEdicao|Observação inicial/);
  });

  it('PA06 serializa saves editoriais concorrentes, rejeita replay e protege edição parcial sob RLS', async () => {
    const c = await prepararCenarioPa06('pa06-concorrencia');
    const identidade = { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 0 };
    const parcial = { ...c.documento, avaliacaoAntropometricaId: '', objetivos: '', refeicoes: [{ ...c.documento.refeicoes[0], itens: [{ ...c.documento.refeicoes[0].itens[0], quantidade: '' }] }] };
    const resultados = await disputarPa06(
      executor => new ServicoPlanosAlimentares(executor, c.cripto).salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, documento: parcial }),
      () => c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, documento: { ...parcial, observacoes: 'Concorrente sintético' } })
    );
    expect(resultados.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const falha = resultados.find(r => r.status === 'rejected') as PromiseRejectedResult;
    expect(falha.reason.getStatus()).toBe(409);
    const atual = await c.servico.obterRascunho(tenantA, c.pacienteId, c.planoId, c.usuario);
    expect(atual).toMatchObject({ rascunhoRevisao: 1, edicaoEstado: 'pendente', refeicoes: [] });
    expect(atual.documentoEdicao?.refeicoes[0].itens[0].quantidade).toBe('');
    await expect(c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, documento: parcial })).rejects.toThrow('alterad');
    await expect(c.servico.revisar(tenantA, c.pacienteId, c.planoId, c.usuario)).rejects.toThrow();
    await expect(c.servico.publicar(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 1 })).rejects.toThrow();
    await comoTenant(tenantA);
    const linha = await cliente!.query('select edicao_snapshot_criptografado, edicao_protegida from plano_alimentar_versoes where id=$1', [c.versaoId]);
    expect(linha.rows[0].edicao_protegida).toBe(true);
    expect(linha.rows[0].edicao_snapshot_criptografado.toString()).not.toContain('Concorrente');
    expect(JSON.parse(c.cripto.descriptografar(linha.rows[0].edicao_snapshot_criptografado))).toEqual(atual.documentoEdicao);
    await expect(cliente!.query('update plano_alimentar_versoes set rascunho_revisao=-1 where id=$1', [c.versaoId])).rejects.toThrow();
    await comoTenant(tenantB);
    expect((await cliente!.query('select id from plano_alimentar_versoes where id=$1', [c.versaoId])).rowCount).toBe(0);
    expect((await cliente!.query('update plano_alimentar_versoes set edicao_protegida=false where id=$1', [c.versaoId])).rowCount).toBe(0);
    await expect(c.servico.obterRascunho(tenantB, c.pacienteId, c.planoId, { ...c.usuario, tenantId: tenantB })).rejects.toThrow();
    await comoTenant(tenantA);
    const outro = await prepararDadosRepresentativos(tenantA, 'pa06-carteira');
    await expect(c.servico.obterRascunho(tenantA, c.pacienteId, c.planoId, { ...c.usuario, usuarioId: outro.usuarioId })).rejects.toThrow();
    await expect(c.servico.salvarEdicaoRascunho(tenantA, outro.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 1, documento: parcial })).rejects.toThrow();
    await cliente!.query('update pacientes set profissional_responsavel_id=$1 where id=$2', [outro.profissionalId, c.pacienteId]);
    await expect(c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 1, documento: parcial })).rejects.toThrow();
  }, 60000);

  it('PA06 legado avança revisão e não pode escrever após adesão protegida', async () => {
    const c = await prepararCenarioPa06('pa06-legado');
    const legado = converterEdicaoParaRascunho(c.documento, { id: c.versaoId });
    delete legado.rascunhoIdEsperado; delete legado.rascunhoRevisaoEsperada;
    expect(await c.servico.atualizarRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, legado)).toMatchObject({ rascunhoRevisao: 1 });
    await expect(c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 0, documento: c.documento })).rejects.toThrow();
    await c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 1, documento: c.documento });
    await expect(c.servico.atualizarRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...legado, objetivos: 'Não sobrescrever' })).rejects.toThrow();
    expect(await c.servico.obterRascunho(tenantA, c.pacienteId, c.planoId, c.usuario)).toMatchObject({ rascunhoRevisao: 2, edicaoEstado: 'materializada', objetivos: 'Objetivo sintético' });
  });

  it('PA06 corrupção, cliente legado, permissão revogada e arquivamento falham sem sobrescrever edição', async () => {
    const c = await prepararCenarioPa06('pa06-negativos');
    const identidade = { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 0 };
    await c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, documento: c.documento });
    await expect(c.servico.revisar(tenantA, c.pacienteId, c.planoId, c.usuario)).rejects.toThrow();
    await expect(c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, { ...c.usuario, permissoes: ['planos_alimentares.ler'] }, { ...identidade, rascunhoRevisaoEsperada: 1, documento: c.documento })).rejects.toThrow();
    await comoTenant(tenantA);
    await cliente!.query('update plano_alimentar_versoes set edicao_snapshot_criptografado=$1 where id=$2', [Buffer.from('cipher-invalido-sintetico'), c.versaoId]);
    expect(await c.servico.obterRascunho(tenantA, c.pacienteId, c.planoId, c.usuario)).toMatchObject({ edicaoEstado: 'indisponivel', rascunhoRevisao: 1, refeicoes: [], totais: undefined });
    await expect(c.servico.obterApresentacaoPaciente(tenantA, c.pacienteId, c.planoId, 1, c.usuario)).rejects.toThrow();
    await expect(c.servico.revisar(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 1 })).rejects.toThrow();
    await c.servico.arquivar(tenantA, c.pacienteId, c.planoId, c.usuario);
    await expect(c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 1, documento: c.documento })).rejects.toThrow();
    const final = await cliente!.query('select rascunho_revisao, edicao_snapshot_criptografado from plano_alimentar_versoes where id=$1', [c.versaoId]);
    expect(final.rows[0].rascunho_revisao).toBe(1);
    expect(final.rows[0].edicao_snapshot_criptografado.toString()).toBe('cipher-invalido-sintetico');
  });

  it.each(['obterRascunho', 'obter', 'obterVersao'] as const)('PA06 %s aguarda save para não misturar revisão e refeições', async leitura => {
    const c = await prepararCenarioPa06(`pa06-leitura-${leitura}`);
    const resultados = await disputarPa06(
      executor => new ServicoPlanosAlimentares(executor, c.cripto).salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 0, documento: c.documento }),
      () => leitura === 'obterVersao' ? c.servico.obterVersao(tenantA, c.pacienteId, c.planoId, 1, c.usuario) : c.servico[leitura](tenantA, c.pacienteId, c.planoId, c.usuario)
    );
    expect(resultados.every(r => r.status === 'fulfilled')).toBe(true);
    const valor = (resultados[1] as PromiseFulfilledResult<any>).value;
    expect(leitura === 'obter' ? valor.draft : valor).toMatchObject({ rascunhoRevisao: 1, edicaoEstado: 'materializada', refeicoes: [expect.objectContaining({ nome: 'Refeição sintética' })] });
  }, 60000);

  it.each(['revisar', 'publicar'] as const)('PA06 save bloqueia %s concorrente com baseline anterior', async transicao => {
    const c = await prepararCenarioPa06(`pa06-save-${transicao}`);
    const identidade = { rascunhoIdEsperado: c.versaoId, rascunhoRevisaoEsperada: 0 };
    await c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, documento: c.documento });
    if (transicao === 'publicar') await c.servico.revisar(tenantA, c.pacienteId, c.planoId, c.usuario, { ...identidade, rascunhoRevisaoEsperada: 1 });
    const revisao = transicao === 'publicar' ? 2 : 1;
    const precondicao = { ...identidade, rascunhoRevisaoEsperada: revisao };
    const resultados = await disputarPa06(
      executor => new ServicoPlanosAlimentares(executor, c.cripto).salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...precondicao, documento: { ...c.documento, objetivos: 'Nova edição sintética' } }),
      () => c.servico[transicao](tenantA, c.pacienteId, c.planoId, c.usuario, precondicao)
    );
    expect(resultados[0].status).toBe('fulfilled');
    expect(resultados[1].status).toBe('rejected');
    expect((resultados[1] as PromiseRejectedResult).reason.getStatus()).toBe(409);
    const atual = await c.servico.obterRascunho(tenantA, c.pacienteId, c.planoId, c.usuario);
    expect(atual).toMatchObject({ rascunhoRevisao: revisao + 1, revisadaEm: null, publicadaEm: null, objetivos: 'Nova edição sintética' });
    await expect(c.servico.salvarEdicaoRascunho(tenantA, c.pacienteId, c.planoId, c.usuario, { ...precondicao, rascunhoIdEsperado: randomUUID(), documento: c.documento })).rejects.toThrow();
  }, 60000);

  it('PA05 persiste sob RLS, aplica CAS concorrente e conserva geração/publicação', async () => {
    if (!cliente || !fonteDadosRuntime || !executorTenant) throw new Error('Banco descartável indisponível.');
    await comoTenant(tenantA);
    const { usuarioId: usuarioIdPa05, pacienteId: pacienteIdPa05, profissionalId: profissionalIdPa05 } = await prepararDadosRepresentativos(tenantA, 'pa05-cas-isolado');
    const cripto = new CriptografiaDadosSensiveis();
    const planoId = randomUUID(), versaoId = randomUUID(), avaliacaoId = randomUUID();
    await cliente.query(`insert into planos_alimentares (id,tenant_id,paciente_id,profissional_id,criado_por_usuario_id,titulo_criptografado) values ($1,$2,$3,$4,$5,$6)`, [planoId,tenantA,pacienteIdPa05,profissionalIdPa05,usuarioIdPa05,cripto.criptografar('Plano sintético PA05')]);
    await cliente.query(`insert into plano_alimentar_versoes (id,tenant_id,plano_id,numero,criado_por_usuario_id) values ($1,$2,$3,1,$4)`, [versaoId,tenantA,planoId,usuarioIdPa05]);
    await cliente.query(`insert into avaliacoes_antropometricas (id,tenant_id,paciente_id,autor_usuario_id,avaliada_em,sexo,idade_anos,medidas_criptografadas,resultado_criptografado) values ($1,$2,$3,$4,'2026-08-01','masculino',35,$5,$6)`, [avaliacaoId,tenantA,pacienteIdPa05,usuarioIdPa05,cripto.criptografar(JSON.stringify({pesoKg:80,alturaCm:180})),cripto.criptografar('{}')]);
    const usuario = { tenantId: tenantA, usuarioId: usuarioIdPa05, papel: 'Professional', emailHash: 'sintetico-pa05', permissoes: ['planos_alimentares.ler','planos_alimentares.gerenciar'] } as UsuarioAutenticado;
    const flags = { horario: true, macros: true, medidasCaseiras: true, orientacoes: true, substituicoesExpandidas: true, modoCompacto: false };
    const preferencias = { schemaVersao: 1 as const, profissional: flags, paciente: { ...flags, macros: false } };
    const entrada = { avaliacaoAntropometricaId: avaliacaoId, origemMeta: 'formula' as const, formula: 'mifflin_st_jeor_1990' as const, fatorAtividade: 1.4, distribuicaoMacros: {carboidratosBasisPoints:5000,proteinasBasisPoints:2000,gordurasBasisPoints:3000}, possuiCondicaoEspecial: false, aplicabilidadeFormulaConfirmada: true, objetivos: 'Objetivo sintético', justificativaDivergenciaClinica: 'Exemplo sintético de teste', preferenciasApresentacao: preferencias, apresentacaoRevisaoEsperada: 0, rascunhoIdEsperado: versaoId, refeicoes: [{ nome: 'Refeição sintética', itens: [{ descricao: 'Item sintético', quantidade: 1, unidade: 'porção', porcaoGramas: 100, nutrientesPor100g: {energiaKcal:120,proteinasG:10,carboidratosG:20,gordurasG:4}, substituicoes: [] }] }] };
    const servico = new ServicoPlanosAlimentares(executorTenant, cripto);
    const role = await cliente.query('select rolsuper,rolbypassrls from pg_roles where rolname=current_user');
    expect(role.rows[0]).toEqual({rolsuper:false,rolbypassrls:false});
    const owner = await cliente.query("select tableowner <> current_user as "+'"naoOwner"'+" from pg_tables where tablename='plano_alimentar_versoes'");
    expect(owner.rows[0].naoOwner).toBe(true);
    const rls = await cliente.query("select relrowsecurity,relforcerowsecurity from pg_class where relname='plano_alimentar_versoes'");
    expect(rls.rows[0]).toEqual({relrowsecurity:true,relforcerowsecurity:true});
    const inicial = await servico.obterRascunho(tenantA,pacienteIdPa05,planoId,usuario);
    expect(inicial).toMatchObject({apresentacaoEstado:'legado',apresentacaoRevisao:0});
    let liberar!: () => void, sinalizar!: () => void;
    let barreira = new Promise<void>(r => { liberar=r; });
    let travou = new Promise<void>(r => { sinalizar=r; });
    let interceptada = false;
    const executorComBarreira = {
      executar: <T>(tenantId: string, operacao: (m:EntityManager)=>Promise<T>) => fonteDadosRuntime!.transaction(async manager => {
        await manager.query("select set_config('app.tenant_id',$1,true)",[tenantId]);
        const proxy = new Proxy(manager, { get(alvo,chave,receptor) {
          if(chave==='getRepository') return (classe:Function) => {
            const repo=alvo.getRepository(classe as never);
            if(classe!==PlanoAlimentarVersaoOrm) return repo;
            return new Proxy(repo, { get(r,k) {
              if(k==='findOne') return async (opcoes:Parameters<typeof repo.findOne>[0]) => {
                const resultado=await repo.findOne(opcoes);
                if(!interceptada && opcoes.lock?.mode==='pessimistic_write') { interceptada=true;sinalizar();await barreira; }
                return resultado;
              };
              const v=Reflect.get(r,k,r);return typeof v==='function'?v.bind(r):v;
            }});
          };
          const v=Reflect.get(alvo,chave,receptor);return typeof v==='function'?v.bind(alvo):v;
        }});
        return operacao(proxy);
      })
    } as ExecutorTenant;
    const primeira = new ServicoPlanosAlimentares(executorComBarreira,cripto).atualizarRascunho(tenantA,pacienteIdPa05,planoId,usuario,entrada);
    await travou;
    const segunda = servico.atualizarRascunho(tenantA,pacienteIdPa05,planoId,usuario,{...entrada,objetivos:'Escrita concorrente que deve falhar'});
    let esperou = false;
    try {
      const fim = Date.now()+5000;
      while(Date.now()<fim) {
        const q=await cliente.query("select 1 from pg_stat_activity where datname=current_database() and wait_event_type='Lock'");
        if(q.rowCount){esperou=true;break;}
        await new Promise(r=>setTimeout(r,10));
      }
    } finally { liberar(); }
    const resultados=await Promise.allSettled([primeira,segunda]);
    expect(esperou).toBe(true);
    expect(resultados[0].status).toBe('fulfilled');
    expect(resultados[1].status).toBe('rejected');
    const salvo=await servico.obterRascunho(tenantA,pacienteIdPa05,planoId,usuario);
    expect(salvo).toMatchObject({apresentacaoEstado:'configurada',apresentacaoRevisao:1,preferenciasApresentacao:preferencias,objetivos:entrada.objetivos});
    const cipher=await cliente.query('select apresentacao_snapshot_criptografado from plano_alimentar_versoes where id=$1',[versaoId]);
    expect(JSON.parse(cripto.descriptografar(cipher.rows[0].apresentacao_snapshot_criptografado))).toEqual(preferencias);
    await expect(servico.atualizarRascunho(tenantA,pacienteIdPa05,planoId,usuario,entrada)).rejects.toThrow('foram alterados');
    await expect(servico.obterApresentacaoPaciente(tenantB,pacienteIdPa05,planoId,1,usuario)).rejects.toThrow();
    await expect(cliente.query('update plano_alimentar_versoes set apresentacao_revisao=-1 where id=$1',[versaoId])).rejects.toThrow();
    await servico.revisar(tenantA,pacienteIdPa05,planoId,usuario);
    // Um save concorrente invalida a revisão anterior antes da publicação.
    interceptada = false;
    barreira = new Promise<void>(r => { liberar=r; });
    travou = new Promise<void>(r => { sinalizar=r; });
    const saveRevisado = new ServicoPlanosAlimentares(executorComBarreira,cripto).atualizarRascunho(tenantA,pacienteIdPa05,planoId,usuario,{...entrada,apresentacaoRevisaoEsperada:1});
    await travou;
    const publicarEmEspera = servico.publicar(tenantA,pacienteIdPa05,planoId,usuario);
    let publicacaoEsperou = false;
    try {
      const fim = Date.now()+5000;
      while(Date.now()<fim) {
        const q=await cliente.query("select 1 from pg_stat_activity where datname=current_database() and wait_event_type='Lock'");
        if(q.rowCount){publicacaoEsperou=true;break;}
        await new Promise(r=>setTimeout(r,10));
      }
    } finally { liberar(); }
    const concorrentes = await Promise.allSettled([saveRevisado,publicarEmEspera]);
    expect(publicacaoEsperou).toBe(true);
    expect(concorrentes[0].status).toBe('fulfilled');
    expect(concorrentes[1].status).toBe('rejected');
    const aposSave=await servico.obterRascunho(tenantA,pacienteIdPa05,planoId,usuario);
    expect(aposSave).toMatchObject({apresentacaoRevisao:2,revisadaEm:null});
    expect(aposSave.publicadaEm).toBeNull();
    await servico.revisar(tenantA,pacienteIdPa05,planoId,usuario);
    await servico.publicar(tenantA,pacienteIdPa05,planoId,usuario);
    const hash=await cliente.query('select hash_conteudo from plano_alimentar_versoes where id=$1',[versaoId]);
    const novo=await servico.criarNovaVersao(tenantA,pacienteIdPa05,planoId,usuario);
    expect(novo).toMatchObject({apresentacaoRevisao:1,preferenciasApresentacao:preferencias});
    expect(novo.id).not.toBe(versaoId);
    await expect(servico.atualizarRascunho(tenantA,pacienteIdPa05,planoId,usuario,{...entrada,apresentacaoRevisaoEsperada:novo.apresentacaoRevisao})).rejects.toThrow('foram alterados');
    const antes=await servico.obterVersao(tenantA,pacienteIdPa05,planoId,1,usuario);
    expect(antes.hashConteudo).toBe(hash.rows[0].hash_conteudo);
    const preview=await servico.obterApresentacaoPaciente(tenantA,pacienteIdPa05,planoId,1,usuario);
    expect(preview.preferenciasApresentacao).toEqual(preferencias.paciente);
    expect(preview).not.toHaveProperty('apresentacaoRevisao');
    const outro = await prepararDadosRepresentativos(tenantA,'pa05-transferencia');
    await cliente.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[outro.profissionalId,pacienteIdPa05]);
    try { await expect(servico.obterApresentacaoPaciente(tenantA,pacienteIdPa05,planoId,1,usuario)).rejects.toThrow('Paciente nao encontrado'); }
    finally { await cliente.query('update pacientes set profissional_responsavel_id=$1 where id=$2',[profissionalIdPa05,pacienteIdPa05]); }
  },60000);

  it('PA04 lista resumos salvos sob RLS e serializa a projeção em lote com transferência', async () => {
    if (!cliente || !fonteDadosRuntime || !executorTenant) throw new Error('Banco descartavel indisponivel.');
    await comoTenant(tenantA);
    const planoId = randomUUID();
    const versaoId = randomUUID();
    const criptografia = new CriptografiaDadosSensiveis();
    await cliente.query(
      `insert into planos_alimentares
         (id, tenant_id, paciente_id, profissional_id, criado_por_usuario_id, titulo_criptografado)
       values ($1, $2, $3, $4, $5, $6)`,
      [planoId, tenantA, pacienteIdTenantA, profissionalIdTenantA, usuarioIdTenantA, criptografia.criptografar('plano pa04 sintetico')]
    );
    await cliente.query(
      `insert into plano_alimentar_versoes
         (id, tenant_id, plano_id, numero, criado_por_usuario_id, totais_snapshot_criptografado)
       values ($1, $2, $3, 1, $4, $5)`,
      [versaoId, tenantA, planoId, usuarioIdTenantA, criptografia.criptografar(JSON.stringify({
        energiaKcal: 1500, proteinasG: 75, carboidratosG: 180, gordurasG: 50, notaPrivada: 'nao projetar'
      }))]
    );

    let liberarVersao!: () => void;
    let informarMetadados!: () => void;
    const barreiraVersao = new Promise<void>((resolve) => { liberarVersao = resolve; });
    const metadadosCarregados = new Promise<void>((resolve) => { informarMetadados = resolve; });
    let interceptada = false;
    const executorComBarreira = {
      executar: async <T>(tenantId: string, operacao: (gerenciador: EntityManager) => Promise<T>): Promise<T> =>
        fonteDadosRuntime!.transaction(async (gerenciador) => {
          await gerenciador.query("select set_config('app.tenant_id', $1, true)", [tenantId]);
          const instrumentado = new Proxy(gerenciador, {
            get(alvo, propriedade, receptor) {
              if (propriedade === 'getRepository') {
                return (entidade: Function) => {
                  const repositorio = alvo.getRepository(entidade as never);
                  if (entidade !== PlanoAlimentarVersaoOrm) return repositorio;
                  return new Proxy(repositorio, {
                    get(repo, chave) {
                      if (chave === 'find') {
                        return async (opcoes: { select?: Record<string, unknown> }) => {
                          const linhas = await repo.find(opcoes as never);
                          if (!interceptada && !opcoes.select?.totaisSnapshotCriptografado) {
                            interceptada = true;
                            informarMetadados();
                            await barreiraVersao;
                          }
                          return linhas;
                        };
                      }
                      const valor = Reflect.get(repo, chave, repo);
                      return typeof valor === 'function' ? valor.bind(repo) : valor;
                    }
                  });
                };
              }
              const valor = Reflect.get(alvo, propriedade, receptor);
              return typeof valor === 'function' ? valor.bind(alvo) : valor;
            }
          });
          return operacao(instrumentado);
        })
    } as ExecutorTenant;
    const servicoPausado = new ServicoPlanosAlimentares(executorComBarreira, criptografia);
    const profissional = {
      tenantId: tenantA,
      usuarioId: usuarioIdTenantA,
      papel: 'Professional',
      permissoes: ['planos_alimentares.ler'],
      emailHash: 'usuario-sintetico-pa04'
    } as UsuarioAutenticado;
    const listaEmAndamento = servicoPausado.listar(tenantA, pacienteIdTenantA, profissional);
    await metadadosCarregados;

    const novoResponsavel = await prepararDadosRepresentativos(tenantA, 'pa04-transferencia');
    const transferencia = fonteDadosRuntime.transaction(async (gerenciador) => {
      await gerenciador.query("select set_config('app.tenant_id', $1, true)", [tenantA]);
      await gerenciador.query('update pacientes set profissional_responsavel_id = $1 where id = $2', [novoResponsavel.profissionalId, pacienteIdTenantA]);
    });
    const prazo = Date.now() + 5_000;
    let bloqueada = false;
    let resultado: Awaited<ReturnType<typeof servicoPausado.listar>> | undefined;
    try {
      while (Date.now() < prazo) {
        const espera = await cliente.query(
          `select 1 from pg_stat_activity
            where datname = current_database()
              and wait_event_type = 'Lock'
              and query ilike 'update pacientes set profissional_responsavel_id%'`
        );
        if (espera.rowCount) { bloqueada = true; break; }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    } finally {
      liberarVersao();
      const listaResolvida = await Promise.allSettled([listaEmAndamento, transferencia]);
      if (listaResolvida[0].status === 'fulfilled') resultado = listaResolvida[0].value;
    }
    try {
      expect(bloqueada).toBe(true);
      if (!resultado) throw new Error('A listagem PA04 falhou dentro da transacao com lock.');
      expect(resultado.itens).toEqual([
        expect.objectContaining({
          id: planoId,
          current: undefined,
          draft: expect.objectContaining({
            id: versaoId,
            resumoNutricional: { estado: 'completo', energiaKcal: 1500, proteinasG: 75, carboidratosG: 180, gordurasG: 50 }
          })
        })
      ]);
      expect(JSON.stringify(resultado)).not.toContain('notaPrivada');
      const servicoNormal = new ServicoPlanosAlimentares(executorTenant, criptografia);
      // Com o vínculo alterado, uma leitura nova do profissional anterior é negada.
      await expect(servicoNormal.listar(tenantA, pacienteIdTenantA, profissional)).rejects.toThrow('Paciente nao encontrado');
    } finally {
      await comoTenant(tenantA);
      await cliente.query('update pacientes set profissional_responsavel_id = $1 where id = $2', [profissionalIdTenantA, pacienteIdTenantA]);
    }
  }, 60_000);

  it('Fase 313 exige dupla autorizacao, revoga leitura e preserva snapshots no encerramento',async () => {
    if (!executorTenant || !cliente) throw new Error('Banco da prova indisponivel.');
    await comoTenant(tenantA);
    const user = await cliente.query<{ id: string }>("insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values ($1,$2,$3,'sintetica','Patient') returning id",[tenantA,`gestacao-${randomUUID()}`,Buffer.from('usuario-sintetico')]);
    await cliente.query('update pacientes set usuario_id = $1 where id = $2',[user.rows[0].id,pacienteIdTenantA]);
    const u: UsuarioAutenticado = { tenantId: tenantA,usuarioId: usuarioIdTenantA,papel: 'Professional',permissoes: ['pacientes.ler','pacientes.gerenciar'],emailHash: 'sintetico' };
    const patient: UsuarioAutenticado = { ...u,usuarioId: user.rows[0].id,papel: 'Patient',permissoes: [] };
    const cripto = new CriptografiaDadosSensiveis(),servico = new ServicoGestacoesPaciente(executorTenant,cripto);
    let g = await servico.criar(tenantA,pacienteIdTenantA,u,{ confirmar: true,chaveCriacao: randomUUID(),referencia: { pesoKg: 60,alturaCm: 160,origem: 'peso_habitual_informado',pesoHabitualAnteriorConfirmado: true } });
    await expect(servico.detalhePortal(tenantA,g.id,patient)).rejects.toThrow();
    g = await servico.mudar(tenantA,pacienteIdTenantA,g.id,u,{ confirmar: true,versao: g.versao,compartilhada: true } as import('../../modulos/pacientes/aplicacao/dtos-gestacoes').CompartilharGestacaoDto,'compartilhar');
    const convite = (await servico.listarPortal(tenantA,patient)).itens.find(i => i.id === g.id)!;
    expect(convite.aceito).toBe(false);expect(JSON.stringify(convite)).not.toContain('pesoKg');
    await expect(servico.detalhePortal(tenantA,g.id,patient)).rejects.toThrow();
    const c = await servico.consentir(tenantA,g.id,patient,{ confirmar: true,aceitar: true,geracao: convite.geracao,versao: 0,termoVersao: TERMO_GESTACAO });
    expect(c.aceito).toBe(true);
    const pacientes = new ServicoPacientes(executorTenant,cripto,{} as ServicoPortalCliente,servico);
    const primeiraAvaliacao = await pacientes.registrarAvaliacaoAntropometrica(tenantA,pacienteIdTenantA,usuarioIdTenantA,{ condicaoGestacional: 'gestante',chaveCriacao: randomUUID(),avaliadaEm: '2026-10-10',pesoKg: 61.2,alturaCm: 160,observacoes: 'NOTA_INTERNA_NAO_COMPARTILHAR',gestacao: { gestacaoId: g.id,referenciaNumero: 1,semanas: 22,dias: 0,tipo: 'unica',risco: 'habitual',origemIdadeGestacional: 'pre_natal' } },u);
    // Exercise stable pagination at PostgreSQL's microsecond precision and duplicate dates.
    await cliente.query(`insert into avaliacoes_antropometricas
      (tenant_id,paciente_id,autor_usuario_id,gestacao_id,gestacao_referencia_numero,avaliada_em,
       protocolo,medidas_criptografadas,resultado_criptografado,criado_em)
      select tenant_id,paciente_id,autor_usuario_id,gestacao_id,gestacao_referencia_numero,avaliada_em,
       protocolo,medidas_criptografadas,resultado_criptografado,'2026-10-10T12:00:00.123456Z'::timestamptz
      from avaliacoes_antropometricas cross join generate_series(1,101) where id = $1`,[primeiraAvaliacao.id]);
    const leitura = await servico.detalhePortal(tenantA,g.id,patient);
    expect(leitura.avaliacoes).toHaveLength(100);
    expect(leitura.proximoCursor).not.toBeNull();
    const seguinte = await servico.detalhePortal(tenantA,g.id,patient,leitura.proximoCursor!);
    expect(seguinte.avaliacoes).toHaveLength(2);expect(seguinte.proximoCursor).toBeNull();
    expect(new Set([...leitura.avaliacoes,...seguinte.avaliacoes].map(a => a.id)).size).toBe(102);
    const profissional = await servico.detalhe(tenantA,pacienteIdTenantA,g.id,u,leitura.proximoCursor!);
    expect(profissional.avaliacoes.map(a => a.id)).toEqual(seguinte.avaliacoes.map(a => a.id));
    expect(leitura.avaliacoes[0].gestacional?.referencia).toMatchObject({ origem: 'peso_habitual_informado' });
    expect(JSON.stringify(leitura)).not.toMatch(/NOTA_INTERNA|observacoes|_fingerprint|criptografad/i);

    const resultados = await Promise.allSettled([servico.detalhePortal(tenantA,g.id,patient),servico.consentir(tenantA,g.id,patient,{ confirmar: true,aceitar: false,geracao: convite.geracao,versao: c.versao,termoVersao: TERMO_GESTACAO })]);
    expect(resultados[1].status).toBe('fulfilled');
    await expect(servico.detalhePortal(tenantA,g.id,patient)).rejects.toThrow();
    g = await servico.mudar(tenantA,pacienteIdTenantA,g.id,u,{ confirmar: true,versao: g.versao,compartilhada: false } as import('../../modulos/pacientes/aplicacao/dtos-gestacoes').CompartilharGestacaoDto,'compartilhar');
    g = await servico.mudar(tenantA,pacienteIdTenantA,g.id,u,{ confirmar: true,versao: g.versao,compartilhada: true } as import('../../modulos/pacientes/aplicacao/dtos-gestacoes').CompartilharGestacaoDto,'compartilhar');
    expect(g.geracaoCompartilhamento).toBe(2);await expect(servico.detalhePortal(tenantA,g.id,patient)).rejects.toThrow();
    await servico.consentir(tenantA,g.id,patient,{ confirmar: true,aceitar: true,geracao: g.geracaoCompartilhamento,versao: 0,termoVersao: TERMO_GESTACAO });
    g = await servico.mudar(tenantA,pacienteIdTenantA,g.id,u,{ confirmar: true,versao: g.versao },'encerrar');
    expect((await servico.detalhePortal(tenantA,g.id,patient)).avaliacoes).toHaveLength(100);
    expect(g.compartilhada).toBe(true);expect(g.status).toBe('encerrada');
    await expect(servico.mudar(tenantA,pacienteIdTenantA,g.id,u,{ confirmar: true,versao: g.versao,referencia: {} } as import('../../modulos/pacientes/aplicacao/dtos-gestacoes').NovaReferenciaGestacaoDto,'referencia')).rejects.toThrow('Reabra');
    const desvinculado = { ...patient,usuarioId: usuarioIdTenantB };
    await expect(servico.detalhePortal(tenantA,g.id,desvinculado)).rejects.toThrow();
    // Vínculo ambíguo (mesma conta em duas fichas): desde a 1086 o banco recusa; o serviço continua falhando fechado (unidade).
    await expect(cliente.query('insert into pacientes(tenant_id,usuario_id,profissional_responsavel_id,nome_criptografado) values ($1,$2,$3,$4)',
      [tenantA,patient.usuarioId,profissionalIdTenantA,Buffer.from('vinculo-ambiguo-sintetico')])).rejects.toMatchObject({ code: '23505' });
    await comoTenant(tenantB);expect((await cliente.query('select id from consentimentos_gestacao where gestacao_id = $1',[g.id])).rows).toHaveLength(0);
  },60000);


  /**
   * CV-01 (revisao Codex R4-681-01/02/03): os scripts de `scripts/lgpd/` rodam como no runbook, com a role DONA das
   * tabelas, sem SUPERUSER e sem BYPASSRLS, sob FORCE RLS. Os dois bancos sinteticos (service container do CI e
   * Testcontainers) recebem a mesma prova. A conexao administrativa so existe no banco descartavel: Testcontainers
   * (owner do container) ou CI (RLS_PROVA_ADMIN_BANCO_*, superusuario do service container). Sem ela o caso falha,
   * nunca pula. A propriedade de tenants, pacientes e tombstones_exclusao_lgpd passa para uma role de prova durante o
   * caso e volta ao owner original no finally.
   */
  async function lerMarcadorBanco(conexao: Client): Promise<{ banco: string; marcador: string | null }> {
    return (await conexao.query<{ banco: string; marcador: string | null }>(
      `select current_database() as banco, shobj_description(d.oid, 'pg_database') as marcador
         from pg_database d where d.datname = current_database()`)).rows[0];
  }

  /**
   * R4-681-04: so conecta como administrador depois de provar, pela conexao runtime, que o destino e o banco
   * descartavel deste job. Testcontainers: a marca foi gravada pelo proprio harness neste processo. CI: so com
   * GITHUB_ACTIONS=true, host local e a marca `descartavel-ci-<run>-<tentativa>` gravada pelo passo de provisionamento
   * do workflow. Qualquer divergencia falha antes de abrir a conexao administrativa.
   */
  async function abrirAdministracaoDescartavel(): Promise<Client> {
    if (!configuracaoRuntime || !cliente) throw new Error('Conexao da prova RLS nao foi inicializada.');
    let usuario: string | undefined;
    let senha: string | undefined;
    let esperado: string | undefined;
    if (usarTestcontainers) {
      const opcoes = fonteDadosAdministrativa?.options as { username?: string; password?: string } | undefined;
      usuario = opcoes?.username;
      senha = typeof opcoes?.password === 'string' ? opcoes.password : undefined;
      esperado = marcadorBancoDescartavel;
    } else {
      const hostLocal = ['localhost', '127.0.0.1', '::1'].includes(configuracaoRuntime.host);
      if (process.env.GITHUB_ACTIONS !== 'true' || !hostLocal || !process.env.GITHUB_RUN_ID || !process.env.GITHUB_RUN_ATTEMPT) {
        throw new Error('Conexao administrativa recusada: fora do Testcontainers, so no service container local do CI.');
      }
      usuario = process.env.RLS_PROVA_ADMIN_BANCO_USUARIO;
      senha = process.env.RLS_PROVA_ADMIN_BANCO_SENHA;
      esperado = `descartavel-ci-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`;
    }
    if (!usuario || !senha || !esperado) throw new Error('Conexao administrativa do banco descartavel nao configurada.');
    const alvo = await lerMarcadorBanco(cliente);
    if (alvo.banco !== configuracaoRuntime.banco || alvo.marcador !== esperado) {
      throw new Error('Conexao administrativa recusada: o destino nao tem a marca do banco descartavel deste job.');
    }
    const admin = new Client({ host: configuracaoRuntime.host, port: configuracaoRuntime.porta, user: usuario, password: senha, database: configuracaoRuntime.banco });
    await admin.connect();
    try {
      const confirmado = await lerMarcadorBanco(admin);
      if (confirmado.banco !== alvo.banco || confirmado.marcador !== esperado) {
        throw new Error('Conexao administrativa recusada: marca divergente apos conectar.');
      }
    } catch (erro) {
      // R4-681-06: a sessao administrativa nunca fica aberta se a propria verificacao falhar.
      await admin.end().catch(() => undefined);
      throw erro;
    }
    return admin;
  }

  type ResultadoScript = { numeros: Record<string, number>; linhas: Record<string, unknown>[] };
  async function executarScriptLgpd(conexao: Client, nome: string, prefixo: string, variaveis: Record<string, string> = {}): Promise<ResultadoScript> {
    // Mesmo arquivo do runbook, sem os metacomandos do psql; variaveis psql (:'nome') viram literais sinteticos.
    let sql = readFileSync(join(__dirname, '../../../../scripts/lgpd', nome), 'utf8')
      .split('\n').filter((linha) => !linha.startsWith('\\')).join('\n');
    for (const [chave, valor] of Object.entries(variaveis)) sql = sql.split(`:'${chave}'`).join(`'${valor.replace(/'/g, "''")}'`);
    const avisos: string[] = [];
    const ouvir = (m: { message?: string }) => { avisos.push(String(m.message ?? '')); };
    conexao.on('notice', ouvir);
    let resultado: unknown;
    try { resultado = await conexao.query(sql); } finally { conexao.removeListener('notice', ouvir); }
    const linha = avisos.find((a) => a.startsWith(prefixo));
    if (!linha) throw new Error('Script sem linha de resultado.');
    const blocos = (Array.isArray(resultado) ? resultado : [resultado]) as { rows?: Record<string, unknown>[] }[];
    return {
      numeros: Object.fromEntries([...linha.matchAll(/(\w+)=(\d+)/g)].map(([, k, v]) => [k, Number(v)])),
      linhas: blocos.flatMap((b) => b.rows ?? [])
    };
  }

  it('CV-01 scripts de residuos e listagem de tombstones: owner sem SUPERUSER/BYPASSRLS sob FORCE RLS, todos os tenants, inventario vazio aborta', async () => {
    if (!cliente || !configuracaoRuntime) throw new Error('Banco descartavel indisponivel.');
    const runtime = configuracaoRuntime;
    // Nomes unicos por execucao: o caso so remove o que ele mesmo criou.
    const sufixo = randomUUID().replace(/-/g, '').slice(0, 12);
    const roleDono = `cv01_dono_prova_${sufixo}`;
    const senhaDono = `cv01_dono_prova_sintetica_${sufixo}`;
    const bancoVazio = `cv01_prova_vazio_${sufixo}`;
    let roleCriada = false;
    let bancoVazioCriado = false;
    const tabelas = ['tenants', 'pacientes', 'tombstones_exclusao_lgpd'];
    const admin = await abrirAdministracaoDescartavel();
    let donosOriginais: { relname: string; dono: string }[] = [];
    const trocadas: string[] = [];
    let erroDoCaso: unknown;
    const conexoes: Client[] = [];
    const conectarComoDono = async (banco: string) => {
      const c = new Client({ host: runtime.host, port: runtime.porta, user: roleDono, password: senhaDono, database: banco });
      await c.connect(); conexoes.push(c); return c;
    };
    try {
      await admin.query(`create role ${roleDono} login password '${senhaDono}' nosuperuser nocreatedb nocreaterole nobypassrls`);
      roleCriada = true;
      await admin.query(`grant connect on database ${runtime.banco} to ${roleDono}`);
      await admin.query(`grant usage on schema public to ${roleDono}`);
      await admin.query(`grant select, insert, update, delete on all tables in schema public to ${roleDono}`);
      donosOriginais = (await admin.query<{ relname: string; dono: string }>(
        `select relname, pg_get_userbyid(relowner) as dono from pg_class
          where relnamespace = 'public'::regnamespace and relname = any($1) order by relname`, [tabelas])).rows;
      expect(donosOriginais.map((d) => d.relname)).toEqual([...tabelas].sort());
      for (const tabela of tabelas) {
        await admin.query(`alter table ${tabela} owner to ${roleDono}`);
        trocadas.push(tabela);
      }

      // Pre-condicoes da prova: dona das tabelas, sem SUPERUSER, sem BYPASSRLS, com RLS forcada.
      const perfil = (await admin.query(`select rolsuper, rolbypassrls from pg_roles where rolname = $1`, [roleDono])).rows[0];
      expect(perfil).toEqual({ rolsuper: false, rolbypassrls: false });
      const rls = (await admin.query(
        `select relname, relrowsecurity, relforcerowsecurity, pg_get_userbyid(relowner) as dono from pg_class
          where relnamespace = 'public'::regnamespace and relname = any($1) order by relname`,
        [['pacientes', 'tombstones_exclusao_lgpd']])).rows;
      expect(rls).toEqual([
        { relname: 'pacientes', relrowsecurity: true, relforcerowsecurity: true, dono: roleDono },
        { relname: 'tombstones_exclusao_lgpd', relrowsecurity: true, relforcerowsecurity: true, dono: roleDono }
      ]);
      const dono = await conectarComoDono(runtime.banco);

      // Fixtures sinteticas gravadas pela role runtime como antes da #680: DELETED com residuo em A e em B; controles
      // ACTIVE, ARCHIVED, RETENTION_HELD e DELETION_PENDING com dados que nao podem mudar.
      const inserir = async (tenant: string, profissional: string, status: string, extra = '') => {
        await comoTenant(tenant);
        return (await cliente!.query<{ id: string }>(
          `insert into pacientes(tenant_id,profissional_responsavel_id,nome_criptografado,contato_criptografado,data_nascimento,referencia_externa,
             status_ciclo_vida,retention_reason,retention_until,deleted_at)
           values ($1,$2,$3,$4,'1990-01-01',$5,$6,'prontuario_clinico_20_anos','2040-01-01T00:00:00Z',${extra || 'null'}) returning id`,
          [tenant, profissional, Buffer.from('cv01-script-nome'), Buffer.from('cv01-script-contato'), `cv01-script-${randomUUID()}`, status])).rows[0].id;
      };
      const sujaA = await inserir(tenantA, profissionalIdTenantA, 'DELETED', 'now()');
      const sujaB = await inserir(tenantB, profissionalIdTenantB, 'DELETED', 'now()');
      const controles = {
        ativa: await inserir(tenantA, profissionalIdTenantA, 'ACTIVE'),
        arquivada: await inserir(tenantA, profissionalIdTenantA, 'ARCHIVED'),
        retida: await inserir(tenantA, profissionalIdTenantA, 'RETENTION_HELD'),
        pendente: await inserir(tenantB, profissionalIdTenantB, 'DELETION_PENDING')
      };
      const tenantDe: Record<string, string> = { ativa: tenantA, arquivada: tenantA, retida: tenantA, pendente: tenantB };
      const colunas = 'status_ciclo_vida,contato_criptografado,data_nascimento,referencia_externa,retention_reason,retention_until,deleted_at,nome_criptografado';
      const ler = async (tenant: string, id: string) => { await comoTenant(tenant); return (await cliente!.query(`select ${colunas} from pacientes where id=$1`, [id])).rows[0]; };
      const antes = { sujaA: await ler(tenantA, sujaA), sujaB: await ler(tenantB, sujaB) };
      // Sequencial: as leituras dividem a conexao runtime e o app.tenant_id de sessao.
      const antesControles: Record<string, unknown> = {};
      for (const [k, id] of Object.entries(controles)) antesControles[k] = await ler(tenantDe[k], id);
      expect(antes.sujaA.contato_criptografado).not.toBeNull();

      // Tombstones posteriores a um ponto no tempo, em A e em B.
      const desde = (await admin.query<{ agora: string }>(`select (clock_timestamp() - interval '1 second')::text as agora`)).rows[0].agora;
      for (const [tenant, id] of [[tenantA, sujaA], [tenantB, sujaB]] as const) {
        await comoTenant(tenant);
        await cliente.query(`insert into tombstones_exclusao_lgpd (tenant_id, tabela, registro_id, motivo) values ($1,'pacientes',$2,'lgpd_solicitacao_eliminacao')`, [tenant, id]);
      }
      // R4-681-03: o SELECT direto do owner sem contexto nao enxerga nada; a listagem por tenant enxerga A e B.
      expect((await dono.query(`select count(*)::int as total from tombstones_exclusao_lgpd where registro_id = any($1)`, [[sujaA, sujaB]])).rows[0].total).toBe(0);
      expect((await dono.query(`select count(*)::int as total from pacientes where id = any($1)`, [[sujaA, sujaB]])).rows[0].total).toBe(0);
      const listagem = await executarScriptLgpd(dono, 'listar-tombstones-desde.sql', 'tombstones_listagem', { desde });
      expect(listagem.numeros.tenants_existentes).toBeGreaterThan(0);
      expect(listagem.numeros.tenants_verificados).toBe(listagem.numeros.tenants_existentes);
      expect(listagem.numeros.tombstones_pendentes).toBeGreaterThanOrEqual(2);
      expect(listagem.linhas).toEqual(expect.arrayContaining([
        expect.objectContaining({ tenant_id: tenantA, tabela: 'pacientes', registro_id: sujaA }),
        expect.objectContaining({ tenant_id: tenantB, tabela: 'pacientes', registro_id: sujaB })
      ]));

      const contagem = await executarScriptLgpd(dono, 'cv01-contar-residuos-eliminacao.sql', 'cv01_contagem');
      expect(contagem.numeros.tenants_existentes).toBeGreaterThan(0);
      expect(contagem.numeros.tenants_verificados).toBe(contagem.numeros.tenants_existentes);
      expect(contagem.numeros.fichas_com_residuo).toBeGreaterThanOrEqual(2);
      expect(contagem.numeros.tenants_afetados).toBeGreaterThanOrEqual(2);
      // A contagem e somente leitura.
      expect(await ler(tenantA, sujaA)).toEqual(antes.sujaA);
      expect(await ler(tenantB, sujaB)).toEqual(antes.sujaB);

      const limpeza = await executarScriptLgpd(dono, 'cv01-limpar-residuos-eliminacao.sql', 'cv01_limpeza');
      expect(limpeza.numeros.tenants_existentes).toBe(contagem.numeros.tenants_existentes);
      expect(limpeza.numeros.tenants_percorridos).toBe(limpeza.numeros.tenants_existentes);
      expect(limpeza.numeros.fichas_limpas).toBe(contagem.numeros.fichas_com_residuo);
      for (const [tenant, id, original] of [[tenantA, sujaA, antes.sujaA], [tenantB, sujaB, antes.sujaB]] as const) {
        const depois = await ler(tenant, id);
        expect(depois).toMatchObject({ status_ciclo_vida: 'DELETED', contato_criptografado: null, data_nascimento: null, referencia_externa: null, retention_reason: null, retention_until: null });
        expect(depois.deleted_at).toEqual(original.deleted_at);
        expect(depois.nome_criptografado).toEqual(original.nome_criptografado);
      }
      for (const [k, id] of Object.entries(controles)) expect(await ler(tenantDe[k], id)).toEqual(antesControles[k]);

      expect((await executarScriptLgpd(dono, 'cv01-contar-residuos-eliminacao.sql', 'cv01_contagem')).numeros).toMatchObject({ fichas_com_residuo: 0, tenants_afetados: 0 });
      expect((await executarScriptLgpd(dono, 'cv01-limpar-residuos-eliminacao.sql', 'cv01_limpeza')).numeros).toMatchObject({ fichas_limpas: 0 });
      // A role runtime nao enxerga outros tenants.
      await comoTenant(tenantA);
      expect((await cliente.query('select id from pacientes where id=$1', [sujaB])).rows).toHaveLength(0);

      // R4-681-02: alvo sem tenants nao produz linha de sucesso; os tres scripts abortam.
      await admin.query(`create database ${bancoVazio} owner ${roleDono}`);
      bancoVazioCriado = true;
      const vazio = await conectarComoDono(bancoVazio);
      await vazio.query(`
        create table tenants (id uuid primary key);
        create table pacientes (id uuid primary key, tenant_id uuid not null, status_ciclo_vida varchar(30) not null,
          contato_criptografado bytea, data_nascimento date, referencia_externa varchar(180), retention_reason varchar(60), retention_until timestamptz);
        create table tombstones_exclusao_lgpd (id uuid primary key, tenant_id uuid not null, tabela varchar(80) not null,
          registro_id uuid not null, motivo varchar(60) not null, excluido_em timestamptz not null);
        alter table pacientes enable row level security; alter table pacientes force row level security;
        alter table tombstones_exclusao_lgpd enable row level security; alter table tombstones_exclusao_lgpd force row level security;`);
      await expect(executarScriptLgpd(vazio, 'cv01-contar-residuos-eliminacao.sql', 'cv01_contagem')).rejects.toThrow('nenhum tenant no alvo');
      await vazio.query('rollback');
      await expect(executarScriptLgpd(vazio, 'cv01-limpar-residuos-eliminacao.sql', 'cv01_limpeza')).rejects.toThrow('nenhum tenant no alvo');
      await vazio.query('rollback');
      await expect(executarScriptLgpd(vazio, 'listar-tombstones-desde.sql', 'tombstones_listagem', { desde })).rejects.toThrow('nenhum tenant no alvo');
      await vazio.query('rollback');
    } catch (erro) {
      erroDoCaso = erro;
      throw erro;
    } finally {
      // Cada etapa roda mesmo se outra falhar; as falhas sao reunidas e relancadas no fim.
      const falhas: unknown[] = [];
      for (const c of conexoes) await c.end().catch((erro: unknown) => falhas.push(erro));
      const tentar = async (sql: string) => { try { await admin.query(sql); } catch (erro) { falhas.push(erro); } };
      for (const { relname, dono } of donosOriginais) {
        if (trocadas.includes(relname)) await tentar(`alter table ${relname} owner to "${dono.replace(/"/g, '""')}"`);
      }
      if (bancoVazioCriado) await tentar(`drop database ${bancoVazio}`);
      if (roleCriada) {
        await tentar(`revoke all on all tables in schema public from ${roleDono}`);
        await tentar(`revoke usage on schema public from ${roleDono}`);
        await tentar(`revoke connect on database ${runtime.banco} from ${roleDono}`);
        // Sem `drop owned`: se a propriedade nao tiver voltado, o drop falha alto em vez de apagar tabelas.
        await tentar(`drop role ${roleDono}`);
      }
      await admin.end().catch((erro: unknown) => falhas.push(erro));
      // R4-681-06: o erro do caso vem primeiro e nunca e substituido pelas falhas da limpeza.
      if (falhas.length > 0) {
        throw new AggregateError(erroDoCaso === undefined ? falhas : [erroDoCaso, ...falhas],
          erroDoCaso === undefined ? 'Limpeza do caso CV-01 incompleta no banco descartavel.'
            : 'Caso CV-01 falhou e a limpeza do banco descartavel ficou incompleta (erro do caso no indice 0).');
      }
    }
  }, 120000);

});
