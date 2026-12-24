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
create extension pgcrypto; create extension btree_gist; create extension "uuid-ossp";
create table migrations (id serial primary key, timestamp bigint not null, name text not null);
insert into migrations (timestamp, name) values (1, 'Sintetica1');
create table tenants (id uuid primary key);
insert into tenants values ('00000000-0000-4000-9000-000000000001'), ('00000000-0000-4000-9000-000000000002');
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
do $$ declare t text; begin
  foreach t in array array['usuarios','pacientes','profissionais','questionarios','envios_questionario','respostas_checkin',
    'resposta_valores','mensagens_notificacao','outbox_eventos','user_action_logs','consentimentos_lgpd'] loop
    execute format('create table %I (id serial primary key, tenant_id uuid not null references tenants(id), texto text)', t);
    execute format('insert into %I (tenant_id, texto) select id, ''Sintetico'' from tenants', t);
    execute format('alter table %I enable row level security; alter table %I force row level security', t, t);
    execute format($p$create policy p on %I using (tenant_id = nullif(current_setting('app.tenant_id', true),'')::uuid) with check (tenant_id = nullif(current_setting('app.tenant_id', true),'')::uuid)$p$, t);
  end loop; end $$;
create table agenda_consultas (id serial primary key, tenant_id uuid not null, periodo tstzrange not null,
  exclude using gist (tenant_id with =, periodo with &&));
insert into agenda_consultas (tenant_id, periodo) values ('00000000-0000-4000-9000-000000000001', '[2027-01-01,2027-01-02)');
create function proteger() returns trigger language plpgsql as $$ begin raise exception 'imutavel'; end $$;
create trigger proteger_alimento before insert or update or delete on alimentos_composicao for each row execute function proteger();
create view resumo as select count(*) as total from itens;
SQL
export DATABASE_URL="$(url octaclin_ensaio_origem)"
export RESTORE_DATABASE_URL="$(url octaclin_ensaio_destino)"
export RESTORE_DATABASE_EXPECTED=octaclin_ensaio_destino
export RESTORE_ROLE_EXPECTED="${PGUSER:-postgres}"
export OCTACLIN_BACKUP_DATABASE_EXPECTED=octaclin_ensaio_origem
sql postgres "comment on database octaclin_ensaio_destino is 'octaclin:restore-dedicado'"
# Intermediario de comandos: BIN_FALSO na frente do PATH permite simular falhas e concorrencia.
banco() { PATH="${BIN_FALSO:+$BIN_FALSO:}$PATH" bash "$DIR/backup-banco.sh" "$@"; }
falso() { mkdir -p "$W/$1"; printf '#!/usr/bin/env bash\n%s\n' "$3" > "$W/$1/$2"; chmod +x "$W/$1/$2"; }
renomear() { sql octaclin_ensaio_origem "alter table alimentos_composicao disable trigger proteger_alimento; update alimentos_composicao set nome = '$2' where nome = '$1'; alter table alimentos_composicao enable trigger proteger_alimento"; }

antes="$(banco impressao)"
[[ "$antes" =~ ^[0-9a-f]{64}$ ]] || falha "impressao fora do formato"
igual "$(PGTZ=America/Sao_Paulo PGDATESTYLE='SQL, DMY' banco impressao)" "$antes" "a impressao depende da sessao"

banco gerar completo "$antes" "$W/completo.dump" > "$W/c"
igual "$(campo "$W/c" tipo)" completo "tipo do completo"
igual "$(campo "$W/c" impressao)" "$antes" "impressao do completo"

sql octaclin_ensaio_origem "insert into itens (tenant_id, alimento_id) select '00000000-0000-4000-9000-000000000002', id from alimentos_composicao offset 50 limit 20"
banco gerar parcial "$antes" "$W/parcial.dump" > "$W/p"
igual "$(campo "$W/p" tipo)" parcial "tipo do parcial"
manifesto="$(campo "$W/p" manifesto)"
[[ "$manifesto" =~ ^[0-9a-f]{64}$ ]] || falha "parcial sem manifesto"
[ "$(campo "$W/p" bytes_texto)" -lt "$(( $(campo "$W/c" bytes_texto) / 10 ))" ] || falha "o parcial nao ficou menor"

