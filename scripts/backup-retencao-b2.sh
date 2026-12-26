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
# caso de uma regra e max(Expiration.Days, prazo do Object Lock) + NoncurrentDays + 2 dias desde a gravacao.
# Nao pressupoe que o lifecycle consiga ocultar uma versao ainda bloqueada.
set -euo pipefail

TETO_DIAS=30
CADENCIA_DIAS=1
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
POLITICA="$RAIZ/.github/backblaze-backup-lifecycle.json"

falhar() { echo "$1" >&2; exit 1; }

: "${B2_BACKUP_BUCKET:?B2_BACKUP_BUCKET ausente}"
: "${B2_BACKUP_ENDPOINT:?B2_BACKUP_ENDPOINT ausente}"
OBRIGATORIA="${OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA:-false}"
case "$OBRIGATORIA" in
  true|false) ;;
  *) falhar "OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA deve ser true ou false." ;;
esac
node "$RAIZ/scripts/backup-producao.mjs" validar-endpoint-b2

s3api() { aws s3api "$1" --bucket "$B2_BACKUP_BUCKET" --endpoint-url "$B2_BACKUP_ENDPOINT" "${@:2}"; }

# Retorna 2 somente quando a CLI confirma a ausencia da configuracao consultada.
# Os diagnosticos brutos ficam no arquivo temporario e nunca saem no log.
ler_configuracao() {
  local erro saida resultado=0
  erro="$(mktemp)" || return 1
  if saida="$(s3api "$1" --output json 2>"$erro")"; then
    printf '%s\n' "$saida"
  elif grep -Eq "^An error occurred \($2\) when calling the $3 operation(:|$)" "$erro"; then
    resultado=2
  else
    resultado=1
  fi
  rm -f "$erro"
  return "$resultado"
}

validar_politica_versionada() {
  LIMITE_LOCK_DIAS="$(jq -e --argjson teto "$TETO_DIAS" --argjson cad "$CADENCIA_DIAS" '
    def dias: type == "number" and . > 0 and . == floor;
    [.Rules[] | select(.Expiration.Days != null)] as $r
    | select(($r | length) > 0
      and all($r[]; (.Expiration.Days | dias) and (.NoncurrentVersionExpiration.NoncurrentDays | dias)
        and .Expiration.Days + .NoncurrentVersionExpiration.NoncurrentDays + 2 * $cad <= $teto))
    | [$r[] | $teto - .NoncurrentVersionExpiration.NoncurrentDays - 2 * $cad] | min
  ' "$POLITICA" 2>/dev/null)" || falhar "Politica versionada permite versao recuperavel alem de ${TETO_DIAS} dias."
}

verificar_acl() {
  local acl
  acl="$(s3api get-bucket-acl --output json 2>/dev/null)" || falhar "Nao foi possivel ler a ACL do bucket."
  printf '%s' "$acl" | jq -es '
    length == 1 and (.[0] | .Owner.ID as $dono
      | ($dono | type == "string" and length > 0)
      and (.Grants | type == "array" and length > 0 and all(.[];
        .Permission == "FULL_CONTROL" and (.Grantee | .Type == "CanonicalUser" and .ID == $dono and (has("URI") | not)))))
  ' >/dev/null 2>&1 \
    || falhar "Bucket de backup com ACL publica ou resposta invalida."
}

