#!/usr/bin/env bash
# Operacoes PostgreSQL do backup leve. Roda dentro da imagem postgres:18 do workflow.
#
# Uso:
#   backup-banco.sh impressao                                   # DATABASE_URL; imprime o hash do catalogo
#   backup-banco.sh impressao-restore                           # idem, em RESTORE_DATABASE_URL
#   backup-banco.sh gerar completo|parcial <impressao> <dump>   # DATABASE_URL; imprime tipo, impressao, manifesto e bytes_texto
#   backup-banco.sh restaurar-parcial <parcial> <completo> <impressao> <manifesto>
#       # APAGA e refaz o banco dedicado em uma unica transacao. Exige RESTORE_DATABASE_URL, RESTORE_DATABASE_EXPECTED,
#       # RESTORE_ROLE_EXPECTED, OCTACLIN_BACKUP_DATABASE_EXPECTED e a marca do banco (identidade-restore-dedicado.sql).
#   backup-banco.sh restaurar-completo <completo>               # idem; sem transacao unica, porque nao guarda o estado anterior
#
# O parcial tem tudo, menos as linhas do catalogo publico de alimentos. Sozinho, ele nao restaura.
# Diagnostico nativo do PostgreSQL pode trazer valores de linha: ele nunca sai daqui, so a etapa e o SQLSTATE.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CATALOGO=alimentos_composicao
SNAPSHOT=""
TMP="$(mktemp -d)"
chmod 700 "$TMP"
trap 'rm -rf -- "$TMP"' EXIT
falhar() { echo "$1" >&2; exit 1; }

# etapa <nome> <comando...>: em caso de falha, informa so o nome e o SQLSTATE.
etapa() {
  local nome="$1" codigo
  shift
  if "$@" 2>"$TMP/diagnostico"; then return 0; fi
  codigo="$(sed -nE 's/^.*(ERROR|FATAL):  ([0-9A-Z]{5})$/\2/p' "$TMP/diagnostico" | head -n 1)"
  echo "Falha na etapa: $nome${codigo:+ (SQLSTATE $codigo)}." >&2
  return 1
}
consultar() { psql "$1" --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --set VERBOSITY=sqlstate "${@:2}"; }

# Le um hash. Com SNAPSHOT aberto, a leitura ve exatamente o que o pg_dump vera.
ler_hash() {
  local nome="$1" url="$2" sql="$3" valor
  local visao=()
  if [ -n "$SNAPSHOT" ]; then
    visao=(--command "begin isolation level repeatable read, read only" --command "set transaction snapshot '$SNAPSHOT'")
  fi
  valor="$(OCTACLIN_ARQUIVO_MANIFESTO="$TMP/manifesto" etapa "$nome" consultar "$url" "${visao[@]}" --file "$DIR/$sql")" || return 1
  # `return`, e nao `exit`: quem chama decide se a falta do hash interrompe.
  [[ "$valor" =~ ^[0-9a-f]{64}$ ]] || { echo "Hash invalido na etapa: $nome." >&2; return 1; }
  printf '%s\n' "$valor"
}
impressao() { ler_hash "impressao do catalogo" "$1" impressao-catalogo.sql; }

# Mantem uma transacao aberta e exporta o snapshot dela. A sessao termina junto com este script.
abrir_snapshot() {
  local valor resultado=0
  coproc SESSAO { consultar "$DATABASE_URL" 2>/dev/null; }
  # Se o psql ja terminou, o Bash apaga SESSAO: descritor ausente ou fechado e so snapshot indisponivel (R4-749-11).
  # As copias mantem a sessao aberta ate o fim do script.
  { exec {ENTRADA_SESSAO}>&"${SESSAO[1]:-x}" {SAIDA_SESSAO}<&"${SESSAO[0]:-x}"; } 2>/dev/null || return 1
  # Escrever para um processo encerrado mataria o script com SIGPIPE.
  trap '' PIPE
  # O provedor derruba transacao ociosa; esta espera o dump inteiro.
  printf '%s\n' "set idle_in_transaction_session_timeout = 0;" "begin isolation level repeatable read, read only;" \
    "select pg_export_snapshot();" >&"$ENTRADA_SESSAO" 2>/dev/null || resultado=1
  trap - PIPE
  [ "$resultado" = 0 ] || return 1
  IFS= read -r -t 60 valor <&"$SAIDA_SESSAO" || return 1
  [[ "$valor" =~ ^[0-9A-Fa-f-]+$ ]] || return 1
  SNAPSHOT="$valor"
}

contem_catalogo() {
  etapa "leitura do indice do dump" pg_restore --list "$1" > "$TMP/indice" || falhar "Dump ilegivel."
  grep -q " TABLE DATA public $CATALOGO " "$TMP/indice"
}

dump() {
  local extra=()
  if [ "$1" = parcial ]; then extra+=("--exclude-table-data=public.$CATALOGO"); fi
  if [ -n "$SNAPSHOT" ]; then extra+=("--snapshot=$SNAPSHOT"); fi
  rm -f -- "$2"
  etapa "dump $1" pg_dump --format=custom --no-owner --no-acl --exclude-extension=timescaledb "${extra[@]}" --file="$2" "$DATABASE_URL"
}