# R4-749-03: a mudanca que aparece logo antes do pg_dump e some logo depois nao entra no dump nem no rotulo.
real="$(command -v pg_dump)"
export W real; declare -fx sql url renomear
falso corrida pg_dump 'renomear "Alimento sintetico 1" "Transitorio"; "$real" "$@"; r=$?; renomear Transitorio "Alimento sintetico 1"; exit $r'
BIN_FALSO="$W/corrida" banco gerar completo "$antes" "$W/corrida.dump" > "$W/k"
igual "$(campo "$W/k" impressao)" "$antes" "impressao do snapshot"
! pg_restore --file=- "$W/corrida.dump" | grep Transitorio >/dev/null || falha "o dump nao usou o snapshot da impressao"
igual "$(banco impressao)" "$antes" "o ensaio de corrida nao voltou ao estado inicial"

# Sem snapshot exportado, ou se a sessao cair antes do dump: completo, sem servir de base.
falso sem-snapshot psql 'case "$*" in *--file*) exec "$(PATH="${PATH#*:}" command -v psql)" "$@" ;; esac; exit 1'
falso sem-sessao pg_dump 'case "$*" in *--snapshot=*) exit 1 ;; esac; exec "$real" "$@"'
for caso in sem-snapshot sem-sessao; do
  BIN_FALSO="$W/$caso" banco gerar parcial "$antes" "$W/$caso.dump" > "$W/n" 2>/dev/null
  igual "$(campo "$W/n" tipo):$(campo "$W/n" impressao)" completo:indisponivel "$caso"
done

# R4-749-11: o psql da sessao termina e o Bash recolhe os descritores antes de o script usa-los.
atraso() { printf "set -T\ntrap 'case \"\$BASH_COMMAND\" in %s) sleep 1 ;; esac' DEBUG\n" "$2" > "$W/$1"; }
atraso atraso.sh '*SESSAO\[*'
BASH_ENV="$W/atraso.sh" BIN_FALSO="$W/sem-snapshot" banco gerar parcial "$antes" "$W/precoce.dump" > "$W/n" 2>/dev/null \
  || falha "a sessao encerrada cedo impediu o completo"
igual "$(campo "$W/n" tipo):$(campo "$W/n" impressao)" completo:indisponivel "sessao encerrada cedo"
# O psql termina depois de os descritores serem copiados: escrever para ele nao pode derrubar o script.
atraso atraso-escrita.sh 'printf*ENTRADA_SESSAO*'
falso morre-depois psql 'case "$*" in *--file*) exec "$(PATH="${PATH#*:}" command -v psql)" "$@" ;; esac; sleep 0.3; exit 1'
BASH_ENV="$W/atraso-escrita.sh" BIN_FALSO="$W/morre-depois" banco gerar parcial "$antes" "$W/fechada.dump" > "$W/n" 2>/dev/null \
  || falha "escrever para a sessao encerrada impediu o completo"
igual "$(campo "$W/n" tipo):$(campo "$W/n" impressao)" completo:indisponivel "escrita para sessao encerrada"

# Catalogo alterado depois do planejamento: vira completo na mesma rodada, com a impressao do proprio snapshot.
renomear 'Alimento sintetico 1' Alterado
depois="$(banco impressao)"
[ "$depois" != "$antes" ] || falha "a impressao ignorou mudanca sem troca de hash_registro"
banco gerar parcial "$antes" "$W/trocado.dump" > "$W/t"
igual "$(campo "$W/t" tipo)" completo "catalogo alterado deveria gerar completo"
igual "$(campo "$W/t" impressao)" "$depois" "impressao do completo refeito"
sql octaclin_ensaio_origem "alter table alimentos_composicao add column extra text"
[ "$(banco impressao)" != "$depois" ] || falha "a impressao ignorou coluna nova"
sql octaclin_ensaio_origem "alter table alimentos_composicao drop column extra"

# R4-749-08: indice legivel com conteudo ilegivel nao pode passar.
real_restore="$(command -v pg_restore)"; export real_restore
falso truncado pg_restore 'case "$*" in *--file=-*) echo parte; exit 1 ;; esac; exec "$real_restore" "$@"'
! BIN_FALSO="$W/truncado" banco gerar completo "$antes" "$W/ruim.dump" > "$W/r" 2>/dev/null || falha "aceitou dump ilegivel"
[ ! -s "$W/r" ] || falha "publicou saida de dump ilegivel"

