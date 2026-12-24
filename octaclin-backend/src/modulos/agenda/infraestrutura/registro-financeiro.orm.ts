import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { FormaPagamentoConsulta, StatusPagamentoConsulta } from '../dominio/financeiro-consulta';

/**
 * Pagamento cuja consulta (ou pacote) já foi apagada. Não aponta a ficha: `codigoPagador` é um HMAC por clínica
 * (`CriptografiaDadosSensiveis.gerarCodigoPagador`). O profissional fica porque o relatório e o escopo de acesso são
 * por profissional. Só inserção e leitura.
 */
@Entity('registros_financeiros')
export class RegistroFinanceiroOrm {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ type: 'varchar', length: 10 })
  origem: 'consulta' | 'pacote';

  /** Consulta: o status em que ela estava. Pacote: `ativo` ou `cancelado`. */
  @Column({ type: 'varchar', length: 20 })
  situacao: string;

  /** Início da consulta ou criação do pacote: a mesma data que o relatório usa. */
  @Column({ name: 'referencia_em', type: 'timestamptz' })
  referenciaEm: Date;

  @Column({ name: 'profissional_id', type: 'uuid', nullable: true })
  profissionalId?: string | null;

  @Column({ name: 'codigo_pagador', type: 'varchar', length: 43 })
  codigoPagador: string;

  @Column({ name: 'valor_centavos', type: 'int' })
  valorCentavos: number;

  @Column({ name: 'forma_pagamento', type: 'varchar', length: 30, nullable: true })
  formaPagamento?: FormaPagamentoConsulta | null;

  @Column({ name: 'status_pagamento', type: 'varchar', length: 20 })
  statusPagamento: StatusPagamentoConsulta;

  @Column({ name: 'pago_em', type: 'timestamptz', nullable: true })
  pagoEm?: Date | null;

  @CreateDateColumn({ name: 'criado_em', type: 'timestamptz' })
  criadoEm: Date;
}
