import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { ModalidadeConsulta } from '../dominio/teleconsulta';
import type { FormaPagamentoConsulta, StatusPagamentoConsulta } from '../dominio/financeiro-consulta';

export type StatusAgendaConsulta = 'agendada' | 'reagendada' | 'concluida' | 'falta' | 'cancelada';

@Entity('agenda_consultas')
export class AgendaConsultaOrm {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ name: 'paciente_id', type: 'uuid' })
  pacienteId: string;

  @Column({ name: 'profissional_id', type: 'uuid', nullable: true })
  profissionalId?: string;

  @Column({ type: 'varchar', length: 180 })
  titulo: string;

  @Column({ name: 'inicio_em', type: 'timestamptz' })
  inicioEm: Date;

  @Column({ name: 'fim_em', type: 'timestamptz' })
  fimEm: Date;

  @Column({ type: 'varchar', length: 80, default: 'America/Sao_Paulo' })
  timezone: string;

  @Column({ type: 'varchar', length: 40, default: 'agendada' })
  status: StatusAgendaConsulta;

  @Column({ type: 'varchar', length: 20, default: 'presencial' })
  modalidade: ModalidadeConsulta;

  /** Endereco da sala externa (Meet/Zoom/Whereby). Nunca vai para log nem auditoria. */
  @Column({ name: 'link_teleconsulta', type: 'text', nullable: true })
  linkTeleconsulta?: string;

  @Column({ type: 'varchar', length: 180, nullable: true })
  local?: string;

  @Column({ type: 'text', nullable: true })
  observacoes?: string;

  @Column({ name: 'referencia_externa', type: 'varchar', length: 180, nullable: true })
  referenciaExterna?: string;

  /**
   * R4-709-10: vínculo e estado do Google só mudam por SQL explícito dos escritores do Google
   * (`escrita-google.ts`), sob o lock da consulta. `update: false` impede que um `save` com cópia antiga (confirmação,
   * lembrete etc.) apague o vínculo ou o resumo gravado depois da leitura.
   */
  @Column({ name: 'google_calendar_id', type: 'varchar', length: 220, nullable: true, update: false })
  googleCalendarId?: string;

  @Column({ name: 'google_event_id', type: 'varchar', length: 220, nullable: true, update: false })
  googleEventId?: string;

  @Column({ name: 'google_event_html_link', type: 'text', nullable: true, update: false })
  googleEventHtmlLink?: string;

  /** Resumo do último resultado do Google aplicado (R4-709-10). Lido por `resumoGoogleDaConsulta`. */
  @Column({ name: 'google_resumo', type: 'jsonb', nullable: true, insert: false, update: false })
  googleResumo?: Record<string, unknown> | null;

  /** Sequência da escrita que produziu `googleResumo`; '0' = sem resumo na coluna (R4-709-13). */
  @Column({ name: 'google_resumo_seq', type: 'bigint', default: 0, insert: false, update: false })
  googleResumoSeq?: string;

  /** Contador de escritas no Google desta consulta, alocado sob lock (R4-709-13). */
  @Column({ name: 'google_escrita_seq', type: 'bigint', default: 0, insert: false, update: false })
  googleEscritaSeq?: string;

  /**
   * R4-756-01: toda escrita no Google desta consulta, desde a criação, teve a resposta gravada antes da seguinte. Falso
   * nas linhas anteriores à 1096: sem id e sem resumo, o evento ainda pode existir.
   */
  @Column({ name: 'google_escritas_respondidas', type: 'boolean', default: false, update: false })
  googleEscritasRespondidas?: boolean;

  /** R4-779-04: agendas em que o evento ainda pode estar (`marcaDestinoGoogle`). Ler por `destinosGoogleConhecidos`. */
  @Column({ name: 'google_destinos', type: 'text', array: true, nullable: true, update: false })
  googleDestinos?: string[] | null;

  /** R4-779-07: última escrita coberta por `googleDestinos`. */
  @Column({ name: 'google_destinos_seq', type: 'bigint', nullable: true, update: false })
  googleDestinosSeq?: string | null;

  /** R4-779-11: o vínculo atual foi gravado por uma versão que põe a agenda dele em `googleDestinos`. */
  @Column({ name: 'google_vinculo_registrado', type: 'boolean', nullable: true, update: false })
  googleVinculoRegistrado?: boolean | null;

  /** R4-779-11: número da última vez em que o Google mostrou o evento ativo. Nulo: nenhuma desde a 1098. */
  @Column({ name: 'google_visto_ativo', type: 'bigint', nullable: true, insert: false, update: false })
  googleVistoAtivo?: string | null;

  /** Dinheiro em centavos inteiros. Zero quando a consulta sai de pacote. */
  @Column({ name: 'valor_centavos', type: 'int', default: 0 })
  valorCentavos: number;

  @Column({ name: 'forma_pagamento', type: 'varchar', length: 30, nullable: true })
  formaPagamento?: FormaPagamentoConsulta;

  @Column({ name: 'status_pagamento', type: 'varchar', length: 20, default: 'pendente' })
  statusPagamento: StatusPagamentoConsulta;

  @Column({ name: 'pago_em', type: 'timestamptz', nullable: true })
  pagoEm?: Date;

  @Column({ name: 'pacote_id', type: 'uuid', nullable: true })
  pacoteId?: string;

  /** PB-19 (Fase 277): serie de consulta recorrente que gerou esta ocorrencia, se houver. */
  @Column({ name: 'recorrencia_id', type: 'uuid', nullable: true })
  recorrenciaId?: string;

  @Column({ type: 'jsonb', default: {} })
  notificacoes: Record<string, unknown>;

  @Column({ name: 'followup_politica_id', type: 'uuid', nullable: true })
  followupPoliticaId?: string;

  @Column({ name: 'followup_versao', type: 'integer', nullable: true })
  followupVersao?: number;

  @Column({ type: 'jsonb', default: {} })
  payload: Record<string, unknown>;

  /**
   * Motivo de cancelamento cifrado. A partir da Fase B da criptografia
   * residual (Fase 261), `payload.historico` para de gravar o motivo em
   * claro -- so um booleano de presenca (`motivoRegistrado`).
   */
  @Column({ name: 'motivo_cancelamento_criptografado', type: 'bytea', nullable: true })
  motivoCancelamentoCriptografado?: Buffer;

  @CreateDateColumn({ name: 'criado_em', type: 'timestamptz' })
  criadoEm: Date;

  @UpdateDateColumn({ name: 'atualizado_em', type: 'timestamptz' })
  atualizadoEm: Date;
}
