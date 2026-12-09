\set ON_ERROR_STOP on
-- Lista o ledger tombstones_exclusao_lgpd posterior a um ponto no tempo, para reaplicar eliminações LGPD depois de um
-- restore (RUNBOOK_BACKUP_RESTORE.md). SOMENTE LEITURA: a transação termina em ROLLBACK.
--
-- tombstones_exclusao_lgpd tem RLS forçada (migração 1043) e a política depende de app.tenant_id. Um SELECT direto,
-- com owner sem BYPASSRLS, devolveria zero ou uma visão parcial. Este script percorre todos os tenants, fixa o
-- contexto de cada um e termina em erro se o alvo não tiver tenants.
--
-- Uso, contra o banco de ORIGEM (o ledger que sobreviveu ao incidente), com a role owner:
--   psql "<url-owner-origem>" -v desde='2026-12-01T00:00:00Z' -f scripts/lgpd/listar-tombstones-desde.sql
-- A saída contém ids de registros: protegidos. Use só no terminal da operação; não copie para ferramentas externas.

begin;

select set_config('cv01.desde', :'desde', true);

create temporary table cv01_tombstones_pendentes (
  tenant_id uuid, tabela varchar(80), registro_id uuid, motivo varchar(60), excluido_em timestamptz
) on commit drop;

do $tombstones$
declare
  v_tenant uuid;
  v_existentes bigint;
  v_verificados bigint := 0;
  v_desde timestamptz := current_setting('cv01.desde')::timestamptz;
  v_total bigint;
begin
  select count(*) into v_existentes from tenants;
  if v_existentes = 0 then
    raise exception 'tombstones_listagem invalida: nenhum tenant no alvo';
  end if;
  for v_tenant in select id from tenants order by id loop
    perform set_config('app.tenant_id', v_tenant::text, true);
    insert into cv01_tombstones_pendentes
      select tenant_id, tabela, registro_id, motivo, excluido_em
        from tombstones_exclusao_lgpd
       where tenant_id = v_tenant and excluido_em > v_desde;
    v_verificados := v_verificados + 1;
  end loop;
  if v_verificados <> v_existentes then
    raise exception 'tombstones_listagem invalida: tenants verificados divergem dos existentes';
  end if;
  select count(*) into v_total from cv01_tombstones_pendentes;
  raise notice 'tombstones_listagem tenants_existentes=% tenants_verificados=% tombstones_pendentes=%',
    v_existentes, v_verificados, v_total;
end
$tombstones$;

select tenant_id, tabela, registro_id, motivo, excluido_em
  from cv01_tombstones_pendentes
 order by excluido_em, tenant_id, registro_id;

rollback;
