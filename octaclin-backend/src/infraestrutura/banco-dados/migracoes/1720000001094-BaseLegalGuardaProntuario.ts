import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CV-03 P1 (decisão do proprietário de 2026-12-17): a guarda de 20 anos se apoia na Resolução CFN nº 594/2017 e na Lei
 * nº 13.787/2018, não no CFM. Troca só o rótulo gravado nas fichas em guarda; prazo, estado e datas não mudam.
 * O valor é só informativo: nenhum código decide por ele. O código anterior ainda grava o rótulo antigo, então aplicar
 * depois do deploy; rodar o mesmo `update` de novo é inofensivo.
 * @aplicacao fora-de-banda
 */
export class BaseLegalGuardaProntuario1720000001094 implements MigrationInterface {
  name = 'BaseLegalGuardaProntuario1720000001094';

  async up(q: QueryRunner): Promise<void> {
    await this.trocar(q, 'cfm_guarda_prontuario', 'cfn_594_2017_lei_13787_2018');
  }

  async down(q: QueryRunner): Promise<void> {
    await this.trocar(q, 'cfn_594_2017_lei_13787_2018', 'cfm_guarda_prontuario');
  }

  private async trocar(q: QueryRunner, de: string, para: string): Promise<void> {
    if (!q.isTransactionActive) throw new Error('Migration recusada: execute em transacao.');
    // Precisa alcançar todas as clínicas: sem BYPASSRLS, o PostgreSQL falha em vez de atualizar só uma parte.
    await q.query('set local row_security = off');
    await q.query('update pacientes set legal_basis = $2 where legal_basis = $1', [de, para]);
    await q.query(`comment on column pacientes.legal_basis is
      'Base legal LGPD que ampara reter ou eliminar (ex: ${para}, lgpd_art_18_v_eliminacao).'`);
  }
}
