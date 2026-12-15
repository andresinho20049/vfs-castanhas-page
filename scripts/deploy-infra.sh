#!/usr/bin/env bash
# =============================================================================
# VFS Castanhas — Deploy Idempotente da Infraestrutura AWS (CloudFormation)
# =============================================================================
# Convenção de nomenclatura:
#   Stack:    $username-$region-cfn-vfs-castanhas-$environment
#   Recursos: $username.$region.$resource-name.$name.$environment
#
# Uso:
#   ./scripts/deploy-infra.sh --env preview
#   ./scripts/deploy-infra.sh --env prod --existing-s3-bucket andresinho20049.us-east-1.vfs-castanha.prod
#   ./scripts/deploy-infra.sh --env preview --dry-run
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
TEMPLATE_FILE="$ROOT_DIR/infra/cloudformation/vfs-castanhas-stack.yaml"

USERNAME="${VFS_USERNAME:-andresinho20049}"
REGION="${AWS_REGION:-us-east-1}"
ENVIRONMENT="preview"
COGNITO_USER_POOL_ID="${COGNITO_USER_POOL_ID:-us-east-1_XwSvfu9uz}"
EXISTING_S3_BUCKET="${VFS_EXISTING_S3_BUCKET:-}"
BEDROCK_MODEL_ID="${VFS_BEDROCK_MODEL_ID:-andresinho20049/cajuzinho}"
BEDROCK_MODEL_ARN="${VFS_BEDROCK_MODEL_ARN:-}"
BEDROCK_INVOKE_REMOTE="${VFS_BEDROCK_INVOKE_REMOTE:-false}"
INTERNAL_OPS_WEBHOOK_URL="${VFS_INTERNAL_OPS_WEBHOOK_URL:-}"
SKIP_LAMBDA_BUILD="false"
DRY_RUN="false"

TMP_BUILD_DIR=""

cleanup() {
  if [[ -n "$TMP_BUILD_DIR" && -d "$TMP_BUILD_DIR" ]]; then
    rm -rf "$TMP_BUILD_DIR"
  fi
}
trap cleanup EXIT

log()  { printf '[deploy-infra] %s\n' "$*"; }
warn() { printf '[deploy-infra][WARN] %s\n' "$*" >&2; }
err()  { printf '[deploy-infra][ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Uso: ./scripts/deploy-infra.sh [opções]

Opções:
  --env <preview|prod>             Ambiente alvo (padrão: preview; aceita "production" como "prod")
  --username <prefixo>             Prefixo da convenção (padrão: andresinho20049)
  --region <região>                Região AWS unificada (padrão: us-east-1)
  --cognito-user-pool-id <id>      ID do User Pool Cognito existente (padrão: us-east-1_XwSvfu9uz)
  --existing-s3-bucket <bucket>    Reaproveita um bucket S3 existente sem recriar (ex.: andresinho20049.us-east-1.vfs-castanha.prod)
  --bedrock-model-id <id>          Model ID no Bedrock (padrão: andresinho20049/cajuzinho)
  --bedrock-model-arn <arn>        ARN opcional do Custom Model Import no Bedrock
  --bedrock-invoke-remote <bool>   true | false (padrão: false)
  --internal-ops-webhook <url>     Webhook opcional do canal operacional interno (NF-e)
  --skip-lambda-build              Pula o build/upload dos pacotes das 3 funções Lambda
  --dry-run                        Valida parâmetros e imprime o plano sem alterar recursos AWS
  -h, --help                       Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env)
      ENVIRONMENT="${2:-}"
      shift 2
      ;;
    --username)
      USERNAME="${2:-}"
      shift 2
      ;;
    --region)
      REGION="${2:-}"
      shift 2
      ;;
    --cognito-user-pool-id)
      COGNITO_USER_POOL_ID="${2:-}"
      shift 2
      ;;
    --existing-s3-bucket)
      EXISTING_S3_BUCKET="${2:-}"
      shift 2
      ;;
    --bedrock-model-id)
      BEDROCK_MODEL_ID="${2:-}"
      shift 2
      ;;
    --bedrock-model-arn)
      BEDROCK_MODEL_ARN="${2:-}"
      shift 2
      ;;
    --bedrock-invoke-remote)
      BEDROCK_INVOKE_REMOTE="${2:-}"
      shift 2
      ;;
    --internal-ops-webhook)
      INTERNAL_OPS_WEBHOOK_URL="${2:-}"
      shift 2
      ;;
    --skip-lambda-build)
      SKIP_LAMBDA_BUILD="true"
      shift
      ;;
    --dry-run)
      DRY_RUN="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      err "Argumento desconhecido: $1 (use --help)"
      ;;
  esac
done

