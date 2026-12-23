import type { MigrationInterface, QueryRunner } from 'typeorm';

/** @aplicacao fora-de-banda */
export class DeduplicacaoDescarteWebhook1720000001092 implements MigrationInterface {
  name = 'DeduplicacaoDescarteWebhook1720000001092';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      alter table webhook_entregas
        add column chave_dedup_descarte bytea,
        add constraint webhook_entregas_descarte_sem_recurso check (
          chave_dedup_descarte is null or (
            octet_length(chave_dedup_descarte) = 32
            and recurso_id is null
            and status = 'falhou'
            and payload @> '{"descartada": true}'::jsonb
            and not (payload ? 'dados')
          )
        );

      create unique index ux_webhook_entregas_evento_dedup
        on webhook_entregas (
          tenant_id, assinatura_id, evento, coalesce(chave_dedup_descarte, sha256(uuid_send(recurso_id)))
        )
        where chave_dedup_descarte is not null or recurso_id is not null;

      drop index ux_webhook_entregas_evento_recurso;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // A validação do CHECK cobre todas as linhas, inclusive com FORCE RLS.
    // Uma chave de descarte em uso não pode ser perdida nem convertida de volta em recurso_id.
    await queryRunner.query(`
      alter table webhook_entregas
        add constraint webhook_entregas_reversao_sem_descarte check (chave_dedup_descarte is null);

      create unique index ux_webhook_entregas_evento_recurso
        on webhook_entregas (tenant_id, assinatura_id, evento, recurso_id)
        where recurso_id is not null;

      drop index ux_webhook_entregas_evento_dedup;

      alter table webhook_entregas
        drop constraint webhook_entregas_descarte_sem_recurso,
        drop constraint webhook_entregas_reversao_sem_descarte,
        drop column chave_dedup_descarte;
    `);
  }
}
