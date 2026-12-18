#!/usr/bin/env bash
# =============================================================================
# VFS Castanhas — Sincronização de Variáveis com AWS Amplify Gen 3
# =============================================================================
# Lê os Outputs da stack CloudFormation e aplica as variáveis não sensíveis
# via `aws amplifygen3 var set` no ambiente alvo (preview|production).
#
# Segredos externos (EFIPAY_*, VFS_BEDROCK_MODEL_ARN) nunca são expostos em
# linha de comando: use --prompt-secrets ou execute os comandos exibidos ao final.
# =============================================================================

set -euo pipefail

USERNAME="${VFS_USERNAME:-andresinho20049}"
REGION="${AWS_REGION:-us-east-1}"
TARGET_ENV="preview"
AMPLIFY_APP_ID="${AMPLIFY_APP_ID:-}"
ALLOW_LOCAL_FALLBACK="${VFS_ALLOW_LOCAL_FALLBACK:-false}"
BEDROCK_INVOKE_REMOTE="${VFS_BEDROCK_INVOKE_REMOTE:-false}"
COGNITO_CLIENT_ID_OVERRIDE="${NEXT_PUBLIC_COGNITO_CLIENT_ID:-${NEXT_PUBLIC_COGNITO_APP_CLIENT_ID:-${COGNITO_APP_CLIENT_ID:-}}}"
COGNITO_DOMAIN_OVERRIDE="${NEXT_PUBLIC_COGNITO_DOMAIN:-}"
INCLUDE_COMMUNITY="${VFS_INCLUDE_COMMUNITY:-false}"
PROMPT_SECRETS="false"
DRY_RUN="false"

log()  { printf '[sync-amplify-vars] %s\n' "$*" >&2; }
warn() { printf '[sync-amplify-vars][WARN] %s\n' "$*" >&2; }
err()  { printf '[sync-amplify-vars][ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Uso: ./scripts/sync-amplify-vars.sh [opções]

Opções:
  --env <preview|prod|production>  Ambiente alvo (padrão: preview)
  --username <prefixo>             Prefixo da convenção (padrão: andresinho20049)
  --region <região>                Região AWS unificada (padrão: us-east-1)
  --app <app-id>                   Opcional: ID explícito do app Amplify Gen 3
  --allow-local-fallback <bool>    Define VFS_ALLOW_LOCAL_FALLBACK (padrão: false)
  --bedrock-invoke-remote <bool>   Define VFS_BEDROCK_INVOKE_REMOTE (padrão: false)
  --cognito-client-id <id>         Override explícito para NEXT_PUBLIC_COGNITO_CLIENT_ID
  --cognito-domain <host>          Override explícito para NEXT_PUBLIC_COGNITO_DOMAIN (sem https://)
  --include-community              Inclui VFS_DDB_TABLE_COMMUNITY (desativado por padrão)
  --prompt-secrets                 Solicita interativamente os segredos (EfiPay + Bedrock ARN) via stdin seguro
  --dry-run                        Exibe os comandos `aws amplifygen3 var set` sem aplicá-los
  -h, --help                       Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env)
      TARGET_ENV="${2:-}"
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
    --app)
      AMPLIFY_APP_ID="${2:-}"
      shift 2
      ;;
    --allow-local-fallback)
      ALLOW_LOCAL_FALLBACK="${2:-}"
      shift 2
      ;;
    --bedrock-invoke-remote)
      BEDROCK_INVOKE_REMOTE="${2:-}"
      shift 2
      ;;
    --cognito-client-id)
      COGNITO_CLIENT_ID_OVERRIDE="${2:-}"
      shift 2
      ;;
    --cognito-domain)
      COGNITO_DOMAIN_OVERRIDE="${2:-}"
      shift 2
      ;;
    --include-community)
      INCLUDE_COMMUNITY="true"
      shift
      ;;
    --prompt-secrets)
      PROMPT_SECRETS="true"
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

case "$TARGET_ENV" in
  preview)
    CFN_ENV="preview"
    AMPLIFY_ENV="preview"
    APP_BASE_URL="https://preview-by2p--vfs-castanhas-page.amplify.app"
    EFIPAY_SANDBOX_DEFAULT="true"
    ;;
  prod|production)
    CFN_ENV="prod"
    AMPLIFY_ENV="production"
    APP_BASE_URL="https://vfscastanhas.andresinho20049.com.br"
    EFIPAY_SANDBOX_DEFAULT="false"
    ;;
  *)
    err "--env deve ser 'preview', 'prod' ou 'production' (recebido: '$TARGET_ENV')."
    ;;