if [[ "$ENVIRONMENT" == "production" ]]; then
  ENVIRONMENT="prod"
fi
if [[ "$ENVIRONMENT" != "preview" && "$ENVIRONMENT" != "prod" ]]; then
  err "--env deve ser 'preview' ou 'prod' (recebido: '$ENVIRONMENT')."
fi
if [[ "$REGION" != "us-east-1" ]]; then
  err "A região unificada obrigatória do projeto é 'us-east-1' (recebido: '$REGION')."
fi
if [[ ! -f "$TEMPLATE_FILE" ]]; then
  err "Template CloudFormation não encontrado: $TEMPLATE_FILE"
fi

STACK_NAME="${USERNAME}-${REGION}-cfn-vfs-castanhas-${ENVIRONMENT}"

require_tools() {
  command -v aws >/dev/null 2>&1 || err "AWS CLI v2 não encontrado no PATH."
  command -v jq  >/dev/null 2>&1 || err "'jq' não encontrado no PATH."
  if [[ "$SKIP_LAMBDA_BUILD" != "true" ]]; then
    command -v node >/dev/null 2>&1 || err "'node' não encontrado no PATH."
    command -v npx  >/dev/null 2>&1 || err "'npx' não encontrado no PATH."
    if ! command -v zip >/dev/null 2>&1 && ! command -v python3 >/dev/null 2>&1; then
      err "Necessário 'zip' ou 'python3' no PATH para empacotar os arquivos .zip das Lambdas."
    fi
  fi
}

create_zip_from_dir() {
  local src_dir="$1"
  local out_zip="$2"

  if command -v zip >/dev/null 2>&1; then
    (cd "$src_dir" && zip -q -r "$out_zip" .)
  else
    python3 - "$src_dir" "$out_zip" <<'PYEOF'
import os, sys, zipfile
src_dir, out_zip = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(src_dir):
        for fname in sorted(files):
            full = os.path.join(root, fname)
            arc = os.path.relpath(full, src_dir)
            zf.write(full, arc)
PYEOF
  fi
}

build_lambda_zip() {
  local name="$1"
  local entry_file="$2"
  local work_dir="$TMP_BUILD_DIR/$name"
  local out_zip="$TMP_BUILD_DIR/${name}.zip"

  mkdir -p "$work_dir"
  log "Empacotando Lambda '$name' a partir de $entry_file ..."
  (
    cd "$ROOT_DIR"
    npx --yes esbuild "$entry_file" \
      --bundle \
      --platform=node \
      --target=node22 \
      --format=cjs \
      --sourcemap \
      --tsconfig="$ROOT_DIR/tsconfig.json" \
      --outfile="$work_dir/index.js"
  )
  create_zip_from_dir "$work_dir" "$out_zip"
  printf '%s' "$out_zip"
}

get_stack_output() {
  local outputs_json="$1"
  local key="$2"
  jq -r --arg k "$key" '.[] | select(.OutputKey == $k) | .OutputValue // empty' <<<"$outputs_json"
}

require_tools

log "====================================================================="
log "VFS Castanhas — Deploy IaC (CloudFormation)"
log "  Stack:               $STACK_NAME"
log "  Region:              $REGION"
log "  Environment:         $ENVIRONMENT"
log "  Username:            $USERNAME"
log "  Cognito User Pool:   $COGNITO_USER_POOL_ID (existente — não recriado)"
if [[ -n "$EXISTING_S3_BUCKET" ]]; then
  log "  S3 Bucket:           $EXISTING_S3_BUCKET (reaproveitado)"
else
  log "  S3 Bucket:           ${USERNAME}.${REGION}.s3.vfs-castanha.${ENVIRONMENT}"
fi
log "  Dry-run:             $DRY_RUN"
log "====================================================================="

PARAM_OVERRIDES=(
  "Username=${USERNAME}"
  "Region=${REGION}"
  "Environment=${ENVIRONMENT}"
  "CognitoUserPoolId=${COGNITO_USER_POOL_ID}"
  "ExistingS3BucketName=${EXISTING_S3_BUCKET}"
  "BedrockModelId=${BEDROCK_MODEL_ID}"
  "BedrockModelArn=${BEDROCK_MODEL_ARN}"
  "BedrockInvokeRemote=${BEDROCK_INVOKE_REMOTE}"
  "InternalOpsWebhookUrl=${INTERNAL_OPS_WEBHOOK_URL}"
)

