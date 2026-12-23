-- Esvazia o banco DEDICADO de restore antes do restore combinado. Extensoes sao preservadas.
-- Roda dentro da transacao do backup-banco.sh: sem ela, a limpeza ficaria valendo mesmo com o restore falho.
-- A marca no banco e a prova independente das variaveis. O proprietario grava uma unica vez, no banco dedicado:
--   comment on database "<banco-dedicado>" is 'octaclin:restore-dedicado';
\set ON_ERROR_STOP on
select set_config('octaclin.restore_esperado', :'esperado', true),
       set_config('octaclin.role_esperada', :'role_esperada', true),
       set_config('octaclin.origem_proibida', :'proibido', true);
do $$
declare alvo record;
begin
  if '' in (current_setting('octaclin.restore_esperado'), current_setting('octaclin.role_esperada'),
            current_setting('octaclin.origem_proibida'))
     or current_database() <> current_setting('octaclin.restore_esperado')
     or current_database() = current_setting('octaclin.origem_proibida')
     or current_user <> current_setting('octaclin.role_esperada')
     or (select shobj_description(oid, 'pg_database') from pg_database where datname = current_database())
        is distinct from 'octaclin:restore-dedicado' then
    raise exception using errcode = 'OC000', message = 'Banco conectado nao e o banco dedicado de restore.';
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
