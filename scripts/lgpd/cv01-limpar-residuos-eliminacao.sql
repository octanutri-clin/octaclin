\set ON_ERROR_STOP on
-- CV-01 · Limpeza de resíduos em fichas eliminadas. ESCRITA, IRREVERSÍVEL, FORA DE BANDA.
--
-- Grava NULL em contato_criptografado, data_nascimento, referencia_externa, retention_reason e retention_until
-- somente em fichas com status_ciclo_vida = 'DELETED' que ainda tenham algum desses campos. É o mesmo efeito
-- que a eliminação faz desde a PR #680. Idempotente: rodar de novo não altera nada.
--
-- Usos previstos (RUNBOOK_BACKUP_RESTORE.md):
--   1. backfill único, se cv01-contar-residuos-eliminacao.sql mostrar fichas_com_residuo > 0;
--   2. depois de qualquer restore de backup anterior ao backfill, antes de promover o banco.
--
-- Só com alvo confirmado, role owner, ensaio antes de produção e contagem antes e depois. Não há rollback:
-- desfazer seria recriar dado eliminado.
--
-- pacientes tem RLS forçada; o script percorre os tenants com app.tenant_id local à transação. Se sobrar
-- resíduo em qualquer tenant, a transação inteira é abortada.

begin;

do $cv01$
declare
  v_tenant uuid;
  v_linhas bigint;
  v_limpas bigint := 0;
  v_tenants bigint := 0;
  v_restante bigint;
  v_existentes bigint;
begin
  select count(*) into v_existentes from tenants;
  if v_existentes = 0 then
    raise exception 'cv01_limpeza abortada: nenhum tenant no alvo';
  end if;
  for v_tenant in select id from tenants order by id loop
    perform set_config('app.tenant_id', v_tenant::text, true);
    update pacientes
       set contato_criptografado = null,
           data_nascimento = null,
           referencia_externa = null,
           retention_reason = null,
           retention_until = null
     where tenant_id = v_tenant
       and status_ciclo_vida = 'DELETED'
       and (contato_criptografado is not null or data_nascimento is not null or referencia_externa is not null
            or retention_reason is not null or retention_until is not null);
    get diagnostics v_linhas = row_count;
    v_limpas := v_limpas + v_linhas;
    v_tenants := v_tenants + 1;

    select count(*) into v_restante
      from pacientes
     where tenant_id = v_tenant
       and status_ciclo_vida = 'DELETED'
       and (contato_criptografado is not null or data_nascimento is not null or referencia_externa is not null
            or retention_reason is not null or retention_until is not null);
    if v_restante <> 0 then
      raise exception 'cv01_limpeza abortada: residuo remanescente em um tenant';
    end if;
  end loop;
  if v_tenants <> v_existentes then
    raise exception 'cv01_limpeza abortada: tenants percorridos divergem dos existentes';
  end if;
  raise notice 'cv01_limpeza tenants_existentes=% tenants_percorridos=% fichas_limpas=%', v_existentes, v_tenants, v_limpas;
end
$cv01$;

commit;
