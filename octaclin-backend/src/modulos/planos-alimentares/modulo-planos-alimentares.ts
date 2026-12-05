import { ControladorConsultaTeorCatalogo } from './apresentacao/controlador-consulta-teor-catalogo';
import { ServicoConsultaTeorCatalogo } from './aplicacao/servico-consulta-teor-catalogo';
import { ControladorRegistrosFactuais } from './apresentacao/controlador-registros-factuais';
import { ServicoRegistrosAnaliseFactual } from './aplicacao/servico-registros-analise-factual';
import { RegistroAnaliseFactualOrm } from './infraestrutura/registro-analise-factual.orm';
import { ServicoEquivalenciasPlano } from './aplicacao/servico-equivalencias-plano';
import { ServicoPreferenciasEquivalencia } from './aplicacao/servico-preferencias-equivalencia';
import { ControladorEquivalenciasPlano, ControladorPreferenciasEquivalencia } from './apresentacao/controlador-equivalencias-plano';
import { GrupoSubstituicoesOrm, FavoritoGrupoSubstituicoesOrm } from './infraestrutura/grupo-substituicoes.orm';
import { ServicoGruposSubstituicoes } from './aplicacao/servico-grupos-substituicoes';
import { FontesGruposSubstituicoes } from './aplicacao/fontes-grupos-substituicoes';
import { ControladorGruposSubstituicoes, ControladorAdministracaoGrupos } from './apresentacao/controlador-grupos-substituicoes';
import { AlimentoPersonalizadoOrm } from './infraestrutura/alimento-personalizado.orm';
import { ServicoAlimentosPersonalizados } from './aplicacao/servico-alimentos-personalizados';
import { ControladorAlimentosPersonalizados } from './apresentacao/controlador-alimentos-personalizados';
import { ControladorFavoritosAlimentos } from './apresentacao/controlador-favoritos-alimentos';
import { ServicoFavoritosAlimentos } from './aplicacao/servico-favoritos-alimentos';
import { FavoritoAlimentoOrm } from './infraestrutura/favorito-alimento.orm';
import { ControladorMedidasCaseiras, ControladorMedidasCaseirasPersonalizadas } from './apresentacao/controlador-medidas-caseiras';
import { ServicoMedidasCaseiras } from './aplicacao/servico-medidas-caseiras';
import { MedidaCaseiraOrm } from './infraestrutura/medida-caseira.orm';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserActionLogOrm } from '../../infraestrutura/auditoria/user-action-log.orm';
import { CriptografiaDadosSensiveis } from '../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { MensagemNotificacaoOrm } from '../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { OutboxEventoOrm } from '../../infraestrutura/outbox/outbox-evento.orm';
import { ModuloAuth } from '../auth/modulo-auth';
import { AvaliacaoAntropometricaOrm } from '../pacientes/infraestrutura/avaliacao-antropometrica.orm';
import { LogDiarioRapidoOrm } from '../mobile/infraestrutura/log-diario-rapido.orm';
import { PacienteOrm } from '../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../profissionais/infraestrutura/profissional.orm';
import { EnvioQuestionarioOrm } from '../questionarios/infraestrutura/envio-questionario.orm';
import { ModuloTenancy } from '../tenancy/modulo-tenancy';
import { ServicoModelosPlanoAlimentar } from './aplicacao/servico-modelos-plano-alimentar';
import { ServicoPlanosAlimentares } from './aplicacao/servico-planos-alimentares';
import { ServicoReceitasNutricionais } from './aplicacao/servico-receitas-nutricionais';
import { ServicoPorcionamentoReceita } from './aplicacao/servico-porcionamento-receita';
import { ServicoCompartilhamentoReceitas } from './aplicacao/servico-compartilhamento-receitas';
import {
  ControladorCatalogoAlimentos,
  ControladorModelosPlanoAlimentar,
  ControladorPlanosAlimentares,
  ControladorReceitasNutricionais
} from './apresentacao/controlador-planos-alimentares';
import { AlimentoComposicaoOrm } from './infraestrutura/alimento-composicao.orm';
import { CatalogoComposicaoAlimentoOrm } from './infraestrutura/catalogo-composicao-alimento.orm';
import { FonteComposicaoAlimentoOrm } from './infraestrutura/fonte-composicao-alimento.orm';
import { PlanoAlimentarItemOrm } from './infraestrutura/plano-alimentar-item.orm';
import { PlanoAlimentarRefeicaoOrm } from './infraestrutura/plano-alimentar-refeicao.orm';
import { PlanoAlimentarEscolhaPacienteOrm } from './infraestrutura/plano-alimentar-escolha-paciente.orm';
import { PlanoAlimentarSubstituicaoOrm } from './infraestrutura/plano-alimentar-substituicao.orm';
import { PlanoAlimentarVersaoOrm } from './infraestrutura/plano-alimentar-versao.orm';
import { ModeloPlanoAlimentarOrm } from './infraestrutura/modelo-plano-alimentar.orm';
import { RevisaoModeloPlanoAlimentarOrm } from './infraestrutura/revisao-modelo-plano-alimentar.orm';
import { PlanoAlimentarOrm } from './infraestrutura/plano-alimentar.orm';
import { ReceitaNutricionalOrm } from './infraestrutura/receita-nutricional.orm';
import { CompartilhamentoReceitaNutricionalOrm } from './infraestrutura/compartilhamento-receita-nutricional.orm';
import { EntregaCompartilhamentoReceitaOrm } from './infraestrutura/entrega-compartilhamento-receita.orm';
import { PreferenciaCompartilhamentoReceitaOrm } from './infraestrutura/preferencia-compartilhamento-receita.orm';
import { SubscriptionPushPacienteOrm } from './infraestrutura/subscription-push-paciente.orm';
import { ModuloComunicacoes } from '../comunicacoes/modulo-comunicacoes';
import { ProcessadorCompartilhamentoReceitas } from './aplicacao/processador-compartilhamento-receitas';
import { deveExecutarProcessadores } from '../../infraestrutura/processamento/papel-processo';
import { ModuloRestricoes } from './modulo-restricoes';
import { ConferenciaRestricoesPublicacao } from './aplicacao/conferencia-restricoes-publicacao';

