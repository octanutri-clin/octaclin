\set ON_ERROR_STOP on
-- CV-01 · Contagem de resíduos em fichas eliminadas. SOMENTE LEITURA.
--
-- Fichas com status_ciclo_vida = 'DELETED' gravadas antes da correção da PR #680 podem guardar
-- contato, nascimento, referência externa e dados de retenção. Este script só conta; nunca devolve valores.
--
-- pacientes tem RLS forçada, inclusive para o owner sem BYPASSRLS. Por isso o script percorre os tenants e
-- fixa app.tenant_id de cada um, em transação somente leitura. Sem tenant no alvo, ou com divergência entre
-- tenants verificados e existentes, o script termina em erro em vez de emitir resultado.
-- Confira tenants_existentes com o inventário esperado do alvo antes de concluir.
--
-- Uso (fora de banda, role owner, alvo confirmado): psql "<url-owner>" -f scripts/lgpd/cv01-contar-residuos-eliminacao.sql
-- A saída é uma linha NOTICE com números. Não copie nada além dos números.

begin transaction read only;

do $cv01$
declare
  v_tenant uuid;
  v_existentes bigint;
  v_verificados bigint := 0;
  v_eliminadas bigint := 0;
  v_residuo bigint := 0;
  v_contato bigint := 0;
  v_nascimento bigint := 0;
  v_referencia bigint := 0;
  v_retencao bigint := 0;
  v_afetados bigint := 0;
  l record;
begin
  select count(*) into v_existentes from tenants;
  for v_tenant in select id from tenants order by id loop
    perform set_config('app.tenant_id', v_tenant::text, true);
    select
      count(*) as eliminadas,
      count(*) filter (where contato_criptografado is not null or data_nascimento is not null
        or referencia_externa is not null or retention_reason is not null or retention_until is not null) as residuo,
      count(*) filter (where contato_criptografado is not null) as contato,
      count(*) filter (where data_nascimento is not null) as nascimento,
      count(*) filter (where referencia_externa is not null) as referencia,
      count(*) filter (where retention_reason is not null or retention_until is not null) as retencao
    into l
    from pacientes
    where tenant_id = v_tenant and status_ciclo_vida = 'DELETED';
    v_verificados := v_verificados + 1;
    v_eliminadas := v_eliminadas + l.eliminadas;
    v_residuo := v_residuo + l.residuo;
    v_contato := v_contato + l.contato;
    v_nascimento := v_nascimento + l.nascimento;
    v_referencia := v_referencia + l.referencia;
    v_retencao := v_retencao + l.retencao;
    if l.residuo > 0 then v_afetados := v_afetados + 1; end if;
  end loop;
  -- Fail-closed: inventario vazio ou divergente nao produz resultado de sucesso (R4-681-02).
  if v_existentes = 0 then
    raise exception 'cv01_contagem invalida: nenhum tenant no alvo';
  end if;
  if v_verificados <> v_existentes then
    raise exception 'cv01_contagem invalida: tenants verificados divergem dos existentes';
  end if;
  raise notice 'cv01_contagem tenants_existentes=% tenants_verificados=% fichas_eliminadas=% fichas_com_residuo=% com_contato=% com_nascimento=% com_referencia_externa=% com_retencao=% tenants_afetados=%',
    v_existentes, v_verificados, v_eliminadas, v_residuo, v_contato, v_nascimento, v_referencia, v_retencao, v_afetados;
end
$cv01$;

rollback;