esac

STACK_NAME="${USERNAME}-${REGION}-cfn-vfs-castanhas-${CFN_ENV}"

command -v aws >/dev/null 2>&1 || err "AWS CLI v2 não encontrado no PATH."
command -v jq  >/dev/null 2>&1 || err "'jq' não encontrado no PATH."

get_output() {
  local json="$1"
  local key="$2"
  jq -r --arg k "$key" '.[] | select(.OutputKey == $k) | .OutputValue // empty' <<<"$json"
}

set_amplify_var() {
  local key="$1"
  local val="$2"
  local app_args=()
  if [[ -n "$AMPLIFY_APP_ID" ]]; then
    app_args=(--app "$AMPLIFY_APP_ID")
  fi

  if [[ "$DRY_RUN" == "true" ]]; then
    printf '  [DRY-RUN] aws amplifygen3 var set %s %q --env %s --region %s%s\n' \
      "$key" "$val" "$AMPLIFY_ENV" "$REGION" "${AMPLIFY_APP_ID:+ --app $AMPLIFY_APP_ID}"
    return 0
  fi

  log "Definindo $key no Amplify Gen 3 ($AMPLIFY_ENV)..."
  aws amplifygen3 var set "$key" "$val" \
    --env "$AMPLIFY_ENV" \
    --region "$REGION" \
    "${app_args[@]}" \
    --no-cli-pager >/dev/null
}

log "Lendo Outputs da stack CloudFormation '$STACK_NAME' em $REGION..."
OUTPUTS_JSON="$(aws cloudformation describe-stacks \
  --region "$REGION" \
  --stack-name "$STACK_NAME" \
  --query 'Stacks[0].Outputs' \
  --output json \
  --no-cli-pager)"

PRODUCTS_TABLE="$(get_output "$OUTPUTS_JSON" "ProductsTableName")"
ORDERS_TABLE="$(get_output "$OUTPUTS_JSON" "OrdersTableName")"
COMMUNITY_TABLE="$(get_output "$OUTPUTS_JSON" "CommunityTableName")"
CHATBOT_PROFILE_TABLE="$(get_output "$OUTPUTS_JSON" "ChatbotProfileTableName")"
NOTIFICATIONS_TABLE="$(get_output "$OUTPUTS_JSON" "NotificationsTableName")"
S3_BUCKET="$(get_output "$OUTPUTS_JSON" "S3BucketName")"
NOTIF_LAMBDA="$(get_output "$OUTPUTS_JSON" "NotificationsLambdaName")"
ORDER_LAMBDA="$(get_output "$OUTPUTS_JSON" "OrderLifecycleLambdaName")"
CHATBOT_LAMBDA="$(get_output "$OUTPUTS_JSON" "ChatbotLambdaName")"
CHAT_API_URL="$(get_output "$OUTPUTS_JSON" "ChatbotApiGatewayUrl")"
COGNITO_POOL_ID="$(get_output "$OUTPUTS_JSON" "CognitoUserPoolId")"
RUNTIME_POLICY_ARN="$(get_output "$OUTPUTS_JSON" "RuntimeIamPolicyArn")"

COGNITO_CLIENT_ID="$COGNITO_CLIENT_ID_OVERRIDE"
COGNITO_DOMAIN="$COGNITO_DOMAIN_OVERRIDE"

if [[ -z "$COGNITO_CLIENT_ID" && -n "$COGNITO_POOL_ID" ]]; then
  CLIENTS_JSON="$(aws cognito-idp list-user-pool-clients \
    --region "$REGION" \
    --user-pool-id "$COGNITO_POOL_ID" \
    --max-results 10 \
    --no-cli-pager 2>/dev/null || true)"
  if [[ -n "$CLIENTS_JSON" && "$(jq '.UserPoolClients | length' <<<"$CLIENTS_JSON")" -eq 1 ]]; then
    COGNITO_CLIENT_ID="$(jq -r '.UserPoolClients[0].ClientId' <<<"$CLIENTS_JSON")"
    log "App Client Cognito detectado automaticamente: $COGNITO_CLIENT_ID"
  fi
fi