if [[ "$DRY_RUN" == "true" ]]; then
  log "[DRY-RUN] Validando sintaxe do template CloudFormation (se credenciais AWS estiverem ativas)..."
  if aws sts get-caller-identity --region "$REGION" --no-cli-pager >/dev/null 2>&1; then
    aws cloudformation validate-template \
      --region "$REGION" \
      --template-body "file://${TEMPLATE_FILE}" \
      --no-cli-pager >/dev/null
    log "[DRY-RUN] Template validado com sucesso pela API AWS CloudFormation."
  else
    warn "[DRY-RUN] Credenciais AWS não disponíveis neste shell; validação remota ignorada."
  fi

  log "[DRY-RUN] Comando CloudFormation planejado:"
  printf '  aws cloudformation deploy --region %s --stack-name %s --template-file %s --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset --parameter-overrides %s\n' \
    "$REGION" "$STACK_NAME" "$TEMPLATE_FILE" "${PARAM_OVERRIDES[*]}"
  exit 0
fi

log "Validando template CloudFormation na AWS ($REGION)..."
aws cloudformation validate-template \
  --region "$REGION" \
  --template-body "file://${TEMPLATE_FILE}" \
  --no-cli-pager >/dev/null

log "Aplicando stack CloudFormation de forma idempotente..."
aws cloudformation deploy \
  --region "$REGION" \
  --stack-name "$STACK_NAME" \
  --template-file "$TEMPLATE_FILE" \
  --capabilities CAPABILITY_NAMED_IAM \
  --no-fail-on-empty-changeset \
  --parameter-overrides "${PARAM_OVERRIDES[@]}" \
  --tags \
    "Project=vfs-castanhas" \
    "Environment=${ENVIRONMENT}" \
    "Owner=${USERNAME}" \
  --no-cli-pager

log "Lendo Outputs da stack $STACK_NAME..."
OUTPUTS_JSON="$(aws cloudformation describe-stacks \
  --region "$REGION" \
  --stack-name "$STACK_NAME" \
  --query 'Stacks[0].Outputs' \
  --output json \
  --no-cli-pager)"

NOTIF_FN="$(get_stack_output "$OUTPUTS_JSON" "NotificationsLambdaName")"
ORDER_FN="$(get_stack_output "$OUTPUTS_JSON" "OrderLifecycleLambdaName")"
CHATBOT_FN="$(get_stack_output "$OUTPUTS_JSON" "ChatbotLambdaName")"
RUNTIME_POLICY_ARN="$(get_stack_output "$OUTPUTS_JSON" "RuntimeIamPolicyArn")"
CHAT_API_URL="$(get_stack_output "$OUTPUTS_JSON" "ChatbotApiGatewayUrl")"

if [[ "$SKIP_LAMBDA_BUILD" != "true" ]]; then
  TMP_BUILD_DIR="$(mktemp -d)"

  NOTIF_ZIP="$(build_lambda_zip "notifications-worker" "lambdas/notifications-worker/handler.ts")"
  ORDER_ZIP="$(build_lambda_zip "order-lifecycle" "lambdas/order-lifecycle/handler.ts")"
  CHATBOT_ZIP="$(build_lambda_zip "chatbot-cajuzinho" "lambdas/chatbot-cajuzinho/handler.ts")"

  for pair in \
    "${NOTIF_FN}:${NOTIF_ZIP}" \
    "${ORDER_FN}:${ORDER_ZIP}" \
    "${CHATBOT_FN}:${CHATBOT_ZIP}"; do
    fn="${pair%%:*}"
    zip_path="${pair#*:}"
    log "Publicando código compilado na Lambda $fn ..."
    aws lambda update-function-code \
      --region "$REGION" \
      --function-name "$fn" \
      --zip-file "fileb://${zip_path}" \
      --no-cli-pager >/dev/null
    aws lambda wait function-updated \
      --region "$REGION" \
      --function-name "$fn"
  done
  log "Todas as 3 funções Lambda foram empacotadas e publicadas com sucesso."
else
  warn "--skip-lambda-build ativo: código das Lambdas não foi republicado nesta execução."
fi

printf '\n=== Outputs da Stack (%s) ===\n' "$STACK_NAME"
jq -r '.[] | "  \(.OutputKey): \(.OutputValue)"' <<<"$OUTPUTS_JSON"

SYNC_ENV="$ENVIRONMENT"
if [[ "$ENVIRONMENT" == "prod" ]]; then
  SYNC_ENV="production"
fi

cat <<EOF

=== Próximos Passos ===
1) Anexe a IAM Managed Policy gerada à execution role SSR do AWS Amplify Gen 3:
   aws iam attach-role-policy \\
     --role-name <AMPLIFY_GEN3_SSR_ROLE_NAME> \\
     --policy-arn ${RUNTIME_POLICY_ARN}

2) Sincronize automaticamente as variáveis não sensíveis no Amplify Gen 3:
   ./scripts/sync-amplify-vars.sh --env ${SYNC_ENV}

3) Endpoint do Chatbot Cajuzinho provisionado:
   POST ${CHAT_API_URL}
EOF