# Separa o teto de retencao (sempre obrigatorio) da imutabilidade (obrigatoria so por variavel).
verificar_object_lock() {
  local lock status=0
  lock="$(ler_configuracao get-object-lock-configuration ObjectLockConfigurationNotFoundError GetObjectLockConfiguration)" || status=$?
  IMUTABILIDADE="nao_comprovada"
  # Prazo maximo do bloqueio padrao: entra na conta de quanto um parcial pode durar.
  OBJECT_LOCK_DIAS=0
  case "$status" in
    0)
      lock="$(printf '%s' "$lock" | jq -ers --argjson limite "$LIMITE_LOCK_DIAS" '
        def campos($permitidos): type == "object" and ((keys_unsorted - $permitidos) | length == 0);
        def prazo_ok:
          type == "number" and . == floor and . > 0 and . <= $limite;
        def retencao_ok:
          campos(["Mode", "Days"]) and (.Mode == "COMPLIANCE" or .Mode == "GOVERNANCE") and (.Days | prazo_ok);
        def configuracao_ok:
          campos(["ObjectLockEnabled", "Rule"]) and .ObjectLockEnabled == "Enabled"
          and (if has("Rule") then (.Rule | campos(["DefaultRetention"]) and (.DefaultRetention | retencao_ok)) else true end);
        if length != 1 then empty else .[0] end
        | if has("ObjectLockConfiguration")
          then select(campos(["ObjectLockConfiguration"])) | .ObjectLockConfiguration
          else .
        end
        | select(configuracao_ok)
        | (if .Rule.DefaultRetention.Mode == "COMPLIANCE" then "object_lock_compliance" else "nao_comprovada" end)
          + " \(.Rule.DefaultRetention.Days // 0)"
      ' 2>/dev/null)" || falhar "Object Lock acima do teto de ${TETO_DIAS} dias, ou resposta invalida."
      IMUTABILIDADE="${lock% *}"
      OBJECT_LOCK_DIAS="${lock#* }"
      ;;
    2) ;;
    *)
      falhar "Nao foi possivel ler o Object Lock do bucket: teto de ${TETO_DIAS} dias nao verificado."
      ;;
  esac
  if [ "$OBRIGATORIA" = "true" ] && [ "$IMUTABILIDADE" != "object_lock_compliance" ]; then
    falhar "Object Lock COMPLIANCE com retencao padrao nao foi comprovado para o bucket."
  fi
}

# Valida o formato suportado pelo B2 e canoniza as acoes por prefixo.
normalizar_lifecycle() {
  jq -ces '
    def exige($condicao): if $condicao then . else error("lifecycle invalido") end;
    def campos($permitidos): type == "object" and ((keys_unsorted - $permitidos) | length == 0);
    def dias: type == "number" and . > 0 and . == floor;
    def acoes:
      exige(campos(["Rules"]) and (.Rules | type == "array" and length > 0))
      | [.Rules[]
        | exige(campos(["ID", "Status", "Filter", "Expiration",
          "NoncurrentVersionExpiration", "AbortIncompleteMultipartUpload"]) and .Status == "Enabled"
          and (.Filter | campos(["Prefix"]) and ((.Prefix | type) == "string"))
          and (has("Expiration") or has("NoncurrentVersionExpiration") or has("AbortIncompleteMultipartUpload")))
        | .Filter.Prefix as $p
        | if has("Expiration") then
            (.Expiration | exige(campos(["Days", "ExpiredObjectDeleteMarker"]))
              | if .ExpiredObjectDeleteMarker == true
                then exige(has("Days") | not) | [$p, "marcador", true]
                else exige((.Days | dias) and ((has("ExpiredObjectDeleteMarker") | not) or .ExpiredObjectDeleteMarker == false))
                  | [$p, "ocultar", .Days] end)
          else empty end,
          (if has("NoncurrentVersionExpiration") then
            (.NoncurrentVersionExpiration | exige(campos(["NoncurrentDays"]) and (.NoncurrentDays | dias))
              | [$p, "excluir", .NoncurrentDays])
          else empty end),
          (if has("AbortIncompleteMultipartUpload") then
            (.AbortIncompleteMultipartUpload | exige(campos(["DaysAfterInitiation"]) and (.DaysAfterInitiation | dias))
              | [$p, "cancelar", .DaysAfterInitiation])
          else empty end)] | sort;
    exige(length == 1) | .[0] | acoes
  ' 2>/dev/null
}