# Restore combinado, duas vezes: a segunda prova a limpeza do banco dedicado ja preenchido.
restaurar() { banco restaurar-parcial "$W/parcial.dump" "$W/completo.dump" "$antes" "$manifesto"; }
for rodada in 1 2; do
  restaurar
  igual "$(sql octaclin_ensaio_destino 'select count(*) from itens')" 70 "itens na rodada $rodada"
  igual "$(sql octaclin_ensaio_destino 'select total from resumo')" 70 "view na rodada $rodada"
  igual "$(sql octaclin_ensaio_destino "select count(*) from pg_constraint where contype in ('f','x') and convalidated and connamespace='public'::regnamespace")" 14 "restricoes"
  igual "$(sql octaclin_ensaio_destino "select count(*) from pg_trigger where not tgisinternal")" 1 "gatilho"
  igual "$(sql octaclin_ensaio_destino "select relforcerowsecurity from pg_class where relname='itens'")" t "RLS forcada"
done

# A partir daqui toda recusa precisa preservar o restore anterior (R4-749-05, 06 e 09).
sql octaclin_ensaio_destino 'create table sentinela (id int)'
recusa() {
  local nome="$1"; shift
  if "$@" >"$W/saida" 2>"$W/erro"; then falha "aceitou: $nome"; fi
  # Lista fechada: nada do diagnostico nativo pode aparecer (R4-749-07).
  if grep -vE '^(Falha na etapa: [a-z ]+( \(SQLSTATE [0-9A-Z]{5}\))?\.|Restore do parcial recusado ou incompleto; o banco dedicado ficou como estava\.|O (primeiro|segundo) arquivo [a-z ]+\.|Restore do completo recusado ou incompleto\.|O dump nao contem o catalogo: parcial nao restaura sozinho\.|O restore nao pode usar o banco de origem\.|.*: line [0-9]+: (RESTORE_|OCTACLIN_)[A-Z_]+: [A-Z_]+ ausente)$' <(cat "$W/erro" "$W/saida") >/dev/null; then
    falha "diagnostico alem da etapa: $nome"
  fi
  igual "$(sql octaclin_ensaio_destino "select (select count(*) from sentinela)||':'||(select count(*) from itens)")" 0:70 "estado anterior perdido: $nome"
  igual "$(sql octaclin_ensaio_origem 'select count(*) from itens')" 70 "a origem mudou: $nome"
}
com() { local variaveis=(); while [ "$1" != -- ]; do variaveis+=("$1"); shift; done; shift; ( export "${variaveis[@]}"; "$@" ); }
recusa "completo de outro catalogo" banco restaurar-parcial "$W/parcial.dump" "$W/trocado.dump" "$antes" "$manifesto"
grep -q OC001 "$W/erro" || falha "catalogo divergente sem codigo proprio"
recusa "estrutura diferente do snapshot" banco restaurar-parcial "$W/parcial.dump" "$W/completo.dump" "$antes" "$antes"
grep -q OC002 "$W/erro" || falha "estrutura divergente sem codigo proprio"
recusa "completo no lugar do parcial" banco restaurar-parcial "$W/completo.dump" "$W/completo.dump" "$antes" "$manifesto"
recusa "outro banco esperado" com RESTORE_DATABASE_EXPECTED=outro -- restaurar
recusa "outra role esperada" com RESTORE_ROLE_EXPECTED=outra -- restaurar
recusa "destino igual ao proibido" com OCTACLIN_BACKUP_DATABASE_EXPECTED=octaclin_ensaio_destino -- restaurar
for variavel in RESTORE_DATABASE_EXPECTED RESTORE_ROLE_EXPECTED OCTACLIN_BACKUP_DATABASE_EXPECTED; do
  recusa "$variavel ausente" com "$variavel=" -- restaurar