gerar() {
  local tipo="$1" planejada="$2" arquivo="$3" atual=indisponivel manifesto=indisponivel bytes
  case "$tipo" in
    completo) ;;
    parcial) [[ "$planejada" =~ ^[0-9a-f]{64}$ ]] || falhar "Backup parcial exige a impressao do catalogo." ;;
    *) falhar "Tipo de backup invalido." ;;
  esac
  # Impressao, manifesto e dump leem o mesmo snapshot. Sem essa prova, a rodada e completa e nao serve de base.
  if abrir_snapshot; then
    atual="$(impressao "$DATABASE_URL")" || atual=indisponivel
  else
    echo "Snapshot compartilhado indisponivel." >&2
  fi
  if [ "$tipo" = parcial ]; then
    if [ "$atual" != "$planejada" ]; then
      tipo=completo
    else
      manifesto="$(ler_hash "manifesto de origem" "$DATABASE_URL" impressao-estrutura.sql)" || { manifesto=indisponivel; tipo=completo; }
    fi
  fi
  if ! dump "$tipo" "$arquivo"; then
    [ -n "$SNAPSHOT" ] || falhar "Dump nao concluido."
    # A sessao do snapshot pode ter caido: o backup do dia vale mais que a economia.
    tipo=completo; atual=indisponivel; SNAPSHOT=""
    dump completo "$arquivo" || falhar "Dump nao concluido."
  fi
  if [ "$tipo" = completo ]; then manifesto=indisponivel; fi
  if [ "$tipo" = parcial ] && contem_catalogo "$arquivo"; then falhar "O parcial contem o catalogo."; fi
  if [ "$tipo" = completo ] && [ "$atual" != indisponivel ] && ! contem_catalogo "$arquivo"; then
    falhar "O completo nao contem o catalogo."
  fi
  # Tamanho em texto: e assim que o pg_dump recebe os dados, entao aproxima a transferencia cobrada.
  # Tambem le o dump inteiro; em comando separado, porque um printf esconderia a falha.
  bytes="$(etapa "leitura integral do dump" pg_restore --file=- "$arquivo" | wc -c)" || falhar "Dump ilegivel."
  printf 'tipo=%s\nimpressao=%s\nmanifesto=%s\nbytes_texto=%s\n' "$tipo" "$atual" "$manifesto" "$bytes"
}

exigir_destino() {
  : "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL ausente}"
  : "${RESTORE_DATABASE_EXPECTED:?RESTORE_DATABASE_EXPECTED ausente}"
  : "${RESTORE_ROLE_EXPECTED:?RESTORE_ROLE_EXPECTED ausente}"
  : "${OCTACLIN_BACKUP_DATABASE_EXPECTED:?OCTACLIN_BACKUP_DATABASE_EXPECTED ausente}"
  [ "$RESTORE_DATABASE_URL" != "${DATABASE_URL:-}" ] || falhar "O restore nao pode usar o banco de origem."
}
extrair() { etapa "leitura de $1" pg_restore --no-owner --no-acl --file="$TMP/$1.sql" "${@:2}" || falhar "Dump ilegivel."; }
no_destino() {
  consultar "$RESTORE_DATABASE_URL" --set "esperado=$RESTORE_DATABASE_EXPECTED" --set "role_esperada=$RESTORE_ROLE_EXPECTED" \
    --set "proibido=$OCTACLIN_BACKUP_DATABASE_EXPECTED" "$@"
}

# A prova de identidade e o primeiro comando da mesma conexao que apaga e restaura (R4-749-10).
restaurar_completo() {
  exigir_destino
  contem_catalogo "$1" || falhar "O dump nao contem o catalogo: parcial nao restaura sozinho."
  extrair completo --clean --if-exists "$1"
  etapa "restore completo" no_destino --file "$DIR/identidade-restore-dedicado.sql" --file "$TMP/completo.sql" >/dev/null \
    || falhar "Restore do completo recusado ou incompleto."
}

restaurar_parcial() {
  local parcial="$1" completo="$2" catalogo="$3" manifesto="$4"
  exigir_destino
  [[ "$catalogo" =~ ^[0-9a-f]{64}$ && "$manifesto" =~ ^[0-9a-f]{64}$ ]] || falhar "Impressao ou manifesto do parcial invalido."
  if contem_catalogo "$parcial"; then falhar "O primeiro arquivo nao e um parcial."; fi
  contem_catalogo "$completo" || falhar "O segundo arquivo nao contem o catalogo."
  # Primeiro materializa tudo: um dump ilegivel falha antes de o banco ser tocado.
  extrair estrutura --section=pre-data "$parcial"
  extrair catalogo --data-only --schema=public --table="$CATALOGO" "$completo"
  extrair dados --section=data "$parcial"
  extrair indices --section=post-data "$parcial"
  OCTACLIN_ARQUIVO_MANIFESTO="$TMP/manifesto" OCTACLIN_ARQUIVO_CONFERENCIA="$TMP/conferencia" \
    etapa "restore combinado" no_destino --single-transaction \
    --set "catalogo_esperado=$catalogo" --set "manifesto_esperado=$manifesto" \
    --file "$DIR/limpar-restore-dedicado.sql" --file "$TMP/estrutura.sql" --file "$TMP/catalogo.sql" \
    --file "$TMP/dados.sql" --file "$TMP/indices.sql" --file "$DIR/conferir-restore-parcial.sql" >/dev/null \
    || falhar "Restore do parcial recusado ou incompleto; o banco dedicado ficou como estava."
}

case "${1:-}:$#" in
  impressao:1) impressao "${DATABASE_URL:?DATABASE_URL ausente}" ;;
  impressao-restore:1) impressao "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL ausente}" ;;
  gerar:4) : "${DATABASE_URL:?DATABASE_URL ausente}"; gerar "$2" "$3" "$4" ;;
  restaurar-parcial:5) restaurar_parcial "$2" "$3" "$4" "$5" ;;
  restaurar-completo:2) restaurar_completo "$2" ;;
  *) falhar "Uso: backup-banco.sh impressao|impressao-restore|gerar|restaurar-parcial|restaurar-completo" ;;
esac