const processadoresCompartilhamento = deveExecutarProcessadores() ? [ProcessadorCompartilhamentoReceitas] : [];

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RegistroAnaliseFactualOrm,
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
      PacienteOrm,
      AvaliacaoAntropometricaOrm,
      LogDiarioRapidoOrm,
      EnvioQuestionarioOrm,
      ProfissionalOrm,
      UserActionLogOrm,
      MensagemNotificacaoOrm,
      OutboxEventoOrm,
      CompartilhamentoReceitaNutricionalOrm,
      EntregaCompartilhamentoReceitaOrm,
      PreferenciaCompartilhamentoReceitaOrm,
      SubscriptionPushPacienteOrm
    ]),
    ModuloTenancy,
    ModuloAuth,
    ModuloComunicacoes,
    ModuloRestricoes
  ],
  controllers: [
    ControladorConsultaTeorCatalogo,
    ControladorRegistrosFactuais,
    ControladorEquivalenciasPlano,
    ControladorPreferenciasEquivalencia,
    ControladorPlanosAlimentares,
    ControladorCatalogoAlimentos,
    ControladorMedidasCaseiras,
    ControladorMedidasCaseirasPersonalizadas,
    ControladorAlimentosPersonalizados,
    ControladorFavoritosAlimentos,
    ControladorGruposSubstituicoes,
    ControladorAdministracaoGrupos,
    ControladorModelosPlanoAlimentar,
    ControladorReceitasNutricionais
  ],
  providers: [
    ServicoConsultaTeorCatalogo,
    ServicoRegistrosAnaliseFactual,
    ServicoEquivalenciasPlano,
    ServicoPreferenciasEquivalencia,
    ServicoPlanosAlimentares,
    ServicoMedidasCaseiras,
    ServicoAlimentosPersonalizados,
    ServicoFavoritosAlimentos,
    ServicoGruposSubstituicoes,
    FontesGruposSubstituicoes,
    ServicoModelosPlanoAlimentar,
    ServicoReceitasNutricionais,
    ServicoPorcionamentoReceita,
    ServicoCompartilhamentoReceitas,
    CriptografiaDadosSensiveis,
    ConferenciaRestricoesPublicacao,
    ...processadoresCompartilhamento
  ],
  exports: [
    ServicoPlanosAlimentares,
    ServicoMedidasCaseiras,
    ServicoAlimentosPersonalizados,
    ServicoModelosPlanoAlimentar,
    ServicoReceitasNutricionais,
    ServicoCompartilhamentoReceitas
  ]
})
export class ModuloPlanosAlimentares {}