done
recusa "origem como destino" com "RESTORE_DATABASE_URL=$DATABASE_URL" RESTORE_DATABASE_EXPECTED=octaclin_ensaio_origem -- restaurar
grep -q 'banco de origem' "$W/erro" || falha "a recusa da URL de origem nao veio antes da conexao"
# Mesmo com todas as variaveis apontadas para a origem, falta a marca no banco.
recusa "origem sem marca" com DATABASE_URL= "RESTORE_DATABASE_URL=$DATABASE_URL" RESTORE_DATABASE_EXPECTED=octaclin_ensaio_origem OCTACLIN_BACKUP_DATABASE_EXPECTED=outro -- restaurar
grep -q OC000 "$W/erro" || falha "a recusa da origem nao veio da guarda"
sql postgres "comment on database octaclin_ensaio_destino is null"
recusa "destino sem marca" restaurar
# R4-749-10: o completo passa pela mesma prova, na propria conexao que limpa e restaura.
recusa "completo em destino sem marca" banco restaurar-completo "$W/completo.dump"
grep -q OC000 "$W/erro" || falha "a recusa do completo nao veio da guarda"
sql postgres "comment on database octaclin_ensaio_destino is 'octaclin:restore-dedicado'"

recusa "completo em outro banco esperado" com RESTORE_DATABASE_EXPECTED=outro -- banco restaurar-completo "$W/completo.dump"
recusa "completo com outra role esperada" com RESTORE_ROLE_EXPECTED=outra -- banco restaurar-completo "$W/completo.dump"
recusa "completo em destino proibido" com OCTACLIN_BACKUP_DATABASE_EXPECTED=octaclin_ensaio_destino -- banco restaurar-completo "$W/completo.dump"
recusa "completo sem role esperada" com RESTORE_ROLE_EXPECTED= -- banco restaurar-completo "$W/completo.dump"
recusa "completo na origem" com DATABASE_URL= "RESTORE_DATABASE_URL=$DATABASE_URL" RESTORE_DATABASE_EXPECTED=octaclin_ensaio_origem OCTACLIN_BACKUP_DATABASE_EXPECTED=outro -- banco restaurar-completo "$W/completo.dump"
# R4-749-12: um parcial nunca e restaurado sozinho.
recusa "parcial como completo" banco restaurar-completo "$W/parcial.dump"
grep -q 'parcial nao restaura sozinho' "$W/erro" || falha "o parcial chegou ao banco dedicado"

# R4-749-07: a falha no meio do restore desfaz tudo e nao mostra valor de linha.
falso linha pg_restore '"$real_restore" "$@" || exit; for a in "$@"; do case "$a" in --file=*/dados.sql) sed -i "s/^1\t00000000-0000-4000-9000-000000000001\tSintetico/x&VALOR-CLINICO-SINTETICO/" "${a#--file=}" ;; esac; done'
recusa "linha invalida" com "BIN_FALSO=$W/linha" -- restaurar
grep -q 'SQLSTATE 22P02' "$W/erro" || falha "a falha de linha nao foi exercitada"
! grep -qE 'SINTETICO|CONTEXT|DETAIL|COPY|postgresql:' "$W/erro" "$W/saida" || falha "diagnostico com conteudo de linha"
restaurar
igual "$(sql octaclin_ensaio_destino "select count(*) from pg_class where relname='sentinela'")" 0 "a limpeza nao cobriu tabela extra"

# O completo sozinho, sobre o banco ja preenchido: volta aos 50 itens do proprio dump.
banco restaurar-completo "$W/completo.dump"
igual "$(sql octaclin_ensaio_destino "select (select count(*) from itens)||':'||(select count(*) from alimentos_composicao)")" 50:300 "restore do completo"
igual "$(banco impressao-restore)" "$antes" "impressao do completo restaurado"

# Sem a tabela, a impressao falha, mas o backup completo continua possivel.
sql octaclin_ensaio_origem 'alter table alimentos_composicao rename to outro_nome'
! banco impressao >/dev/null 2>&1 || falha "impressao sem tabela deveria falhar"
banco gerar completo indisponivel "$W/sem-tabela.dump" > "$W/s" 2>/dev/null
igual "$(campo "$W/s" impressao)" indisponivel "completo sem impressao"
echo "Ensaio do backup leve aprovado no $(psql "$(url postgres)" -X -qAt -c 'show server_version')."
