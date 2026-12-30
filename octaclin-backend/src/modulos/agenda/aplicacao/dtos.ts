import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUrl, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import type { StatusAgendaConsulta } from '../infraestrutura/agenda-consulta.orm';
import type { TipoBloqueioManualAgenda } from '../infraestrutura/agenda-bloqueio-manual.orm';
import type { FrequenciaAgendaRecorrencia } from '../infraestrutura/agenda-recorrencia.orm';
import { MODALIDADES_CONSULTA, ModalidadeConsulta } from '../dominio/teleconsulta';
import {
  FORMAS_PAGAMENTO_CONSULTA,
  FormaPagamentoConsulta,
  STATUS_PAGAMENTO_CONSULTA,
  StatusPagamentoConsulta,
  VALOR_MAXIMO_CENTAVOS
} from '../dominio/financeiro-consulta';
import type { ResultadoGoogleCalendar } from './servico-google-calendar';

export type ResultadoNotificacaoAgenda =
  /** `envio_parado` só aparece na resposta: a entrega não anda há mais de 10 minutos (R4-788-17). */
  | { status: 'pendente'; mensagemId: string; motivo?: 'envio_parado' }
  | { status: 'enviado'; mensagemId: string }
  | { status: 'ignorado'; motivo: string }
  | { status: 'falhou'; erro: string; mensagemId?: string };

export interface NotificacoesConsultaAgenda {
  email?: ResultadoNotificacaoAgenda;
  whatsapp?: ResultadoNotificacaoAgenda;
  cancelamentoEmail?: ResultadoNotificacaoAgenda;
  cancelamentoWhatsapp?: ResultadoNotificacaoAgenda;
  googleCalendar?: ResultadoGoogleCalendar;
}

export class EtapaFollowupAgendaDto {
  @IsIn(['mes', 'quinzena', 'semana', 'dia', 'hora', 'minuto'])
  unidade: 'mes' | 'quinzena' | 'semana' | 'dia' | 'hora' | 'minuto';

  @IsInt() @Min(1) @Max(365)
  valor: number;

  @IsIn(['sempre', 'somente_se_nao_confirmada'])
  condicao: 'sempre' | 'somente_se_nao_confirmada';

  @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  horarioLocal?: string;
}

export class SalvarPoliticaFollowupAgendaDto {
  @IsBoolean()
  ativo: boolean;

  @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => EtapaFollowupAgendaDto)
  etapas: EtapaFollowupAgendaDto[];
}

export class PreviaFollowupAgendaDto {
  @IsDateString()
  inicioEm: string;

  @IsString() @MaxLength(80)
  timezone: string;

  @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => EtapaFollowupAgendaDto)
  etapas: EtapaFollowupAgendaDto[];
}

export class CriarConsultaAgendaDto {
  @IsUUID()
  pacienteId: string;

  @IsOptional()
  @IsUUID()
  profissionalId?: string;

  @IsDateString()
  inicioEm: string;

  @IsOptional()
  @IsDateString()
  fimEm?: string;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(480)
  duracaoMinutos?: number;

  @IsOptional()
  @IsIn(MODALIDADES_CONSULTA)
  modalidade?: ModalidadeConsulta;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  linkTeleconsulta?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  local?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  observacoes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  emailContato?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  whatsappContato?: string;

  @IsOptional()
  @IsBoolean()
  enviarNotificacoes?: boolean;

  /** Dinheiro em centavos inteiros: `18000` e R$ 180,00. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(VALOR_MAXIMO_CENTAVOS)
  valorCentavos?: number;

  @IsOptional()
  @IsIn(FORMAS_PAGAMENTO_CONSULTA)
  formaPagamento?: FormaPagamentoConsulta;

  @IsOptional()
  @IsUUID()
  pacoteId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  referenciaExterna?: string;
}

/** PB-19 (Fase 277): cria uma serie de consultas recorrentes a partir da mesma base de campos de `CriarConsultaAgendaDto`. */
export class CriarConsultaRecorrenteDto extends CriarConsultaAgendaDto {
  @IsIn(['diaria', 'semanal'])
  frequencia: FrequenciaAgendaRecorrencia;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(52)
  totalOcorrencias?: number;

  @IsOptional()
  @IsDateString()
  terminaEm?: string;
}

/** PB-19 (Fase 277): repete uma consulta existente uma unica vez, numa nova data/hora. */
export class DuplicarConsultaAgendaDto {
  @IsDateString()
  inicioEm: string;
}

export class RegistrarPagamentoConsultaDto {
  @IsIn(STATUS_PAGAMENTO_CONSULTA)
  statusPagamento: StatusPagamentoConsulta;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(VALOR_MAXIMO_CENTAVOS)
  valorCentavos?: number;

