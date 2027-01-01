import { ControleAgendamentosQuestionario1720000001088 } from './migracoes/1720000001088-ControleAgendamentosQuestionario';
import { AvisoLogicoMensagensNotificacao1720000001089 } from './migracoes/1720000001089-AvisoLogicoMensagensNotificacao';
import { EstadoGoogleConsulta1720000001090 } from './migracoes/1720000001090-EstadoGoogleConsulta';
import { BaseLegalGuardaProntuario1720000001094 } from './migracoes/1720000001094-BaseLegalGuardaProntuario';
import { LimparDadosFichaEliminada1720000001093 } from './migracoes/1720000001093-LimparDadosFichaEliminada';
import { MotivoRevogacaoAcessoAlterado1720000001091 } from './migracoes/1720000001091-MotivoRevogacaoAcessoAlterado';
import { DeduplicacaoDescarteWebhook1720000001092 } from './migracoes/1720000001092-DeduplicacaoDescarteWebhook';
import { RegistrosFinanceiros1720000001096 } from './migracoes/1720000001096-RegistrosFinanceiros';
import { RemocoesGoogleAgenda1720000001097 } from './migracoes/1720000001097-RemocoesGoogleAgenda';
import { DestinosGoogleConsulta1720000001098 } from './migracoes/1720000001098-DestinosGoogleConsulta';
import { ConferenciaAnexosFicha1720000001099 } from './migracoes/1720000001099-ConferenciaAnexosFicha';
import { EnviosGoogleAgenda1720000001100 } from './migracoes/1720000001100-EnviosGoogleAgenda';
import { IndicesConsultaRespostasQuestionario1720000001087 } from './migracoes/1720000001087-IndicesConsultaRespostasQuestionario';
import { ConcessaoPermissaoUsuarioOrm } from '../../modulos/auth/infraestrutura/concessao-permissao-usuario.orm';
import { ConcessoesPermissaoUsuario1720000001084 } from './migracoes/1720000001084-ConcessoesPermissaoUsuario';
import { DelegacoesCarteiraEVinculosRepresentacao1720000001085 } from './migracoes/1720000001085-DelegacoesCarteiraEVinculosRepresentacao';
import { ContaUnicaPaciente1720000001086 } from './migracoes/1720000001086-ContaUnicaPaciente';
import { DelegacaoCarteiraProfissionalOrm } from '../../modulos/profissionais/infraestrutura/delegacao-carteira-profissional.orm';
import { VinculoRepresentacaoPacienteOrm } from '../../modulos/pacientes/infraestrutura/vinculo-representacao-paciente.orm';
import { RegistrosAnalisesFactuais1720000001081 } from './migracoes/1720000001081-RegistrosAnalisesFactuais';
import { RegistrosFactuaisAppendOnly1720000001082 } from './migracoes/1720000001082-RegistrosFactuaisAppendOnly';
import { RegistroAnaliseFactualOrm } from '../../modulos/planos-alimentares/infraestrutura/registro-analise-factual.orm';
import { RestricoesAlimentares1720000001083 } from './migracoes/1720000001083-RestricoesAlimentares';
import { RestricaoPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/restricao-paciente.orm';
import { RevisaoRestricaoPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/revisao-restricao-paciente.orm';
import { AvaliacaoRestricoesPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/avaliacao-restricoes-paciente.orm';
import { RevisaoAvaliacaoRestricoesOrm } from '../../modulos/planos-alimentares/infraestrutura/revisao-avaliacao-restricoes.orm';
import { ReconfirmacaoRestricoesOrm } from '../../modulos/planos-alimentares/infraestrutura/reconfirmacao-restricoes.orm';
import { SolicitacaoRestricaoPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/solicitacao-restricao-paciente.orm';
import { MapeamentoAlimentoAlvoLocalOrm } from '../../modulos/planos-alimentares/infraestrutura/mapeamento-alimento-alvo-local.orm';
import { PreferenciasEquivalencia1720000001079 } from './migracoes/1720000001079-PreferenciasEquivalencia';
import { GruposSubstituicoes1720000001078 } from './migracoes/1720000001078-GruposSubstituicoes';
import { MetadadosReceitasNutricionais1720000001080 } from './migracoes/1720000001080-MetadadosReceitasNutricionais';
import { GrupoSubstituicoesOrm, FavoritoGrupoSubstituicoesOrm } from '../../modulos/planos-alimentares/infraestrutura/grupo-substituicoes.orm';
import { AlimentosPersonalizados1720000001076 } from './migracoes/1720000001076-AlimentosPersonalizados';
import { AlimentoPersonalizadoOrm } from '../../modulos/planos-alimentares/infraestrutura/alimento-personalizado.orm';
import { FavoritoAlimentoOrm } from '../../modulos/planos-alimentares/infraestrutura/favorito-alimento.orm';
import { MedidasCaseiras1720000001075 } from './migracoes/1720000001075-MedidasCaseiras';
import { FavoritosAlimentosProfissional1720000001077 } from './migracoes/1720000001077-FavoritosAlimentosProfissional';
import { MedidaCaseiraOrm } from '../../modulos/planos-alimentares/infraestrutura/medida-caseira.orm';
import { ApresentacaoPlanos1720000001072 } from './migracoes/1720000001072-ApresentacaoPlanos';
import { AtivacaoPlanos1720000001074 } from './migracoes/1720000001074-AtivacaoPlanos';
import { EdicaoPlanos1720000001073 } from './migracoes/1720000001073-EdicaoPlanos';
import { RascunhosClinicos1720000001071 } from './migracoes/1720000001071-RascunhosClinicos';
import { ComandoGamificacaoOrm } from '../../modulos/gamificacao/infraestrutura/comando-gamificacao.orm';
import { RevisaoPublicacaoOrm } from '../../modulos/gamificacao/infraestrutura/revisao-publicacao.orm';
import { DenunciaComunidadeOrm } from '../../modulos/gamificacao/infraestrutura/denuncia-comunidade.orm';
import { CurtidaComunidadeOrm } from '../../modulos/gamificacao/infraestrutura/curtida-comunidade.orm';
import { ComentarioComunidadeOrm } from '../../modulos/gamificacao/infraestrutura/comentario-comunidade.orm';
import { ConsentimentoConquistaOrm } from '../../modulos/gamificacao/infraestrutura/consentimento-conquista.orm';
import { PilotoGamificacao1720000001070 } from './migracoes/1720000001070-PilotoGamificacao';
import { ProtegerRetencaoAvaliacoes1720000001069 } from './migracoes/1720000001069-ProtegerRetencaoAvaliacoes';
import { ConsentimentoGestacaoOrm } from '../../modulos/pacientes/infraestrutura/consentimento-gestacao.orm';
import { ReferenciaGestacaoOrm } from '../../modulos/pacientes/infraestrutura/referencia-gestacao.orm';
import { GestacaoPacienteOrm } from '../../modulos/pacientes/infraestrutura/gestacao-paciente.orm';
import { AcompanhamentoGestacional1720000001068 } from './migracoes/1720000001068-AcompanhamentoGestacional';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { DataSourceOptions } from 'typeorm';
import { criarConfiguracaoSslPostgres } from './ssl-postgres';
import { CriarFundacaoOctaClin1720000000000 } from './migracoes/1720000000000-CriarFundacaoOctaClin';
import { CriarAgendaConsultas1720000000100 } from './migracoes/1720000000100-CriarAgendaConsultas';
import { CriarConvitesPacienteAcesso1720000000200 } from './migracoes/1720000000200-CriarConvitesPacienteAcesso';
import { CriarTokensRedefinicaoSenha1720000000300 } from './migracoes/1720000000300-CriarTokensRedefinicaoSenha';
import { CriarEvolucoesClinicas1720000000400 } from './migracoes/1720000000400-CriarEvolucoesClinicas';
import { CriarAcompanhamentoTarefas1720000000500 } from './migracoes/1720000000500-CriarAcompanhamentoTarefas';
import { CriarMateriaisEducativos1720000000600 } from './migracoes/1720000000600-CriarMateriaisEducativos';
import { CorrigeConstraintRoleUsuarios1720000000700 } from './migracoes/1720000000700-CorrigeConstraintRoleUsuarios';
import { CriarSincronizacaoGoogleAgenda1720000000800 } from './migracoes/1720000000800-CriarSincronizacaoGoogleAgenda';
import { AdicionaTokenCanalWatchGoogleAgenda1720000000900 } from './migracoes/1720000000900-AdicionaTokenCanalWatchGoogleAgenda';
import { AdicionaContadorFalhasSincronizacaoGoogleAgenda1720000000901 } from './migracoes/1720000000901-AdicionaContadorFalhasSincronizacaoGoogleAgenda';
import { ForcaRenovacaoCanaisWatchSemToken1720000000902 } from './migracoes/1720000000902-ForcaRenovacaoCanaisWatchSemToken';
import { CriarAgendamentoPublico1720000001000 } from './migracoes/1720000001000-CriarAgendamentoPublico';
import { CorrigeAgendamentoPublicoPosMigracaoInicial1720000001001 } from './migracoes/1720000001001-CorrigeAgendamentoPublicoPosMigracaoInicial';
import { AdicionarDesfechosConsultaAgenda1720000001002 } from './migracoes/1720000001002-AdicionarDesfechosConsultaAgenda';
import { AdicionarRevisaoClinicaEnviosQuestionario1720000001003 } from './migracoes/1720000001003-AdicionarRevisaoClinicaEnviosQuestionario';
import { CriarAlertasOcultosDashboardClinico1720000001004 } from './migracoes/1720000001004-CriarAlertasOcultosDashboardClinico';
import { ProtegerCanaisWatchGoogleAgenda1720000001005 } from './migracoes/1720000001005-ProtegerCanaisWatchGoogleAgenda';
import { CriarBloqueiosManuaisAgenda1720000001006 } from './migracoes/1720000001006-CriarBloqueiosManuaisAgenda';
import { AdicionarSnapshotEstruturaEnviosQuestionario1720000001007 } from './migracoes/1720000001007-AdicionarSnapshotEstruturaEnviosQuestionario';
import { AdicionarBibliotecaPerguntas1720000001008 } from './migracoes/1720000001008-AdicionarBibliotecaPerguntas';
import { VincularAgendamentoQuestionarioPaciente1720000001009 } from './migracoes/1720000001009-VincularAgendamentoQuestionarioPaciente';
import { AdicionarRascunhoEnviosQuestionario1720000001010 } from './migracoes/1720000001010-AdicionarRascunhoEnviosQuestionario';
import { AdicionarRevisaoHumanaIa1720000001011 } from './migracoes/1720000001011-AdicionarRevisaoHumanaIa';
import { IsolarIdempotenciaMobilePorPaciente1720000001012 } from './migracoes/1720000001012-IsolarIdempotenciaMobilePorPaciente';
import { AdicionarIndiceBuscaPacientes1720000001013 } from './migracoes/1720000001013-AdicionarIndiceBuscaPacientes';
import { ProtegerArquivosMidia1720000001014 } from './migracoes/1720000001014-ProtegerArquivosMidia';
import { AdicionarTeleconsultaAgenda1720000001015 } from './migracoes/1720000001015-AdicionarTeleconsultaAgenda';
import { CriarAvaliacoesAntropometricas1720000001016 } from './migracoes/1720000001016-CriarAvaliacoesAntropometricas';
import { CriarDocumentosEmitidos1720000001017 } from './migracoes/1720000001017-CriarDocumentosEmitidos';
import { CriptografarConteudoNotificacoes1720000001018 } from './migracoes/1720000001018-CriptografarConteudoNotificacoes';
import { AdicionarFinanceiroConsulta1720000001019 } from './migracoes/1720000001019-AdicionarFinanceiroConsulta';
import { CriarNotificacoesUsuario1720000001020 } from './migracoes/1720000001020-CriarNotificacoesUsuario';
import { CriarPlanosAlimentares1720000001021 } from './migracoes/1720000001021-CriarPlanosAlimentares';
import { CriarIntegracoesApiPublica1720000001022 } from './migracoes/1720000001022-CriarIntegracoesApiPublica';
import { CriarPerfisCadastroPaciente1720000001023 } from './migracoes/1720000001023-CriarPerfisCadastroPaciente';
import { CriarExamesEFotosClinicas1720000001024 } from './migracoes/1720000001024-CriarExamesEFotosClinicas';
import { VincularArquivosEvolucaoFotografica1720000001025 } from './migracoes/1720000001025-VincularArquivosEvolucaoFotografica';
import { CriarCondutasTerapeuticas1720000001026 } from './migracoes/1720000001026-CriarCondutasTerapeuticas';
import { AdicionarCicloVidaTenants1720000001027 } from './migracoes/1720000001027-AdicionarCicloVidaTenants';
import { GovernancaCatalogoMultifonte1720000001028 } from './migracoes/1720000001028-GovernancaCatalogoMultifonte';
import { AtivarLegadoTacoGovernado1720000001029 } from './migracoes/1720000001029-AtivarLegadoTacoGovernado';
import { EndurecerGovernancaCatalogo1720000001030 } from './migracoes/1720000001030-EndurecerGovernancaCatalogo';
import { CriarModelosPlanoAlimentar1720000001031 } from './migracoes/1720000001031-CriarModelosPlanoAlimentar';
import { LiberarSubstituicoesAoPaciente1720000001032 } from './migracoes/1720000001032-LiberarSubstituicoesAoPaciente';
import { CriarReceitasNutricionais1720000001033 } from './migracoes/1720000001033-CriarReceitasNutricionais';
import { ProtegerResolucaoAgendaPublica1720000001034 } from './migracoes/1720000001034-ProtegerResolucaoAgendaPublica';
import { CriarFiltrosSalvosPacientes1720000001035 } from './migracoes/1720000001035-CriarFiltrosSalvosPacientes';
import { CriarSessoesUsuario1720000001036 } from './migracoes/1720000001036-CriarSessoesUsuario';
import { CriarMfaEReautenticacao1720000001037 } from './migracoes/1720000001037-CriarMfaEReautenticacao';
import { TornarTrilhaAuditoriaImutavel1720000001038 } from './migracoes/1720000001038-TornarTrilhaAuditoriaImutavel';
import { AdicionarTarefaConcluidaNotificacoes1720000001039 } from './migracoes/1720000001039-AdicionarTarefaConcluidaNotificacoes';
import { AdicionarIdempotenciaMensagensNotificacao1720000001040 } from './migracoes/1720000001040-AdicionarIdempotenciaMensagensNotificacao';
import { AdicionarStatusEntregaWhatsapp1720000001041 } from './migracoes/1720000001041-AdicionarStatusEntregaWhatsapp';
import { CriptografarCamposResiduaisFase2611720000001042 } from './migracoes/1720000001042-CriptografarCamposResiduaisFase261';
import { AdicionarModeloRetencaoLgpdPacientes1720000001043 } from './migracoes/1720000001043-AdicionarModeloRetencaoLgpdPacientes';
import { AdicionarCategoriaMensagemNotificacao1720000001044 } from './migracoes/1720000001044-AdicionarCategoriaMensagemNotificacao';
import { ExpandirCategoriaArquivosMidia1720000001045 } from './migracoes/1720000001045-ExpandirCategoriaArquivosMidia';
import { AdicionarPrioridadeAcompanhamento1720000001046 } from './migracoes/1720000001046-AdicionarPrioridadeAcompanhamento';
import { EndurecerIntegridadeOverridePrioridade1720000001047 } from './migracoes/1720000001047-EndurecerIntegridadeOverridePrioridade';
import { AdicionarAutomacaoExecutadaNotificacoes1720000001048 } from './migracoes/1720000001048-AdicionarAutomacaoExecutadaNotificacoes';
import { CriarModelosEvolucaoClinica1720000001049 } from './migracoes/1720000001049-CriarModelosEvolucaoClinica';
import { CriarBibliotecaCondutas1720000001050 } from './migracoes/1720000001050-CriarBibliotecaCondutas';
import { AdicionarConsultaIdEntidadesClinicas1720000001051 } from './migracoes/1720000001051-AdicionarConsultaIdEntidadesClinicas';
import { CriarExpedientesETiposAtendimento1720000001052 } from './migracoes/1720000001052-CriarExpedientesETiposAtendimento';
import { CriarRecorrenciaConsulta1720000001053 } from './migracoes/1720000001053-CriarRecorrenciaConsulta';
import { CriarCatalogoMarcadoresExames1720000001054 } from './migracoes/1720000001054-CriarCatalogoMarcadoresExames';
import { AdicionarIndicesPerfilPacientes1720000001055 } from './migracoes/1720000001055-AdicionarIndicesPerfilPacientes';
import { AgendarLembretesMaterial1720000001056 } from './migracoes/1720000001056-AgendarLembretesMaterial';
import { CriarCalendarioFollowupsAgenda1720000001057 } from './migracoes/1720000001057-CriarCalendarioFollowupsAgenda';
import { CriarRespostaPortalPaciente1720000001058 } from './migracoes/1720000001058-CriarRespostaPortalPaciente';
import { AdicionarRevisaoDiarioRapido1720000001059 } from './migracoes/1720000001059-AdicionarRevisaoDiarioRapido';
import { VersionarModelosPlanoAlimentar1720000001060 } from './migracoes/1720000001060-VersionarModelosPlanoAlimentar';
import { AumentarPrecisaoComposicaoAlimentar1720000001061 } from './migracoes/1720000001061-AumentarPrecisaoComposicaoAlimentar';
import { CifrarDetalhesSolicitacoesLgpd1720000001062 } from './migracoes/1720000001062-CifrarDetalhesSolicitacoesLgpd';
import { CriarPermissoesIntegracaoProfissional1720000001063 } from './migracoes/1720000001063-CriarPermissoesIntegracaoProfissional';
import { AutorizarCompartilhamentoProgressoPortal1720000001064 } from './migracoes/1720000001064-AutorizarCompartilhamentoProgressoPortal';
import { ConfigurarResumosNotificacoes1720000001065 } from './migracoes/1720000001065-ConfigurarResumosNotificacoes';
import { UserActionLogOrm } from '../auditoria/user-action-log.orm';
import { ConsentimentoLgpdOrm } from '../lgpd/consentimento-lgpd.orm';
import { TombstoneExclusaoLgpdOrm } from '../lgpd/tombstone-exclusao-lgpd.orm';
import { OutboxEventoOrm } from '../outbox/outbox-evento.orm';
import { AgendaConsultaOrm } from '../../modulos/agenda/infraestrutura/agenda-consulta.orm';
import { PoliticaFollowupAgendaOrm } from '../../modulos/agenda/infraestrutura/politica-followup-agenda.orm';
import { OcorrenciaFollowupAgendaOrm } from '../../modulos/agenda/infraestrutura/ocorrencia-followup-agenda.orm';
import { ConversaPortalPacienteOrm, MensagemPortalPacienteOrm } from '../../modulos/pacientes/infraestrutura/conversa-portal-paciente.orm';
import { PacoteSessaoOrm } from '../../modulos/agenda/infraestrutura/pacote-sessao.orm';
import { RegistroFinanceiroOrm } from '../../modulos/agenda/infraestrutura/registro-financeiro.orm';
import { AgendaBloqueioExternoOrm } from '../../modulos/agenda/infraestrutura/agenda-bloqueio-externo.orm';
import { AgendaBloqueioManualOrm } from '../../modulos/agenda/infraestrutura/agenda-bloqueio-manual.orm';
import { AgendaLinkPublicoOrm } from '../../modulos/agenda/infraestrutura/agenda-link-publico.orm';
import { AgendaSolicitacaoOrm } from '../../modulos/agenda/infraestrutura/agenda-solicitacao.orm';
import { ExpedienteProfissionalOrm } from '../../modulos/agenda/infraestrutura/expediente-profissional.orm';
import { TipoAtendimentoOrm } from '../../modulos/agenda/infraestrutura/tipo-atendimento.orm';
import { AgendaRecorrenciaOrm } from '../../modulos/agenda/infraestrutura/agenda-recorrencia.orm';
import { GoogleCanalWatchOrm } from '../../modulos/agenda/infraestrutura/google-canal-watch.orm';
import { ProfissionalGoogleConexaoOrm } from '../../modulos/agenda/infraestrutura/profissional-google-conexao.orm';
import { SessaoUsuarioOrm } from '../../modulos/auth/infraestrutura/sessao-usuario.orm';
import { RefreshTokenOrm } from '../../modulos/auth/infraestrutura/refresh-token.orm';
import { TokenRedefinicaoSenhaOrm } from '../../modulos/auth/infraestrutura/token-redefinicao-senha.orm';
import { MfaFatorUsuarioOrm } from '../../modulos/auth/infraestrutura/mfa-fator-usuario.orm';
import { MfaCodigoRecuperacaoOrm } from '../../modulos/auth/infraestrutura/mfa-codigo-recuperacao.orm';
import { MfaDesafioOrm } from '../../modulos/auth/infraestrutura/mfa-desafio.orm';
import { CanalNotificacaoOrm } from '../../modulos/comunicacoes/infraestrutura/canal-notificacao.orm';
import { MensagemNotificacaoOrm } from '../../modulos/comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { NotificacaoOrm } from '../../modulos/notificacoes/infraestrutura/notificacao.orm';
import { PreferenciaNotificacaoUsuarioOrm } from '../../modulos/notificacoes/infraestrutura/preferencia-notificacao-usuario.orm';
import { ResumoNotificacaoUsuarioOrm } from '../../modulos/notificacoes/infraestrutura/resumo-notificacao-usuario.orm';
import { TemplateMensagemOrm } from '../../modulos/comunicacoes/infraestrutura/template-mensagem.orm';
import { ExecucaoRegraOrm } from '../../modulos/automacoes/infraestrutura/execucao-regra.orm';
import { RegraAutomacaoOrm } from '../../modulos/automacoes/infraestrutura/regra-automacao.orm';
import { AnaliseSentimentoOrm } from '../../modulos/ia/infraestrutura/analise-sentimento.orm';
import { ReconhecimentoAlimentarOrm } from '../../modulos/ia/infraestrutura/reconhecimento-alimentar.orm';
import { TranscricaoMidiaOrm } from '../../modulos/ia/infraestrutura/transcricao-midia.orm';
import { EnvioMaterialPacienteOrm } from '../../modulos/materiais/infraestrutura/envio-material-paciente.orm';
import { MaterialEducativoOrm } from '../../modulos/materiais/infraestrutura/material-educativo.orm';
import { BadgeOrm } from '../../modulos/gamificacao/infraestrutura/badge.orm';
import { CirculoPacientesOrm } from '../../modulos/gamificacao/infraestrutura/circulo-pacientes.orm';
import { DesafioOrm } from '../../modulos/gamificacao/infraestrutura/desafio.orm';
import { MembroCirculoOrm } from '../../modulos/gamificacao/infraestrutura/membro-circulo.orm';
import { ModeracaoPostOrm } from '../../modulos/gamificacao/infraestrutura/moderacao-post.orm';
import { PacienteBadgeOrm } from '../../modulos/gamificacao/infraestrutura/paciente-badge.orm';
import { ParticipacaoDesafioOrm } from '../../modulos/gamificacao/infraestrutura/participacao-desafio.orm';
import { PostComunidadeOrm } from '../../modulos/gamificacao/infraestrutura/post-comunidade.orm';
import { AcompanhanteOrm } from '../../modulos/mobile/infraestrutura/acompanhante.orm';
import { ArquivoMidiaOrm } from '../../modulos/mobile/infraestrutura/arquivo-midia.orm';
import { LogDiarioRapidoOrm } from '../../modulos/mobile/infraestrutura/log-diario-rapido.orm';
import { SincronizacaoMobileOrm } from '../../modulos/mobile/infraestrutura/sincronizacao-mobile.orm';
import { ConvitePacienteOrm } from '../../modulos/pacientes/infraestrutura/convite-paciente.orm';
import { AcompanhamentoTarefaOrm } from '../../modulos/pacientes/infraestrutura/acompanhamento-tarefa.orm';
import { PrioridadeAcompanhamentoPacienteOrm } from '../../modulos/pacientes/infraestrutura/prioridade-acompanhamento-paciente.orm';
import { PrioridadeAcompanhamentoHistoricoOrm } from '../../modulos/pacientes/infraestrutura/prioridade-acompanhamento-historico.orm';
import { EvolucaoClinicaOrm } from '../../modulos/pacientes/infraestrutura/evolucao-clinica.orm';
import { ModeloEvolucaoClinicaOrm } from '../../modulos/pacientes/infraestrutura/modelo-evolucao-clinica.orm';
import { AvaliacaoAntropometricaOrm } from '../../modulos/pacientes/infraestrutura/avaliacao-antropometrica.orm';
import { DocumentoEmitidoOrm } from '../../modulos/pacientes/infraestrutura/documento-emitido.orm';
import { PacienteOrm } from '../../modulos/pacientes/infraestrutura/paciente.orm';
import { PerfilCadastroPacienteOrm } from '../../modulos/pacientes/infraestrutura/perfil-cadastro-paciente.orm';
import { ColetaExameLaboratorialOrm } from '../../modulos/pacientes/infraestrutura/coleta-exame-laboratorial.orm';
import { MarcadorExameLaboratorialOrm } from '../../modulos/pacientes/infraestrutura/marcador-exame-laboratorial.orm';
import { CatalogoMarcadorExameOrm } from '../../modulos/pacientes/infraestrutura/catalogo-marcador-exame.orm';
import { ConsentimentoEvolucaoFotograficaOrm } from '../../modulos/pacientes/infraestrutura/consentimento-evolucao-fotografica.orm';
import { EvolucaoFotograficaOrm } from '../../modulos/pacientes/infraestrutura/evolucao-fotografica.orm';
import { EvolucaoFotograficaArquivoOrm } from '../../modulos/pacientes/infraestrutura/evolucao-fotografica-arquivo.orm';
import { CondutaTerapeuticaOrm } from '../../modulos/pacientes/infraestrutura/conduta-terapeutica.orm';
import { BibliotecaCondutaOrm } from '../../modulos/pacientes/infraestrutura/biblioteca-conduta.orm';
import { CondutaTerapeuticaVersaoOrm } from '../../modulos/pacientes/infraestrutura/conduta-terapeutica-versao.orm';
import { FiltroSalvoPacienteOrm } from '../../modulos/pacientes/infraestrutura/filtro-salvo-paciente.orm';
import { ProfissionalOrm } from '../../modulos/profissionais/infraestrutura/profissional.orm';
import { AgendamentoQuestionarioOrm } from '../../modulos/questionarios/infraestrutura/agendamento-questionario.orm';
import { CategoriaPerguntaOrm } from '../../modulos/questionarios/infraestrutura/categoria-pergunta.orm';
import { EnvioQuestionarioOrm } from '../../modulos/questionarios/infraestrutura/envio-questionario.orm';
import { OpcaoPerguntaOrm } from '../../modulos/questionarios/infraestrutura/opcao-pergunta.orm';
import { PerguntaOrm } from '../../modulos/questionarios/infraestrutura/pergunta.orm';
import { QuestionarioOrm } from '../../modulos/questionarios/infraestrutura/questionario.orm';
import { RespostaCheckinOrm } from '../../modulos/questionarios/infraestrutura/resposta-checkin.orm';
import { RespostaValorOrm } from '../../modulos/questionarios/infraestrutura/resposta-valor.orm';
import { TenantConfiguracaoOrm } from '../../modulos/tenancy/infraestrutura/tenant-configuracao.orm';
import { TenantOrm } from '../../modulos/tenancy/infraestrutura/tenant.orm';
import { UsuarioOrm } from '../../modulos/usuarios/infraestrutura/usuario.orm';
import { DashboardAlertaOcultoOrm } from '../../modulos/dashboard/infraestrutura/dashboard-alerta-oculto.orm';
import { AlimentoComposicaoOrm } from '../../modulos/planos-alimentares/infraestrutura/alimento-composicao.orm';
import { CatalogoComposicaoAlimentoOrm } from '../../modulos/planos-alimentares/infraestrutura/catalogo-composicao-alimento.orm';
import { ApiChaveOrm } from '../../modulos/integracoes/infraestrutura/api-chave.orm';
import { WebhookAssinaturaOrm } from '../../modulos/integracoes/infraestrutura/webhook-assinatura.orm';
import { WebhookEntregaOrm } from '../../modulos/integracoes/infraestrutura/webhook-entrega.orm';
import { PermissaoIntegracaoProfissionalOrm } from '../../modulos/integracoes/infraestrutura/permissao-integracao-profissional.orm';
import { FonteComposicaoAlimentoOrm } from '../../modulos/planos-alimentares/infraestrutura/fonte-composicao-alimento.orm';
import { PlanoAlimentarItemOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar-item.orm';
import { PlanoAlimentarRefeicaoOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar-refeicao.orm';
import { PlanoAlimentarEscolhaPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar-escolha-paciente.orm';
import { PlanoAlimentarSubstituicaoOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar-substituicao.orm';
import { PlanoAlimentarVersaoOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar-versao.orm';
import { PlanoAlimentarOrm } from '../../modulos/planos-alimentares/infraestrutura/plano-alimentar.orm';
import { ModeloPlanoAlimentarOrm } from '../../modulos/planos-alimentares/infraestrutura/modelo-plano-alimentar.orm';
import { RevisaoModeloPlanoAlimentarOrm } from '../../modulos/planos-alimentares/infraestrutura/revisao-modelo-plano-alimentar.orm';
import { ReceitaNutricionalOrm } from '../../modulos/planos-alimentares/infraestrutura/receita-nutricional.orm';
import { CompartilhamentoReceitaNutricionalOrm } from '../../modulos/planos-alimentares/infraestrutura/compartilhamento-receita-nutricional.orm';
import { EntregaCompartilhamentoReceitaOrm } from '../../modulos/planos-alimentares/infraestrutura/entrega-compartilhamento-receita.orm';
import { PreferenciaCompartilhamentoReceitaOrm } from '../../modulos/planos-alimentares/infraestrutura/preferencia-compartilhamento-receita.orm';
import { SubscriptionPushPacienteOrm } from '../../modulos/planos-alimentares/infraestrutura/subscription-push-paciente.orm';
import { CompartilharReceitasNutricionais1720000001066 } from './migracoes/1720000001066-CompartilharReceitasNutricionais';
import { AdicionarEncaminhamentoDocumento1720000001067 } from './migracoes/1720000001067-AdicionarEncaminhamentoDocumento';

function criarConexaoBanco() {
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    const sslMode = url.searchParams.get('sslmode');

    return {
      host: url.hostname,
      port: Number(url.port || 5432),
      username: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\//, '')),
      ssl: criarConfiguracaoSslPostgres(sslMode)
    };
  }

  return {
    host: process.env.BANCO_HOST ?? 'localhost',
    port: Number(process.env.BANCO_PORTA ?? 5432),
    username: process.env.BANCO_USUARIO ?? 'octaclin',
    password: process.env.BANCO_SENHA ?? 'octaclin_local',
    database: process.env.BANCO_NOME ?? 'octaclin',
    ssl: criarConfiguracaoSslPostgres()
  };
}

function inteiroConfiguracao(nome: string, padrao: number, minimo: number, maximo: number): number {
  const valor = process.env[nome]?.trim();
  if (!valor) return padrao;

  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < minimo || numero > maximo) {
    throw new Error(`${nome} deve ser um inteiro entre ${minimo} e ${maximo}.`);
  }
  return numero;
}

function criarOpcoesPoolPostgres() {
  return {
    max: inteiroConfiguracao('BANCO_POOL_MAX', 10, 1, 50),
    connectionTimeoutMillis: inteiroConfiguracao('BANCO_POOL_CONNECTION_TIMEOUT_MS', 5000, 100, 60000),
    idleTimeoutMillis: inteiroConfiguracao('BANCO_POOL_IDLE_TIMEOUT_MS', 30000, 1000, 300000)
  };
}

function executarMigracoesNoBoot(): boolean {
  const valor = process.env.BANCO_EXECUTAR_MIGRACOES;
  if (valor === undefined) return false;
  if (valor === 'true') return true;
  if (valor === 'false') return false;

  throw new Error('BANCO_EXECUTAR_MIGRACOES deve ser "true" ou "false".');
}

export function criarOpcoesTypeOrm(): TypeOrmModuleOptions & DataSourceOptions {
  const conexao = criarConexaoBanco();

  return {
    type: 'postgres',
    ...conexao,
    entities: [
      ConcessaoPermissaoUsuarioOrm,
      DelegacaoCarteiraProfissionalOrm,
      VinculoRepresentacaoPacienteOrm,
      RegistroAnaliseFactualOrm,
      RestricaoPacienteOrm,
      RevisaoRestricaoPacienteOrm,
      AvaliacaoRestricoesPacienteOrm,
      RevisaoAvaliacaoRestricoesOrm,
      ReconfirmacaoRestricoesOrm,
      SolicitacaoRestricaoPacienteOrm,
      MapeamentoAlimentoAlvoLocalOrm,
      TenantOrm,
      TenantConfiguracaoOrm,
      UsuarioOrm,
      RefreshTokenOrm,
      SessaoUsuarioOrm,
      TokenRedefinicaoSenhaOrm,
      MfaFatorUsuarioOrm,
      MfaCodigoRecuperacaoOrm,
      MfaDesafioOrm,
      ConsentimentoLgpdOrm,
      TombstoneExclusaoLgpdOrm,
      ProfissionalOrm,
      PacienteOrm,
      PerfilCadastroPacienteOrm,
      ColetaExameLaboratorialOrm,
      MarcadorExameLaboratorialOrm,
      CatalogoMarcadorExameOrm,
      ConsentimentoEvolucaoFotograficaOrm,
      EvolucaoFotograficaOrm,
      EvolucaoFotograficaArquivoOrm,
      CondutaTerapeuticaOrm,
      BibliotecaCondutaOrm,
      CondutaTerapeuticaVersaoOrm,
      ConvitePacienteOrm,
      AcompanhamentoTarefaOrm,
      PrioridadeAcompanhamentoPacienteOrm,
      PrioridadeAcompanhamentoHistoricoOrm,
      EvolucaoClinicaOrm,
      ModeloEvolucaoClinicaOrm,
      GestacaoPacienteOrm,
      ReferenciaGestacaoOrm,
      ConsentimentoGestacaoOrm,
      AvaliacaoAntropometricaOrm,
      DocumentoEmitidoOrm,
      FiltroSalvoPacienteOrm,
      CategoriaPerguntaOrm,
      QuestionarioOrm,
      PerguntaOrm,
      OpcaoPerguntaOrm,
      AgendamentoQuestionarioOrm,
      EnvioQuestionarioOrm,
      RespostaCheckinOrm,
      RespostaValorOrm,
      CanalNotificacaoOrm,
      TemplateMensagemOrm,
      MensagemNotificacaoOrm,
      NotificacaoOrm,
      PreferenciaNotificacaoUsuarioOrm,
      ResumoNotificacaoUsuarioOrm,
      AgendaConsultaOrm,
      PoliticaFollowupAgendaOrm,
      OcorrenciaFollowupAgendaOrm,
      ConversaPortalPacienteOrm,
      MensagemPortalPacienteOrm,
      PacoteSessaoOrm,
      RegistroFinanceiroOrm,
      ProfissionalGoogleConexaoOrm,
      GoogleCanalWatchOrm,
      AgendaBloqueioExternoOrm,
      AgendaBloqueioManualOrm,
      AgendaLinkPublicoOrm,
      AgendaSolicitacaoOrm,
      ExpedienteProfissionalOrm,
      TipoAtendimentoOrm,
      AgendaRecorrenciaOrm,
      RegraAutomacaoOrm,
      ExecucaoRegraOrm,
      AnaliseSentimentoOrm,
      ReconhecimentoAlimentarOrm,
      TranscricaoMidiaOrm,
      MaterialEducativoOrm,
      EnvioMaterialPacienteOrm,
      CirculoPacientesOrm,
      MembroCirculoOrm,
      PostComunidadeOrm,
      ModeracaoPostOrm,
      DesafioOrm,
      ParticipacaoDesafioOrm,
      BadgeOrm,
      PacienteBadgeOrm,
      ConsentimentoConquistaOrm,
      ComentarioComunidadeOrm,
      CurtidaComunidadeOrm,
      DenunciaComunidadeOrm,
      RevisaoPublicacaoOrm,
      ComandoGamificacaoOrm,
      LogDiarioRapidoOrm,
      ArquivoMidiaOrm,
      AcompanhanteOrm,
      SincronizacaoMobileOrm,
      DashboardAlertaOcultoOrm,
      PlanoAlimentarOrm,
      PlanoAlimentarVersaoOrm,
      PlanoAlimentarRefeicaoOrm,
      PlanoAlimentarItemOrm,
      PlanoAlimentarSubstituicaoOrm,
      PlanoAlimentarEscolhaPacienteOrm,
      ModeloPlanoAlimentarOrm,
      RevisaoModeloPlanoAlimentarOrm,
      ReceitaNutricionalOrm,
      CompartilhamentoReceitaNutricionalOrm,
      EntregaCompartilhamentoReceitaOrm,
      PreferenciaCompartilhamentoReceitaOrm,
      SubscriptionPushPacienteOrm,
      CatalogoComposicaoAlimentoOrm,
      FonteComposicaoAlimentoOrm,
      AlimentoComposicaoOrm,
      MedidaCaseiraOrm,
      AlimentoPersonalizadoOrm,
      GrupoSubstituicoesOrm,
      FavoritoGrupoSubstituicoesOrm,
      FavoritoAlimentoOrm,
      UserActionLogOrm,
      OutboxEventoOrm,
      ApiChaveOrm,
      WebhookAssinaturaOrm,
      WebhookEntregaOrm,
      PermissaoIntegracaoProfissionalOrm
    ],
    migrations: [
      CriarFundacaoOctaClin1720000000000,
      CriarAgendaConsultas1720000000100,
      CriarConvitesPacienteAcesso1720000000200,
      CriarTokensRedefinicaoSenha1720000000300,
      CriarEvolucoesClinicas1720000000400,
      CriarAcompanhamentoTarefas1720000000500,
      CriarMateriaisEducativos1720000000600,
      CorrigeConstraintRoleUsuarios1720000000700,
      CriarSincronizacaoGoogleAgenda1720000000800,
      AdicionaTokenCanalWatchGoogleAgenda1720000000900,
      AdicionaContadorFalhasSincronizacaoGoogleAgenda1720000000901,
      ForcaRenovacaoCanaisWatchSemToken1720000000902,
      CriarAgendamentoPublico1720000001000,
      CorrigeAgendamentoPublicoPosMigracaoInicial1720000001001,
      AdicionarDesfechosConsultaAgenda1720000001002,
      AdicionarRevisaoClinicaEnviosQuestionario1720000001003,
      CriarAlertasOcultosDashboardClinico1720000001004,
      ProtegerCanaisWatchGoogleAgenda1720000001005,
      CriarBloqueiosManuaisAgenda1720000001006,
      AdicionarSnapshotEstruturaEnviosQuestionario1720000001007,
      AdicionarBibliotecaPerguntas1720000001008,
      VincularAgendamentoQuestionarioPaciente1720000001009,
      AdicionarRascunhoEnviosQuestionario1720000001010,
      AdicionarRevisaoHumanaIa1720000001011,
      IsolarIdempotenciaMobilePorPaciente1720000001012,
      AdicionarIndiceBuscaPacientes1720000001013,
      ProtegerArquivosMidia1720000001014,
      AdicionarTeleconsultaAgenda1720000001015,
      CriarAvaliacoesAntropometricas1720000001016,
      CriarDocumentosEmitidos1720000001017,
      CriptografarConteudoNotificacoes1720000001018,
      AdicionarFinanceiroConsulta1720000001019,
      CriarNotificacoesUsuario1720000001020,
        CriarPlanosAlimentares1720000001021,
        CriarIntegracoesApiPublica1720000001022,
        CriarPerfisCadastroPaciente1720000001023,
        CriarExamesEFotosClinicas1720000001024,
        VincularArquivosEvolucaoFotografica1720000001025,
        CriarCondutasTerapeuticas1720000001026,
        AdicionarCicloVidaTenants1720000001027,
        GovernancaCatalogoMultifonte1720000001028,
        AtivarLegadoTacoGovernado1720000001029,
        EndurecerGovernancaCatalogo1720000001030,
        CriarModelosPlanoAlimentar1720000001031,
        LiberarSubstituicoesAoPaciente1720000001032,
        CriarReceitasNutricionais1720000001033,
        ProtegerResolucaoAgendaPublica1720000001034,
        CriarFiltrosSalvosPacientes1720000001035,
        CriarSessoesUsuario1720000001036,
        CriarMfaEReautenticacao1720000001037,
        TornarTrilhaAuditoriaImutavel1720000001038,
        AdicionarTarefaConcluidaNotificacoes1720000001039,
        AdicionarIdempotenciaMensagensNotificacao1720000001040,
        AdicionarStatusEntregaWhatsapp1720000001041,
        CriptografarCamposResiduaisFase2611720000001042,
        AdicionarModeloRetencaoLgpdPacientes1720000001043,
        AdicionarCategoriaMensagemNotificacao1720000001044,
        ExpandirCategoriaArquivosMidia1720000001045,
        AdicionarPrioridadeAcompanhamento1720000001046,
        EndurecerIntegridadeOverridePrioridade1720000001047,
        AdicionarAutomacaoExecutadaNotificacoes1720000001048,
        CriarModelosEvolucaoClinica1720000001049,
        CriarBibliotecaCondutas1720000001050,
        AdicionarConsultaIdEntidadesClinicas1720000001051,
        CriarExpedientesETiposAtendimento1720000001052,
        CriarRecorrenciaConsulta1720000001053,
        CriarCatalogoMarcadoresExames1720000001054,
        AdicionarIndicesPerfilPacientes1720000001055,
        AgendarLembretesMaterial1720000001056,
        CriarCalendarioFollowupsAgenda1720000001057,
        CriarRespostaPortalPaciente1720000001058,
        AdicionarRevisaoDiarioRapido1720000001059,
        VersionarModelosPlanoAlimentar1720000001060,
        AumentarPrecisaoComposicaoAlimentar1720000001061,
        CifrarDetalhesSolicitacoesLgpd1720000001062,
        CriarPermissoesIntegracaoProfissional1720000001063,
        AutorizarCompartilhamentoProgressoPortal1720000001064,
        ConfigurarResumosNotificacoes1720000001065,
        CompartilharReceitasNutricionais1720000001066,
        AdicionarEncaminhamentoDocumento1720000001067,
        AcompanhamentoGestacional1720000001068,
        ProtegerRetencaoAvaliacoes1720000001069,
        PilotoGamificacao1720000001070,
        RascunhosClinicos1720000001071,
        ApresentacaoPlanos1720000001072,
        EdicaoPlanos1720000001073,
        AtivacaoPlanos1720000001074,
        MedidasCaseiras1720000001075,
        AlimentosPersonalizados1720000001076,
        FavoritosAlimentosProfissional1720000001077,
        GruposSubstituicoes1720000001078,
        PreferenciasEquivalencia1720000001079,
        MetadadosReceitasNutricionais1720000001080,
        RegistrosAnalisesFactuais1720000001081,
        RegistrosFactuaisAppendOnly1720000001082,
        RestricoesAlimentares1720000001083,
        ConcessoesPermissaoUsuario1720000001084,
        DelegacoesCarteiraEVinculosRepresentacao1720000001085,
        ContaUnicaPaciente1720000001086,
        IndicesConsultaRespostasQuestionario1720000001087,
        ControleAgendamentosQuestionario1720000001088,
        AvisoLogicoMensagensNotificacao1720000001089,
        EstadoGoogleConsulta1720000001090,
        MotivoRevogacaoAcessoAlterado1720000001091,
        DeduplicacaoDescarteWebhook1720000001092,
        LimparDadosFichaEliminada1720000001093,
        BaseLegalGuardaProntuario1720000001094,
        RegistrosFinanceiros1720000001096,
        RemocoesGoogleAgenda1720000001097,
        DestinosGoogleConsulta1720000001098,
        ConferenciaAnexosFicha1720000001099,
        EnviosGoogleAgenda1720000001100
      ],
    migrationsRun: executarMigracoesNoBoot(),
    synchronize: false,
    // Queries e erros podem conter parâmetros clínicos ou identificadores em
    // qualquer ambiente; o logger padrão do TypeORM não os redige.
    logging: false,
    extra: criarOpcoesPoolPostgres()
  };
}
