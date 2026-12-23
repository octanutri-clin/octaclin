-- Esvazia o banco DEDICADO de restore antes do restore combinado. Extensoes sao preservadas.
-- O backup-banco.sh passa os nomes; sem a confirmacao do banco nada e apagado.
\set ON_ERROR_STOP on
begin;
select set_config('octaclin.restore_esperado', :'esperado', true),
       set_config('octaclin.origem_proibida', :'proibido', true) \g /dev/null
do $$
declare alvo record;
begin
  if current_database() <> current_setting('octaclin.restore_esperado')
     or current_database() = current_setting('octaclin.origem_proibida') then
    raise exception 'Banco conectado nao e o banco dedicado de restore.';
  end if;
  for alvo in
    select format('drop %s if exists %I.%I cascade',
             case c.relkind when 'v' then 'view' when 'm' then 'materialized view' when 'S' then 'sequence'
                            when 'f' then 'foreign table' else 'table' end, n.nspname, c.relname) as comando
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
       and not exists (select 1 from pg_depend d
                        where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
    union all
    select format('drop routine if exists %s cascade', p.oid::regprocedure)
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and not exists (select 1 from pg_depend d
                        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
    union all
    select format('drop type if exists %I.%I cascade', n.nspname, t.typname)
      from pg_type t join pg_namespace n on n.oid = t.typnamespace
     where n.nspname = 'public' and t.typtype in ('e', 'd')
       and not exists (select 1 from pg_depend d
                        where d.classid = 'pg_type'::regclass and d.objid = t.oid and d.deptype = 'e')
  loop
    execute alvo.comando;
  end loop;
end $$;
commit;