# Compara acoes por prefixo, independentemente de ID, ordem e agrupamento.
verificar_lifecycle_efetivo() {
  local ciclo efetivo esperado
  ciclo="$(ler_configuracao get-bucket-lifecycle-configuration NoSuchLifecycleConfiguration GetBucketLifecycleConfiguration)" \
    || falhar "Nao foi possivel ler o lifecycle do bucket."
  esperado="$(normalizar_lifecycle < "$POLITICA")" || falhar "Lifecycle versionado tem formato invalido."
  if ! efetivo="$(printf '%s' "$ciclo" | normalizar_lifecycle)" || [ "$efetivo" != "$esperado" ]; then
    falhar "Lifecycle efetivo do bucket diverge da politica versionada de ${TETO_DIAS} dias."
  fi
}

verificar_lifecycle_anterior() {
  local ciclo status=0
  ciclo="$(ler_configuracao get-bucket-lifecycle-configuration NoSuchLifecycleConfiguration GetBucketLifecycleConfiguration)" || status=$?
  case "$status" in
    0)
      printf '%s' "$ciclo" | normalizar_lifecycle >/dev/null \
        || falhar "Lifecycle anterior do bucket tem formato invalido."
      ;;
    2) echo "Ausencia do lifecycle anterior confirmada." >&2 ;;
    *) falhar "Nao foi possivel ler o lifecycle anterior do bucket." ;;
  esac
}

registrar_saida() {
  if [ -n "${GITHUB_OUTPUT:-}" ]; then
    printf 'imutabilidade=%s\nobject_lock_dias=%s\n' "$IMUTABILIDADE" "$OBJECT_LOCK_DIAS" >> "$GITHUB_OUTPUT"
  fi
  echo "imutabilidade=$IMUTABILIDADE"
}

verificar_inventario() {
  local resumo pendencias resultado
  resumo="$(node "$RAIZ/scripts/backup-inventario-b2.mjs" "$@")" || falhar "Inventario de versoes do backup nao comprovado."
  pendencias="$(printf '%s' "$resumo" | jq -er '.pendentesExpiracao')"
  resultado=comprovado_no_inventario
  if [ "$pendencias" -ne 0 ]; then
    resultado=pendencia_expiracao_legada
    echo "Inventario de backup: $pendencias versao(oes) desbloqueada(s) aguardam expiracao. Teto ainda nao comprovado." >&2
  fi
  if [ -n "${GITHUB_OUTPUT:-}" ]; then
    printf 'retencao=%s\nversoes_pendentes_expiracao=%s\n' "$resultado" "$pendencias" >> "$GITHUB_OUTPUT"
  fi
  echo "retencao=$resultado"
}

case "${1:-}" in
  verificar)
    validar_politica_versionada
    verificar_acl
    verificar_object_lock
    verificar_lifecycle_efetivo
    verificar_inventario
    registrar_saida
    ;;
  aplicar)
    # Preflight completo antes da unica mutacao; depois, conferencia da regra efetiva.
    validar_politica_versionada
    verificar_acl
    verificar_object_lock
    verificar_lifecycle_anterior
    verificar_inventario
    s3api put-bucket-lifecycle-configuration --lifecycle-configuration "file://$POLITICA" >/dev/null 2>&1 \
      || falhar "Gravacao do lifecycle falhou: a credencial precisa de escrita nas configuracoes do bucket."
    echo "Lifecycle gravado." >&2
    verificar_lifecycle_efetivo
    echo "Lifecycle efetivo conferido." >&2
    registrar_saida
    ;;
  verificar-pos-upload)
    [ "$#" -eq 5 ] || falhar "A verificacao pos-upload exige arquivo, snapshot, estado de imutabilidade e tipo de copia."
    case "$4" in
      object_lock_compliance|nao_comprovada) ;;
      *) falhar "Estado de imutabilidade pos-upload invalido." ;;
    esac
    case "$5" in
      padrao|duravel) ;;
      *) falhar "Tipo de copia pos-upload invalido." ;;
    esac
    verificar_inventario "$2" "$3" "$4" "$5"
    ;;
  *)
    falhar "Uso: backup-retencao-b2.sh verificar|aplicar|verificar-pos-upload"
    ;;
esac
