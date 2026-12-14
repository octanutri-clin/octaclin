import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * R4-691-39/48: identidade indexada do aviso de consulta em `mensagens_notificacao`.
 * - `aviso_consulta_id`: consulta do aviso (o id já fica em claro no payload); anulável, só avisos da agenda.
 * - `chave_aviso_logico`: índice cego HMAC de consulta, tipo e versão do aviso (a versão é hash de PII e não é
 *   gravada em claro). Rotação da chave de índice deixa linhas antigas sem correspondência.
 * - `reenvio_explicito`: mensagem criada pelo reprocessamento explícito; o worker não a bloqueia.
 * Índice parcial para a última saída do aviso por consulta e canal, sem varrer o JSONB.
 * Aditiva: linhas existentes ficam com NULL/false. Rollback permitido apenas antes de qualquer uso.
 * @aplicacao fora-de-banda
 */
export class AvisoLogicoMensagensNotificacao1720000001089 implements MigrationInterface {
  name = 'AvisoLogicoMensagensNotificacao1720000001089';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`alter table mensagens_notificacao
      add column aviso_consulta_id uuid,
      add column chave_aviso_logico varchar(64),
      add column reenvio_explicito boolean not null default false;`);
    await q.query(`create index ix_mensagens_notificacao_aviso_consulta
      on mensagens_notificacao (tenant_id, aviso_consulta_id, canal_id, criado_em desc)
      where aviso_consulta_id is not null;`);
  }

  async down(q: QueryRunner): Promise<void> {
    if (!q.isTransactionActive) throw new Error('Rollback recusado: execute em transacao.');
    const iso: Array<{ transaction_isolation: string }> = await q.query('show transaction_isolation');
    if (iso[0]?.transaction_isolation !== 'read committed') throw new Error('Rollback recusado: exige READ COMMITTED.');
    await q.query('set local row_security = off');
    await q.query('lock table mensagens_notificacao in access exclusive mode');
    const rows: Array<{ existe: boolean }> = await q.query(`select exists(select 1 from mensagens_notificacao
      where aviso_consulta_id is not null or chave_aviso_logico is not null or reenvio_explicito) as existe`);
    if (rows[0]?.existe !== false) throw new Error('Rollback recusado: preservar identidade dos avisos de consulta.');
    await q.query('drop index ix_mensagens_notificacao_aviso_consulta');
    await q.query(`alter table mensagens_notificacao
      drop column reenvio_explicito, drop column chave_aviso_logico, drop column aviso_consulta_id;`);
  }
}
