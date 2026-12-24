-- Prova, no servidor e na propria conexao que vai apagar dados, que este e o banco DEDICADO de restore.
-- A marca no banco e a prova independente das variaveis. O proprietario grava uma unica vez, no banco dedicado:
--   comment on database "<banco-dedicado>" is 'octaclin:restore-dedicado';
\set ON_ERROR_STOP on
select set_config('octaclin.restore_esperado', :'esperado', false),
       set_config('octaclin.role_esperada', :'role_esperada', false),
       set_config('octaclin.origem_proibida', :'proibido', false);
do $$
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
end $$;
