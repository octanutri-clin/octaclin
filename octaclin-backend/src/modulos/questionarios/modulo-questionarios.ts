import { ControladorRespostasPaginadas } from './apresentacao/controlador-respostas-paginadas';
import { ServicoRespostasPaginadas } from './aplicacao/servico-respostas-paginadas';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServicoAuditoria } from '../../infraestrutura/auditoria/servico-auditoria';
import { UserActionLogOrm } from '../../infraestrutura/auditoria/user-action-log.orm';
import { ModuloAuth } from '../auth/modulo-auth';
import { AgendaConsultaOrm } from '../agenda/infraestrutura/agenda-consulta.orm';
import { PacienteOrm } from '../pacientes/infraestrutura/paciente.orm';
import { TenantOrm } from '../tenancy/infraestrutura/tenant.orm';
import { ModuloTenancy } from '../tenancy/modulo-tenancy';
import { ModuloMobile } from '../mobile/modulo-mobile';
import { ServicoQuestionarios } from './aplicacao/servico-questionarios';
import { ServicoRevisaoFormularios } from './aplicacao/servico-revisao-formularios';
import { CriptografiaDadosSensiveis } from '../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { deveExecutarProcessadores } from '../../infraestrutura/processamento/papel-processo';
import { ProcessadorAgendamentosQuestionario } from './aplicacao/processador-agendamentos';
import { ControladorFormulariosPublicos } from './apresentacao/controlador-formularios-publicos';
import { ControladorQuestionarios } from './apresentacao/controlador-questionarios';
import { AgendamentoQuestionarioOrm } from './infraestrutura/agendamento-questionario.orm';
import { CategoriaPerguntaOrm } from './infraestrutura/categoria-pergunta.orm';
import { EnvioQuestionarioOrm } from './infraestrutura/envio-questionario.orm';
import { OpcaoPerguntaOrm } from './infraestrutura/opcao-pergunta.orm';
import { PerguntaOrm } from './infraestrutura/pergunta.orm';
import { QuestionarioOrm } from './infraestrutura/questionario.orm';
import { RespostaCheckinOrm } from './infraestrutura/resposta-checkin.orm';
import { RespostaValorOrm } from './infraestrutura/resposta-valor.orm';

const processadores = deveExecutarProcessadores() ? [ProcessadorAgendamentosQuestionario] : [];

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TenantOrm,
      AgendaConsultaOrm,
      PacienteOrm,
      CategoriaPerguntaOrm,
      QuestionarioOrm,
      PerguntaOrm,
      OpcaoPerguntaOrm,
      AgendamentoQuestionarioOrm,
      EnvioQuestionarioOrm,
      RespostaCheckinOrm,
      RespostaValorOrm,
      UserActionLogOrm
    ]),
    ModuloAuth,
    ModuloTenancy,
    ModuloMobile
  ],
  controllers: [ControladorRespostasPaginadas, ControladorQuestionarios, ControladorFormulariosPublicos],
  providers: [ServicoRespostasPaginadas, ServicoQuestionarios, ServicoRevisaoFormularios, CriptografiaDadosSensiveis, ServicoAuditoria, ...processadores],
  exports: [ServicoQuestionarios]
})
export class ModuloQuestionarios {}
