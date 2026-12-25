#!/usr/bin/env bash
# Publica o backup da rodada: gera o dump, confere, envia ao B2 e grava os resultados em GITHUB_OUTPUT.
#
# Um parcial so pode existir se o completo de que depende durar mais que ele (R4-749-01). O bloqueio padrao do bucket pode
# mudar depois do plano, entao o checksum sobe antes, como sonda: ele recebe o mesmo prazo que o parcial receberia. Sem
# janela, o parcial nem chega ao bucket e a rodada publica um completo. O prazo do parcial gravado e conferido de novo;
# se tiver mudado nesse intervalo, o completo tambem sai e o inventario acusa a versao que ficou por baixo.
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ARQUIVO="${BACKUP_DIR:?}/${BACKUP_FILE:?}"
: "${GITHUB_OUTPUT:?}" "${SNAPSHOT_AT:?}" "${TIPO:?}" "${IMPRESSAO:?}" "${B2_BACKUP_BUCKET:?}" "${B2_BACKUP_ENDPOINT:?}"
falhar() { echo "::error::$1" >&2; exit 1; }
banco() { docker run --rm -e DATABASE_URL -v "$BACKUP_DIR:/backup" -v "$RAIZ/scripts:/scripts:ro" postgres:18 "$@"; }
campo() { sed -n "s/^$1=//p" "$BACKUP_DIR/dump.txt"; }
enviar() { aws s3 cp "$1" "s3://$B2_BACKUP_BUCKET/$2" --endpoint-url "$B2_BACKUP_ENDPOINT" --sse AES256 --no-progress --only-show-errors "${@:3}" \
  || falhar "Envio ao B2 nao concluido."; }

# Deixa tipo, impressao, copia, sha256, destinos e metadados do ultimo dump gerado.
preparar() {
  local pedido="$1"
  # O tipo final pode virar completo se o catalogo mudar depois do planejamento.
  banco bash /scripts/backup-banco.sh gerar "$pedido" "$IMPRESSAO" "/backup/$BACKUP_FILE" > "$BACKUP_DIR/dump.txt"
  test -s "$ARQUIVO"
  [ "$(grep -cEx '(tipo|impressao|manifesto|bytes_texto)=[0-9a-z]+' "$BACKUP_DIR/dump.txt")" = 4 ] || falhar "Resultado do dump invalido."
  tipo="$(campo tipo)"
  impressao="$(campo impressao)"
  # O erro nativo pode trazer valores de linha: ele fica fora do log.
  banco pg_restore --list "/backup/$BACKUP_FILE" >/dev/null 2>&1 || falhar "O indice do dump nao pode ser lido."
  sha256="$(sha256sum "$ARQUIVO" | awk '{print $1}')"
  printf '%s\n' "$sha256" > "$ARQUIVO.sha256"
  copia=padrao
  if [ "${OCTACLIN_BACKUP_MODO:-completo}" = economico ] && [ "$tipo" = completo ]; then copia=duravel; fi
  destinos="$(node "$RAIZ/scripts/backup-producao.mjs" destinos "$BACKUP_FILE" "$SNAPSHOT_AT" "$copia" | jq -ce '.destinos')"
  metadados="$(node "$RAIZ/scripts/backup-catalogo.mjs" metadados "$tipo" "$sha256" "$SNAPSHOT_AT" "$impressao" \
    "${COMPLETO:-}" "${COMPLETO_SHA256:-}" "${COMPLETO_VERSAO:-}" "$(campo manifesto)")"
}
enviar_dumps() {
  local chave
  while IFS= read -r chave; do enviar "$ARQUIVO" "$chave" --metadata "$metadados"; done < <(printf '%s' "$destinos" | jq -r '.[]')
}
enviar_somas() {
  local chave
  while IFS= read -r chave; do
    enviar "$ARQUIVO.sha256" "$chave.sha256" --content-type text/plain
  done < <(printf '%s' "$destinos" | jq -r '.[]')
}
janela_coberta() {
  local janela
  janela="$(node "$RAIZ/scripts/backup-catalogo.mjs" conferir-janela "$1" "$COMPLETO" "$COMPLETO_VERSAO" "$COMPLETO_DESDE" "$2")"
  printf '%s' "$janela" | jq -e '.coberta == true' >/dev/null
}
publicar_parcial() {
  enviar_somas
  janela_coberta "$(printf '%s' "$destinos" | jq -c 'map(. + ".sha256")')" 1 || return 1
  enviar_dumps
  janela_coberta "$destinos" 0
}

substituido=false
preparar "$TIPO"
if [ "$tipo" = parcial ] && ! publicar_parcial; then
  echo "::warning::A retencao do parcial nao cabe na do completo de que depende; a rodada publica um completo."
  substituido=true
  preparar completo
  [ "$tipo" = completo ] || falhar "A substituicao do parcial nao gerou um completo."
fi
if [ "$tipo" = completo ]; then
  enviar_dumps
  enviar_somas
fi
{
  printf '%s=%s\n' tipo "$tipo" impressao "$impressao" bytes_texto "$(campo bytes_texto)" copia "$copia" sha256 "$sha256" \
    metadados "$metadados" chaves "$destinos" daily_key "$(printf '%s' "$destinos" | jq -er '.[0]')" substituido "$substituido"
} >> "$GITHUB_OUTPUT"
