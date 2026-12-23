#!/usr/bin/env bash
# Ensaio do backup leve com dados sinteticos em PostgreSQL descartavel.
# Usa PGHOST, PGPORT e PGUSER. Cria e remove apenas os bancos octaclin_ensaio_*.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
W="$(mktemp -d)"
url() { printf 'postgresql:///%s?host=%s&port=%s&user=%s' "$1" "${PGHOST:-localhost}" "${PGPORT:-5432}" "${PGUSER:-postgres}"; }
sql() { psql "$(url "$1")" -X -qAt -v ON_ERROR_STOP=1 -c "$2"; }
limpar() { for b in origem destino; do sql postgres "drop database if exists octaclin_ensaio_$b" >/dev/null 2>&1 || true; done; rm -rf -- "$W"; }
trap limpar EXIT
falha() { echo "FALHA: $1" >&2; exit 1; }
igual() { [ "$1" = "$2" ] || falha "$3 (esperado: $2; obtido: $1)"; }
campo() { sed -n "s/^$2=//p" "$1"; }

for b in origem destino; do sql postgres "drop database if exists octaclin_ensaio_$b" 2>/dev/null; sql postgres "create database octaclin_ensaio_$b"; done
psql "$(url octaclin_ensaio_origem)" -X -q -v ON_ERROR_STOP=1 <<'SQL'
create extension pgcrypto;
create type situacao as enum ('ativa','inativa');
create table fontes (id int primary key, situacao situacao not null);
insert into fontes values (1,'ativa');
create table alimentos_composicao (
  id uuid primary key, fonte_id int not null references fontes(id), nome text not null,
  dados jsonb not null, hash_registro char(64), criado_em timestamptz not null default now());
insert into alimentos_composicao
  select ('00000000-0000-4000-8000-'||lpad(g::text,12,'0'))::uuid, 1, 'Alimento sintetico '||g,
    (select jsonb_object_agg('nutriente_'||k, k) from generate_series(1,200) k), repeat('a',64), now()
  from generate_series(1,300) g;
create table itens (id serial primary key, tenant_id uuid not null, alimento_id uuid not null references alimentos_composicao(id));
insert into itens (tenant_id, alimento_id) select '00000000-0000-4000-9000-000000000001', id from alimentos_composicao limit 50;
alter table itens enable row level security; alter table itens force row level security;
create policy p on itens using (tenant_id = nullif(current_setting('app.tenant_id', true),'')::uuid);
create function proteger() returns trigger language plpgsql as $$ begin raise exception 'imutavel'; end $$;
create trigger proteger_alimento before insert or update or delete on alimentos_composicao for each row execute function proteger();
create view resumo as select count(*) as total from itens;
SQL
export DATABASE_URL="$(url octaclin_ensaio_origem)"
export RESTORE_DATABASE_URL="$(url octaclin_ensaio_destino)"
export RESTORE_DATABASE_EXPECTED=octaclin_ensaio_destino
banco() { bash "$DIR/backup-banco.sh" "$@"; }

antes="$(banco impressao)"
[[ "$antes" =~ ^[0-9a-f]{64}$ ]] || falha "impressao fora do formato"
igual "$(PGTZ=America/Sao_Paulo PGDATESTYLE='SQL, DMY' banco impressao)" "$antes" "a impressao depende da sessao"

banco gerar completo "$antes" "$W/completo.dump" > "$W/c"
igual "$(campo "$W/c" tipo)" completo "tipo do completo"
igual "$(campo "$W/c" impressao)" "$antes" "impressao do completo"

sql octaclin_ensaio_origem "insert into itens (tenant_id, alimento_id) select '00000000-0000-4000-9000-000000000002', id from alimentos_composicao offset 50 limit 20"
banco gerar parcial "$antes" "$W/parcial.dump" > "$W/p"
igual "$(campo "$W/p" tipo)" parcial "tipo do parcial"
[ "$(campo "$W/p" bytes_texto)" -lt "$(( $(campo "$W/c" bytes_texto) / 10 ))" ] || falha "o parcial nao ficou menor"

