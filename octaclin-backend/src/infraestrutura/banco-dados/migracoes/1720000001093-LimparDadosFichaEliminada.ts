import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CV-03 D3 e D5: a eliminação que chega a DELETED apaga o histórico de prioridade e as medalhas do piloto 317, que dois
 * gatilhos bloqueiam sempre. O DELETE passa a ser aceito só quando a ficha da linha já está DELETED; UPDATE e TRUNCATE
 * continuam recusados. Só troca o corpo das funções: não toca em linha nem bloqueia tabela. A role runtime lê a ficha
 * sob a própria RLS: sem o tenant no contexto, a ficha não aparece e o DELETE segue recusado.
 * @aplicacao fora-de-banda
 */
export class LimparDadosFichaEliminada1720000001093 implements MigrationInterface {
  name = 'LimparDadosFichaEliminada1720000001093';

  async up(q: QueryRunner): Promise<void> {
    await this.substituirFuncoes(q, true);
  }

  /** Volta aos corpos das migrations 1046 e 1070. O que já foi apagado não volta. */
  async down(q: QueryRunner): Promise<void> {
    await this.substituirFuncoes(q, false);
  }

  private async substituirFuncoes(q: QueryRunner, permitirFichaEliminada: boolean): Promise<void> {
    const excecao = permitirFichaEliminada ? `
        if tg_op = 'DELETE' then
          if exists (select 1 from public.pacientes p
            where p.tenant_id = old.tenant_id and p.id = old.paciente_id and p.status_ciclo_vida = 'DELETED') then
            return old;
          end if;
        end if;
` : '';
    await q.query(`
      create or replace function rejeitar_mutacao_prioridades_acompanhamento_historico()
      returns trigger language plpgsql as $$
      begin
${excecao}        raise exception
          'prioridades_acompanhamento_historico e append-only: % rejeitado.', tg_op
          using errcode = '42501';
      end;
      $$;

      create or replace function proteger_snapshot_conquista317() returns trigger language plpgsql as $$
      begin
${excecao}        if old.modelo_versao=317 and (tg_op='DELETE' or new.id is distinct from old.id or new.modelo_versao is distinct from old.modelo_versao or new.conquistado_em is distinct from old.conquistado_em or new.snapshot_criptografado is distinct from old.snapshot_criptografado or new.paciente_id is distinct from old.paciente_id or new.profissional_id is distinct from old.profissional_id or new.autor_usuario_id is distinct from old.autor_usuario_id or new.badge_id is distinct from old.badge_id or new.tenant_id is distinct from old.tenant_id) then
          raise exception 'Snapshot da conquista exige procedimento de retencao autorizado.';
        end if;
        if tg_op='DELETE' then return old; end if; return new;
      end; $$;
    `);
  }
}