  @IsOptional()
  @IsIn(FORMAS_PAGAMENTO_CONSULTA)
  formaPagamento?: FormaPagamentoConsulta;

  /** Quando o dinheiro entrou de fato. Ausente vale "agora". */
  @IsOptional()
  @IsDateString()
  pagoEm?: string;
}

export class CriarPacoteSessaoDto {
  @IsUUID()
  pacienteId: string;

  @IsOptional()
  @IsUUID()
  profissionalId?: string;

  @IsString()
  @MinLength(1)
  @Matches(/\S/)
  @MaxLength(180)
  titulo: string;

  @IsInt()
  @Min(1)
  @Max(200)
  sessoesContratadas: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(VALOR_MAXIMO_CENTAVOS)
  valorTotalCentavos?: number;

  @IsOptional()
  @IsIn(FORMAS_PAGAMENTO_CONSULTA)
  formaPagamento?: FormaPagamentoConsulta;

  @IsOptional()
  @IsIn(STATUS_PAGAMENTO_CONSULTA)
  statusPagamento?: StatusPagamentoConsulta;

  @IsOptional()
  @IsDateString()
  validadeEm?: string;
}

export class ConsultarRecebimentosDto {
  @IsDateString()
  inicioEm: string;

  @IsDateString()
  fimEm: string;

  @IsOptional()
  @IsUUID()
  profissionalId?: string;

  @IsOptional()
  @IsUUID()
  pacienteId?: string;
}

export class RemarcarConsultaAgendaDto {
  @IsDateString()
  inicioEm: string;

  @IsOptional()
  @IsDateString()
  fimEm?: string;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(480)
  duracaoMinutos?: number;

  @IsOptional()
  @IsIn(MODALIDADES_CONSULTA)
  modalidade?: ModalidadeConsulta;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  linkTeleconsulta?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  local?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  observacoes?: string;
}

export class CancelarConsultaAgendaDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}

export class ConsultarFeedAgendaDto {
  @IsDateString()
  inicioEm: string;

  @IsDateString()
  fimEm: string;

  @IsOptional()
  @IsUUID()
  profissionalId?: string;
}

export class CriarBloqueioManualAgendaDto {
  @IsOptional()
  @IsUUID()
  profissionalId?: string;

  @IsIn(['intervalo', 'reuniao', 'ferias'])
  tipo: TipoBloqueioManualAgenda;

  @IsDateString()
  inicioEm: string;

  @IsDateString()
  fimEm: string;
}

export class RegistrarDesfechoConsultaAgendaDto {
  @IsIn(['concluida', 'falta', 'cancelada'])
  status: 'concluida' | 'falta' | 'cancelada';
}

export class CriarSolicitacaoAgendamentoPublicoDto {
  @IsString()
  @MinLength(1)
  @Matches(/\S/)
  @MaxLength(180)
  nome: string;

  @IsEmail()
  @MaxLength(180)
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  whatsapp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  observacao?: string;

  @IsDateString()
  inicioEm: string;
}

export class AprovarSolicitacaoAgendamentoDto {
  @IsUUID()
  pacienteId: string;
}

export class RecusarSolicitacaoAgendamentoDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}

// PB-18 (Fase 276): expediente por profissional e tipos de atendimento.

export class CriarTipoAtendimentoDto {
  @IsString()
  @MinLength(1)
  @Matches(/\S/)
  @MaxLength(120)
  nome: string;

  @IsInt()
  @Min(5)
  @Max(480)
  duracaoMinutos: number;
}

export class RotacionarLinkPublicoAgendaDto {
  @IsOptional()
  @IsUUID()
  tipoAtendimentoId?: string;
}

const PADRAO_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export class FaixaExpedienteDto {
  @IsInt()
  @Min(0)
  @Max(6)
  diaSemana: number;

  @Matches(PADRAO_HORA, { message: 'horaInicio deve estar no formato HH:mm.' })
  horaInicio: string;

  @Matches(PADRAO_HORA, { message: 'horaFim deve estar no formato HH:mm.' })
  horaFim: string;
}

export class SalvarExpedienteDto {
  @IsOptional()
  @IsUUID()
  profissionalId?: string;