# Catalogo alterado depois do planejamento: vira completo na mesma rodada.
sql octaclin_ensaio_origem "alter table alimentos_composicao disable trigger proteger_alimento; update alimentos_composicao set nome = 'Alterado' where nome = 'Alimento sintetico 1'; alter table alimentos_composicao enable trigger proteger_alimento"
depois="$(banco impressao)"
[ "$depois" != "$antes" ] || falha "a impressao ignorou mudanca sem troca de hash_registro"
banco gerar parcial "$antes" "$W/trocado.dump" > "$W/t"
igual "$(campo "$W/t" tipo)" completo "catalogo alterado deveria gerar completo"
igual "$(campo "$W/t" impressao)" "$depois" "impressao do completo refeito"
banco gerar completo "$antes" "$W/indefinido.dump" > "$W/i"
igual "$(campo "$W/i" impressao)" indisponivel "completo com catalogo em mudanca nao pode servir de base"
sql octaclin_ensaio_origem "alter table alimentos_composicao add column extra text"
[ "$(banco impressao)" != "$depois" ] || falha "a impressao ignorou coluna nova"
sql octaclin_ensaio_origem "alter table alimentos_composicao drop column extra"

# Restore combinado, duas vezes: a segunda prova a limpeza do banco dedicado ja preenchido.
for rodada in 1 2; do
  banco restaurar-parcial "$W/parcial.dump" "$W/completo.dump" "$antes"
  igual "$(sql octaclin_ensaio_destino 'select count(*) from itens')" 70 "itens na rodada $rodada"
  igual "$(sql octaclin_ensaio_destino 'select total from resumo')" 70 "view na rodada $rodada"
  igual "$(sql octaclin_ensaio_destino "select count(*) from pg_constraint where contype='f' and convalidated and connamespace='public'::regnamespace")" 2 "chaves estrangeiras"
  igual "$(sql octaclin_ensaio_destino "select count(*) from pg_trigger where not tgisinternal")" 1 "gatilho"
  igual "$(sql octaclin_ensaio_destino "select relforcerowsecurity from pg_class where relname='itens'")" t "RLS forcada"
done
! banco restaurar-parcial "$W/parcial.dump" "$W/trocado.dump" "$antes" 2>/dev/null || falha "aceitou completo de outro catalogo"
sql octaclin_ensaio_destino 'create table sentinela (id int)'
! banco restaurar-parcial "$W/completo.dump" "$W/completo.dump" "$antes" 2>/dev/null || falha "aceitou completo no lugar do parcial"
! RESTORE_DATABASE_EXPECTED=outro_banco banco restaurar-parcial "$W/parcial.dump" "$W/completo.dump" "$antes" 2>/dev/null || falha "limpou banco inesperado"
igual "$(sql octaclin_ensaio_destino "select count(*) from pg_class where relname='sentinela'")" 1 "recusa so depois de apagar o banco"
! RESTORE_DATABASE_URL="$DATABASE_URL" RESTORE_DATABASE_EXPECTED=octaclin_ensaio_origem banco restaurar-parcial "$W/parcial.dump" "$W/completo.dump" "$antes" 2>/dev/null || falha "aceitou restaurar sobre a origem"
igual "$(sql octaclin_ensaio_origem 'select count(*) from itens')" 70 "a origem mudou"

# Sem a tabela, a impressao falha, mas o backup completo continua possivel.
sql octaclin_ensaio_origem 'alter table alimentos_composicao rename to outro_nome'
! banco impressao >/dev/null 2>&1 || falha "impressao sem tabela deveria falhar"
banco gerar completo indisponivel "$W/sem-tabela.dump" > "$W/s"
igual "$(campo "$W/s" impressao)" indisponivel "completo sem impressao"
echo "Ensaio do backup leve aprovado no $(psql "$(url postgres)" -X -qAt -c 'show server_version')."
