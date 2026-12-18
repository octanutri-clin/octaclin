import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * R4-709-10/13: estado do Google da consulta em colunas próprias de `agenda_consultas`.
 * - `google_resumo`: resumo do último resultado do Google aplicado (antes, `notificacoes.googleCalendar` e
 *   `payload.googleCalendar`, que outros escritores regravavam a partir de cópias antigas).
 * - `google_resumo_seq`: sequência da escrita que produziu o resumo; 0 = sem resumo nesta coluna (leitura cai no
 *   resumo legado do JSON).
 * - `google_escrita_seq`: contador crescente por consulta, alocado sob o lock da consulta no início de cada escrita
 *   no Google; substitui o relógio do banco (empate e rollback deixam de inverter a precedência).
 * As colunas só são gravadas por SQL explícito dos escritores do Google (o ORM as marca `update: false`).
 * Aditiva: linhas existentes ficam com NULL/0, sem backfill. Rollback permitido apenas antes de qualquer uso.
 * @aplicacao fora-de-banda
 */
export class EstadoGoogleConsulta1720000001090 implements MigrationInterface {
  name = 'EstadoGoogleConsulta1720000001090';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`alter table agenda_consultas
      add column google_resumo jsonb,
      add column google_resumo_seq bigint not null default 0,
      add column google_escrita_seq bigint not null default 0;`);
  }

  async down(q: QueryRunner): Promise<void> {
    if (!q.isTransactionActive) throw new Error('Rollback recusado: execute em transacao.');
    const iso: Array<{ transaction_isolation: string }> = await q.query('show transaction_isolation');
    if (iso[0]?.transaction_isolation !== 'read committed') throw new Error('Rollback recusado: exige READ COMMITTED.');
    await q.query('set local row_security = off');
    await q.query('lock table agenda_consultas in access exclusive mode');
    const rows: Array<{ existe: boolean }> = await q.query(`select exists(select 1 from agenda_consultas
      where google_resumo is not null or google_resumo_seq <> 0 or google_escrita_seq <> 0) as existe`);
    if (rows[0]?.existe !== false) throw new Error('Rollback recusado: preservar o estado do Google das consultas.');
    await q.query(`alter table agenda_consultas
      drop column google_escrita_seq, drop column google_resumo_seq, drop column google_resumo;`);
  }
}