  @IsArray()
  @ArrayMaxSize(28)
  @ValidateNested({ each: true })
  @Type(() => FaixaExpedienteDto)
  faixas: FaixaExpedienteDto[];
}

export interface TipoAtendimentoRespostaDto {
  id: string;
  nome: string;
  duracaoMinutos: number;
  ativo: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface FaixaExpedienteRespostaDto {
  id: string;
  diaSemana: number;
  horaInicio: string;
  horaFim: string;
}

export interface ConsultaAgendaRespostaDto {
  id: string;
  tenantId: string;
  pacienteId: string;
  pacienteNome?: string;
  referenciaExterna?: string;
  profissionalId?: string;
  profissionalNome?: string;
  titulo: string;
  inicioEm: Date;
  fimEm: Date;
  timezone: string;
  status: StatusAgendaConsulta;
  modalidade: ModalidadeConsulta;
  linkTeleconsulta?: string;
  local?: string;
  observacoes?: string;
  googleCalendarId?: string;
  googleEventId?: string;
  googleEventHtmlLink?: string;
  valorCentavos: number;
  formaPagamento?: FormaPagamentoConsulta;
  statusPagamento: StatusPagamentoConsulta;
  pagoEm?: Date;
  pacoteId?: string;
  recorrenciaId?: string;
  notificacoes: NotificacoesConsultaAgenda;
  payload: Record<string, unknown>;
  motivoCancelamento?: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** PB-19 (Fase 277): ocorrencia da serie que nao pode ser criada por conflito de horario. */
export interface OcorrenciaPuladaRecorrenciaDto {
  inicioEm: string;
  motivo: string;
}

/** PB-19 (Fase 277): resultado da criacao de uma serie -- best-effort, nunca falha so por conflito pontual. */
export interface ConsultaRecorrenteRespostaDto {
  recorrenciaId: string;
  criadas: ConsultaAgendaRespostaDto[];
  puladas: OcorrenciaPuladaRecorrenciaDto[];
}

export interface PacoteSessaoRespostaDto {
  id: string;
  pacienteId: string;
  pacienteNome?: string;
  profissionalId?: string;
  titulo: string;
  sessoesContratadas: number;
  sessoesConsumidas: number;
  sessoesReservadas: number;
  sessoesDisponiveis: number;
  valorTotalCentavos: number;
  formaPagamento?: FormaPagamentoConsulta;
  statusPagamento: StatusPagamentoConsulta;
  pagoEm?: Date;
  validadeEm?: string;
  vencido: boolean;
  canceladoEm?: Date;
  criadoEm: Date;
}

export interface LinhaRecebimentoProfissionalDto {
  profissionalId?: string;
  profissionalNome: string;
  consultas: number;
  recebidoCentavos: number;
  pendenteCentavos: number;
  isentas: number;
  performance: IndicadoresPerformanceDto;
}

export interface IndicadoresPerformanceDto {
  totalConsultas: number;
  concluidas: number;
  faltas: number;
  canceladas: number;
  taxaComparecimentoPercentual: number;
  taxaFaltaPercentual: number;
  taxaCancelamentoPercentual: number;
  ticketMedioRecebidoCentavos: number;
}

export interface ResumoPeriodoAnteriorDto {
  inicioEm: string;
  fimEm: string;
  consultas: number;
  recebidoCentavos: number;
  pendenteCentavos: number;
  isentas: number;
  pacotesRecebidoCentavos: number;
  pacotesPendenteCentavos: number;
  performance: IndicadoresPerformanceDto;
}

export interface ResumoRecebimentosDto {
  inicioEm: string;
  fimEm: string;
  consultas: number;
  recebidoCentavos: number;
  pendenteCentavos: number;
  isentas: number;
  pacotesRecebidoCentavos: number;
  pacotesPendenteCentavos: number;
  performance: IndicadoresPerformanceDto;
  comparacaoPeriodoAnterior: ResumoPeriodoAnteriorDto;
  porProfissional: LinhaRecebimentoProfissionalDto[];
}

export type ItemFeedAgendaRespostaDto =
  | (ConsultaAgendaRespostaDto & { tipo: 'consulta' })
  | {
      id: string;
      tipo: 'google_indisponivel';
      profissionalId: string;
      inicioEm: Date;
      fimEm: Date;
      rotulo: 'Indisponivel';
    }
  | {
      id: string;
      tipo: 'bloqueio_manual';
      profissionalId: string;
      inicioEm: Date;
      fimEm: Date;
      rotulo: 'Intervalo' | 'Reuniao' | 'Ferias';
    };
