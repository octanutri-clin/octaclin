import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Inclui o motivo usado pela revogação de sessões na eliminação LGPD.
 * O rollback só é possível enquanto nenhuma sessão tiver o novo motivo.
 * @aplicacao fora-de-banda
 */
export class MotivoRevogacaoAcessoAlterado1720000001091 implements MigrationInterface {
  name = 'MotivoRevogacaoAcessoAlterado1720000001091';

  async up(q: QueryRunner): Promise<void> {
    await this.substituirCheck(q, true);
  }

  async down(q: QueryRunner): Promise<void> {
    // O CHECK anterior valida todas as linhas. Se houver motivo novo, o ALTER inteiro falha sem mudar os dados.
    await this.substituirCheck(q, false);
  }

  private async substituirCheck(q: QueryRunner, aceitarAcessoAlterado: boolean): Promise<void> {
    await q.query(`
      alter table sessoes_usuario
        drop constraint sessoes_usuario_motivo_revogacao_check,
        add constraint sessoes_usuario_motivo_revogacao_check check (
          motivo_revogacao is null or motivo_revogacao in (
            'logout', 'encerrada_pelo_usuario', 'encerrada_outras',
            'reuso_detectado', 'senha_redefinida', 'mfa_obrigatorio'${aceitarAcessoAlterado ? ", 'acesso_alterado'" : ''}
          )
        );
    `);
  }
}
