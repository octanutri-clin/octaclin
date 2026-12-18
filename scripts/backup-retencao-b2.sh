#!/usr/bin/env bash
# Retencao do bucket de backup B2 (CV-03, decisao P2: nenhum backup recuperavel alem de 30 dias).
#
# Uso:
#   backup-retencao-b2.sh verificar   # workflow operacional: so leitura (ACL, Object Lock, lifecycle efetivo)
#   backup-retencao-b2.sh aplicar     # via administrativa: preflight, grava o lifecycle versionado e confere
#
# Variaveis: B2_BACKUP_BUCKET, B2_BACKUP_ENDPOINT, OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA (true|false),
# GITHUB_OUTPUT (opcional). Nao imprime credenciais nem respostas brutas do provedor.
#
# Teto: o B2 aplica o lifecycle uma vez por dia. Uma versao pode ficar ate 1 dia alem de cada prazo, entao o pior
# caso de uma regra e Expiration.Days + NoncurrentDays + 2 dias desde a gravacao. Object Lock retem a versao ate o fim
# do prazo, e a exclusao ocorre na proxima rodada: prazo + 1 dia.
set -euo pipefail

TETO_DIAS=30
CADENCIA_DIAS=1
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
POLITICA="$RAIZ/.github/backblaze-backup-lifecycle.json"

falhar() { echo "$1" >&2; exit 1; }

: "${B2_BACKUP_BUCKET:?B2_BACKUP_BUCKET ausente}"
: "${B2_BACKUP_ENDPOINT:?B2_BACKUP_ENDPOINT ausente}"
OBRIGATORIA="${OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA:-false}"

s3api() { aws s3api "$1" --bucket "$B2_BACKUP_BUCKET" --endpoint-url "$B2_BACKUP_ENDPOINT" "${@:2}"; }

validar_politica_versionada() {
  jq -e --argjson teto "$TETO_DIAS" --argjson cad "$CADENCIA_DIAS" '
    [.Rules[] | select(.Expiration.Days != null)] as $r
    | ($r | length) > 0
    and all($r[]; (.NoncurrentVersionExpiration.NoncurrentDays | type) == "number"
      and .Expiration.Days + .NoncurrentVersionExpiration.NoncurrentDays + 2 * $cad <= $teto)
  ' "$POLITICA" >/dev/null || falhar "Politica versionada permite versao recuperavel alem de ${TETO_DIAS} dias."
}

verificar_acl() {
  local acl
  acl="$(s3api get-bucket-acl --output json)" || falhar "Nao foi possivel ler a ACL do bucket."
  printf '%s' "$acl" | jq -e '[.Grants[] | select((.Grantee.URI? // "") | contains("AllUsers"))] | length == 0' >/dev/null \
    || falhar "Bucket de backup com ACL publica ou resposta invalida."
}

# Separa o teto de retencao (sempre obrigatorio) da imutabilidade (obrigatoria so por variavel).
verificar_object_lock() {
  local erro saida status lock
  erro="$(mktemp)"
  set +e
  saida="$(s3api get-object-lock-configuration --output json 2>"$erro")"
  status=$?
  set -e
  if [ "$status" -ne 0 ]; then
    if grep -q "ObjectLockConfigurationNotFoundError" "$erro"; then
      lock='{}'
    else
      rm -f "$erro"
      falhar "Nao foi possivel ler o Object Lock do bucket: teto de ${TETO_DIAS} dias nao verificado."
    fi
  else
    lock="$saida"
  fi
  rm -f "$erro"
  printf '%s' "$lock" | jq -e --argjson teto "$TETO_DIAS" --argjson cad "$CADENCIA_DIAS" '
    def prazo_ok($p): $p == null or (
      (($p.Years // 0) == 0) and (($p.Days // 0) | type) == "number" and ($p.Days // 0) + $cad <= $teto);
    type == "object" and ((.ObjectLockConfiguration // .) as $c
      | ($c | type) == "object"
      and (($c.ObjectLockEnabled // "") != "Enabled"
        or (prazo_ok($c.Rule.DefaultRetention) and prazo_ok($c.Rule.DefaultRetention.DefaultEventHold))))
  ' >/dev/null || falhar "Object Lock acima do teto de ${TETO_DIAS} dias, ou resposta invalida."
  IMUTABILIDADE="nao_comprovada"
  if printf '%s' "$lock" | jq -e '
    (.ObjectLockConfiguration // .) as $c
    | $c.ObjectLockEnabled == "Enabled" and $c.Rule.DefaultRetention.Mode == "COMPLIANCE"
      and (($c.Rule.DefaultRetention.Days // 0) > 0)
  ' >/dev/null; then
    IMUTABILIDADE="object_lock_compliance"
  fi
  if [ "$OBRIGATORIA" = "true" ] && [ "$IMUTABILIDADE" != "object_lock_compliance" ]; then
    falhar "Object Lock COMPLIANCE com retencao padrao nao foi comprovado para o bucket."
  fi
}

# O lifecycle efetivo precisa conter cada regra versionada com os mesmos prazos, incluindo NoncurrentDays.
verificar_lifecycle_efetivo() {
  local ciclo
  ciclo="$(s3api get-bucket-lifecycle-configuration --output json)" || falhar "Nao foi possivel ler o lifecycle do bucket."
  printf '%s' "$ciclo" | jq -e --slurpfile politica "$POLITICA" '
    . as $remoto
    | all($politica[0].Rules[] | select(.Expiration.Days != null); . as $esperada
      | any($remoto.Rules[]; .ID == $esperada.ID and .Status == "Enabled"
          and .Filter.Prefix == $esperada.Filter.Prefix
          and .Expiration.Days == $esperada.Expiration.Days
          and .NoncurrentVersionExpiration.NoncurrentDays == $esperada.NoncurrentVersionExpiration.NoncurrentDays))
  ' >/dev/null || falhar "Lifecycle efetivo do bucket diverge da politica versionada de ${TETO_DIAS} dias."
}

registrar_saida() {
  if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "imutabilidade=$IMUTABILIDADE" >> "$GITHUB_OUTPUT"; fi
  echo "imutabilidade=$IMUTABILIDADE"
}

case "${1:-}" in
  verificar)
    validar_politica_versionada
    verificar_acl
    verificar_object_lock
    verificar_lifecycle_efetivo
    registrar_saida
    ;;
  aplicar)
    # Preflight completo antes da unica mutacao; depois, conferencia da regra efetiva.
    validar_politica_versionada
    verificar_acl
    verificar_object_lock
    s3api get-bucket-lifecycle-configuration --output json >/dev/null 2>&1 \
      || echo "Lifecycle atual ausente ou ilegivel; seguindo para a gravacao." >&2
    s3api put-bucket-lifecycle-configuration --lifecycle-configuration "file://$POLITICA" >/dev/null \
      || falhar "Gravacao do lifecycle falhou: a credencial precisa de escrita nas configuracoes do bucket."
    echo "Lifecycle gravado." >&2
    verificar_lifecycle_efetivo
    echo "Lifecycle efetivo conferido." >&2
    registrar_saida
    ;;
  *)
    falhar "Uso: backup-retencao-b2.sh verificar|aplicar"
    ;;
esac