if [[ -z "$COGNITO_DOMAIN" && -n "$COGNITO_POOL_ID" ]]; then
  POOL_DOMAIN_PREFIX="$(aws cognito-idp describe-user-pool \
    --region "$REGION" \
    --user-pool-id "$COGNITO_POOL_ID" \
    --query 'UserPool.Domain' \
    --output text \
    --no-cli-pager 2>/dev/null || true)"
  if [[ -n "$POOL_DOMAIN_PREFIX" && "$POOL_DOMAIN_PREFIX" != "None" ]]; then
    COGNITO_DOMAIN="${POOL_DOMAIN_PREFIX}.auth.${REGION}.amazoncognito.com"
    log "Domínio Cognito detectado automaticamente: $COGNITO_DOMAIN"
  fi
fi

log "Sincronizando variáveis não sensíveis no Amplify Gen 3 (env: $AMPLIFY_ENV)..."

set_amplify_var "VFS_USERNAME" "$USERNAME"
set_amplify_var "VFS_ENV_NAME" "$CFN_ENV"
set_amplify_var "VFS_PERSISTENCE_MODE" "dynamodb"
set_amplify_var "VFS_ALLOW_LOCAL_FALLBACK" "$ALLOW_LOCAL_FALLBACK"

set_amplify_var "VFS_DDB_TABLE_PRODUCTS" "$PRODUCTS_TABLE"
set_amplify_var "VFS_DDB_TABLE_ORDERS" "$ORDERS_TABLE"
if [[ "$INCLUDE_COMMUNITY" == "true" && -n "$COMMUNITY_TABLE" ]]; then
  set_amplify_var "VFS_DDB_TABLE_COMMUNITY" "$COMMUNITY_TABLE"
fi
set_amplify_var "VFS_DDB_TABLE_CHATBOT_PROFILE" "$CHATBOT_PROFILE_TABLE"
set_amplify_var "VFS_DDB_TABLE_NOTIFICATIONS" "$NOTIFICATIONS_TABLE"

set_amplify_var "VFS_S3_BUCKET" "$S3_BUCKET"

set_amplify_var "VFS_LAMBDA_INVOKE_REMOTE" "true"
set_amplify_var "VFS_LAMBDA_NOTIFICATIONS_FN" "$NOTIF_LAMBDA"
set_amplify_var "VFS_LAMBDA_ORDER_LIFECYCLE_FN" "$ORDER_LAMBDA"
set_amplify_var "VFS_LAMBDA_CHATBOT_FN" "$CHATBOT_LAMBDA"

set_amplify_var "VFS_CHAT_API_GATEWAY_URL" "$CHAT_API_URL"
set_amplify_var "VFS_BEDROCK_REGION" "$REGION"
set_amplify_var "VFS_BEDROCK_MODEL_ID" "andresinho20049/cajuzinho"
set_amplify_var "VFS_BEDROCK_INVOKE_REMOTE" "$BEDROCK_INVOKE_REMOTE"

set_amplify_var "NEXT_PUBLIC_COGNITO_REGION" "$REGION"
set_amplify_var "NEXT_PUBLIC_COGNITO_USER_POOL_ID" "$COGNITO_POOL_ID"
set_amplify_var "COGNITO_ADMIN_GROUP" "Admin"
set_amplify_var "COGNITO_STAFF_OPS_GROUP" "staff_ops"
set_amplify_var "NEXT_PUBLIC_COGNITO_REDIRECT_SIGN_IN" "${APP_BASE_URL}/api/auth/callback/cognito"
set_amplify_var "NEXT_PUBLIC_COGNITO_REDIRECT_SIGN_OUT" "${APP_BASE_URL}"
set_amplify_var "EFIPAY_SANDBOX" "$EFIPAY_SANDBOX_DEFAULT"

if [[ -n "$COGNITO_CLIENT_ID" ]]; then
  set_amplify_var "NEXT_PUBLIC_COGNITO_CLIENT_ID" "$COGNITO_CLIENT_ID"
else
  warn "NEXT_PUBLIC_COGNITO_CLIENT_ID não detectado automaticamente (passe --cognito-client-id <id> se ainda não estiver definido no Amplify)."
fi

if [[ -n "$COGNITO_DOMAIN" ]]; then
  set_amplify_var "NEXT_PUBLIC_COGNITO_DOMAIN" "$COGNITO_DOMAIN"
else
  warn "NEXT_PUBLIC_COGNITO_DOMAIN não detectado automaticamente (configure com ./scripts/cognito-setup.sh setup-domain <prefixo>)."
