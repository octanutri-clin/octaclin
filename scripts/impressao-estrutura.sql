-- Hash do manifesto de restore (migrations, tabelas, RLS e contagens criticas), sem banco e role.
-- Imprime o hash e o deixa em :hash_manifesto para quem incluir este arquivo.
-- Exige OCTACLIN_ARQUIVO_MANIFESTO: arquivo temporario, porque o psql nao encadeia consultas de outro arquivo.
\set ON_ERROR_STOP on
\getenv arquivo OCTACLIN_ARQUIVO_MANIFESTO
\o :arquivo
\ir manifesto-restore-producao.sql
\o
\set manifesto `cat "$OCTACLIN_ARQUIVO_MANIFESTO"`
select encode(sha256(convert_to((:'manifesto'::jsonb - 'banco' - 'role')::text, 'UTF8')), 'hex') as hash_manifesto \gset
\echo :hash_manifesto
