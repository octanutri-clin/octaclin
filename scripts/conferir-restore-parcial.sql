-- Ultimo arquivo da transacao do restore combinado: se algo divergir, o banco dedicado volta ao estado anterior.
\set ON_ERROR_STOP on
reset all;
\getenv saida OCTACLIN_ARQUIVO_CONFERENCIA
\o :saida
\ir impressao-catalogo.sql
\o
\set catalogo_obtido `cat "$OCTACLIN_ARQUIVO_CONFERENCIA"`
\ir impressao-estrutura.sql
select set_config('octaclin.catalogo', (:'catalogo_obtido' = :'catalogo_esperado')::text, true),
       set_config('octaclin.manifesto', (:'hash_manifesto' = :'manifesto_esperado')::text, true);
do $$
begin
  if current_setting('octaclin.catalogo') <> 'true' then
    raise exception using errcode = 'OC001', message = 'Catalogo restaurado diverge do registrado.';
  end if;
  if current_setting('octaclin.manifesto') <> 'true' then
    raise exception using errcode = 'OC002', message = 'Estrutura restaurada diverge do snapshot de origem.';
  end if;
end $$;