fi

SECRETS=(
  "EFIPAY_CLIENT_ID"
  "EFIPAY_CLIENT_SECRET"
  "EFIPAY_PIX_KEY"
  "EFIPAY_WEBHOOK_SECRET"
  "VFS_BEDROCK_MODEL_ARN"
)

if [[ "$PROMPT_SECRETS" == "true" ]]; then
  if [[ "$DRY_RUN" == "true" ]]; then
    log "[DRY-RUN] Modo --prompt-secrets pularia a leitura interativa de: ${SECRETS[*]}"
  else
    log "Modo --prompt-secrets ativo. Pressione Enter em branco para pular um segredo."
    app_args=()
    if [[ -n "$AMPLIFY_APP_ID" ]]; then
      app_args=(--app "$AMPLIFY_APP_ID")
    fi
    for secret_key in "${SECRETS[@]}"; do
      printf 'Valor secreto para %s (oculto, Enter para pular): ' "$secret_key"
      IFS= read -r -s secret_val
      printf '\n'
      if [[ -n "$secret_val" ]]; then
        printf '%s' "$secret_val" | aws amplifygen3 var set "$secret_key" \
          --secret \
          --env "$AMPLIFY_ENV" \
          --region "$REGION" \
          "${app_args[@]}" \
          --no-cli-pager >/dev/null
        log "Segredo $secret_key atualizado com segurança no ambiente $AMPLIFY_ENV."
      fi
    done
  fi
else
  cat <<EOF

=== Segredos Externos (configuração manual segura com --secret) ===
Execute os comandos abaixo (ou rode este script com --prompt-secrets) para gravar
cada segredo sem deixá-lo no histórico do shell:
EOF
  for secret_key in "${SECRETS[@]}"; do
    printf '  aws amplifygen3 var set %s --secret --env %s --region %s%s\n' \
      "$secret_key" "$AMPLIFY_ENV" "$REGION" "${AMPLIFY_APP_ID:+ --app $AMPLIFY_APP_ID}"
  done
fi

SSR_ROLE_NAME="$(aws iam list-roles \
  --query "Roles[?contains(RoleName, 'amplify') || contains(RoleName, 'Amplify')].RoleName | [0]" \
  --output text \
  --no-cli-pager 2>/dev/null || true)"
[[ -z "$SSR_ROLE_NAME" || "$SSR_ROLE_NAME" == "None" ]] && SSR_ROLE_NAME="<AMPLIFY_GEN3_SSR_ROLE_NAME>"
POLICY_ARN_DISPLAY="${RUNTIME_POLICY_ARN:-<RUNTIME_IAM_POLICY_ARN>}"
CLIENT_ID_DISPLAY="${COGNITO_CLIENT_ID:-${COGNITO_APP_CLIENT_ID:-<COGNITO_APP_CLIENT_ID>}}"

if [[ "$DRY_RUN" != "true" ]]; then
  cat <<EOF

=====================================================================
=== Próximos Passos (${AMPLIFY_ENV}) — Valores Atualizados ===
=====================================================================

1) [Setup / Cognito] Garanta grupos RBAC, MFA e URLs de callback/logout para ${APP_BASE_URL}:
   export COGNITO_USER_POOL_ID="${COGNITO_POOL_ID}"
   export COGNITO_APP_CLIENT_ID="${CLIENT_ID_DISPLAY}"
   ./scripts/cognito-setup.sh setup-groups
   ./scripts/cognito-setup.sh setup-mfa
   ./scripts/cognito-setup.sh update-app-client

2) [Setup / IAM] Confirme a Role SSR do Amplify (${APP_BASE_URL}) e anexe a policy:
   aws iam attach-role-policy \\
     --role-name "${SSR_ROLE_NAME}" \\
     --policy-arn "${POLICY_ARN_DISPLAY}" \\
     --region "${REGION}"

3) [Start / Deploy] Publique a aplicação no Amplify Gen 3 (${AMPLIFY_ENV}):
   aws amplifygen3 deploy --env ${AMPLIFY_ENV}

4) [Validação] Acesse o ambiente e teste os endpoints:
- App:      ${APP_BASE_URL}
- Chatbot:  POST ${CHAT_API_URL}
EOF
fi

log "Sincronização concluída para o ambiente Amplify Gen 3 '$AMPLIFY_ENV'."