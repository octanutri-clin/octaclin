#!/usr/bin/env bash
# Operacoes PostgreSQL do backup leve. Roda dentro da imagem postgres:18 do workflow.
#
# Uso:
#   backup-banco.sh impressao                                   # DATABASE_URL; imprime o hash do catalogo
#   backup-banco.sh impressao-restore                           # idem, em RESTORE_DATABASE_URL
#   backup-banco.sh gerar completo|parcial <impressao> <dump>   # DATABASE_URL; imprime tipo, impressao e bytes_texto
#   backup-banco.sh restaurar-parcial <parcial> <completo> <impressao>
#       # RESTORE_DATABASE_URL e RESTORE_DATABASE_EXPECTED. APAGA o conteudo do banco dedicado antes.
#
# O parcial tem tudo, menos as linhas do catalogo publico de alimentos. Sozinho, ele nao restaura.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CATALOGO=alimentos_composicao
falhar() { echo "$1" >&2; exit 1; }

impressao() {
  local valor
  valor="$(psql "$1" --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --file "$DIR/impressao-catalogo.sql")" || return 1
  # `return`, e nao `exit`: quem chama decide se a falta da impressao interrompe.
  [[ "$valor" =~ ^[0-9a-f]{64}$ ]] || { echo "Impressao do catalogo invalida." >&2; return 1; }
  printf '%s\n' "$valor"
}

# Nao bloqueia o backup: sem impressao o dump continua completo e so nao serve de base para parciais.
impressao_ou_indisponivel() { impressao "$DATABASE_URL" 2>/dev/null || echo indisponivel; }

contem_catalogo() {
  local lista
  lista="$(pg_restore --list "$1")"
  grep -q " TABLE DATA public $CATALOGO " <<< "$lista"
}

dump() {
  local extra=()
  if [ "$1" = parcial ]; then extra=("--exclude-table-data=public.$CATALOGO"); fi
  rm -f -- "$2"
  pg_dump --format=custom --no-owner --no-acl --exclude-extension=timescaledb "${extra[@]}" --file="$2" "$DATABASE_URL"
}

gerar() {
  local tipo="$1" antes="$2" arquivo="$3" depois
  case "$tipo" in
    completo) ;;
    parcial) [[ "$antes" =~ ^[0-9a-f]{64}$ ]] || falhar "Backup parcial exige a impressao do catalogo." ;;
    *) falhar "Tipo de backup invalido." ;;
  esac
  dump "$tipo" "$arquivo"
  depois="$(impressao_ou_indisponivel)"
  # Catalogo mudou entre o planejamento e o dump: o parcial apontaria para um completo diferente.
  if [ "$tipo" = parcial ] && [ "$depois" != "$antes" ]; then
    tipo=completo
    antes="$depois"
    dump completo "$arquivo"
    depois="$(impressao_ou_indisponivel)"
  fi
  if [ "$depois" != "$antes" ]; then depois=indisponivel; fi
  if [ "$tipo" = parcial ] && contem_catalogo "$arquivo"; then falhar "O parcial contem o catalogo."; fi
  if [ "$depois" != indisponivel ] && [ "$tipo" = completo ] && ! contem_catalogo "$arquivo"; then
    falhar "O completo nao contem o catalogo."
  fi
  # Tamanho em texto: e assim que o pg_dump recebe os dados, entao aproxima a transferencia cobrada.
  printf 'tipo=%s\nimpressao=%s\nbytes_texto=%s\n' "$tipo" "$depois" "$(pg_restore --file=- "$arquivo" | wc -c)"
}

restaurar_parcial() {
  local parcial="$1" completo="$2" esperada="$3"
  : "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL ausente}"
  : "${RESTORE_DATABASE_EXPECTED:?RESTORE_DATABASE_EXPECTED ausente}"
  [ "$RESTORE_DATABASE_URL" != "${DATABASE_URL:-}" ] || falhar "O restore nao pode usar o banco de origem."
  if contem_catalogo "$parcial"; then falhar "O primeiro arquivo nao e um parcial."; fi
  contem_catalogo "$completo" || falhar "O segundo arquivo nao contem o catalogo."
  psql "$RESTORE_DATABASE_URL" --no-psqlrc --quiet --set "esperado=$RESTORE_DATABASE_EXPECTED" \
    --set "proibido=${OCTACLIN_BACKUP_DATABASE_EXPECTED:-}" --file "$DIR/limpar-restore-dedicado.sql" 2>/dev/null \
    || falhar "Limpeza do banco dedicado recusada ou incompleta."
  restaurar() { pg_restore --exit-on-error --no-owner --no-acl --dbname "$RESTORE_DATABASE_URL" "$@"; }
  restaurar --section=pre-data "$parcial"
  restaurar --data-only --schema=public --table="$CATALOGO" "$completo"
  restaurar --section=data "$parcial"
  restaurar --section=post-data "$parcial"
  [ "$(impressao "$RESTORE_DATABASE_URL")" = "$esperada" ] || falhar "O catalogo restaurado difere do registrado no parcial."
}

case "${1:-}:$#" in
  impressao:1) impressao "${DATABASE_URL:?DATABASE_URL ausente}" ;;
  impressao-restore:1) impressao "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL ausente}" ;;
  gerar:4) : "${DATABASE_URL:?DATABASE_URL ausente}"; gerar "$2" "$3" "$4" ;;
  restaurar-parcial:4) restaurar_parcial "$2" "$3" "$4" ;;
  *) falhar "Uso: backup-banco.sh impressao|impressao-restore|gerar|restaurar-parcial" ;;
esac
