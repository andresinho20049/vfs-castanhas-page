#!/usr/bin/env bash
# =============================================================================
# VFS Castanhas — Automação Idempotente do Amazon Cognito (AWS CLI)
# =============================================================================
# User Pool existente (NÃO recriar):
#   Name: vfscastanhaslandingpf36c0dfe_userpool_f36c0dfe-dev
#   ID:   us-east-1_XwSvfu9uz
#   ARN:  arn:aws:cognito-idp:us-east-1:039287066861:userpool/us-east-1_XwSvfu9uz
#
# Dependências: aws (CLI v2) e jq
# Uso:
#   ./scripts/cognito-setup.sh inspect
#   ./scripts/cognito-setup.sh setup-groups [--dry-run]
#   ./scripts/cognito-setup.sh add-user <username> <Admin|staff_ops> [--dry-run]
#   ./scripts/cognito-setup.sh remove-user <username> <Admin|staff_ops> [--dry-run]
#   ./scripts/cognito-setup.sh list-group-users <Admin|staff_ops>
#   ./scripts/cognito-setup.sh setup-mfa [--dry-run]
#   ./scripts/cognito-setup.sh setup-google [--dry-run]
#   ./scripts/cognito-setup.sh update-app-client [--dry-run]
#   ./scripts/cognito-setup.sh setup-domain <domain-prefix> [--dry-run]
# =============================================================================

set -euo pipefail

# --- Configuração padrão do User Pool existente ---
COGNITO_REGION="${COGNITO_REGION:-us-east-1}"
USER_POOL_ID="${COGNITO_USER_POOL_ID:-us-east-1_XwSvfu9uz}"
USER_POOL_NAME="vfscastanhaslandingpf36c0dfe_userpool_f36c0dfe-dev"
APP_CLIENT_ID="${COGNITO_APP_CLIENT_ID:-}"
VFS_USERNAME="${VFS_USERNAME:-andresinho20049}"

# --- URLs de Callback / Logout (Local, Preview Amplify e Produção) ---
LOCAL_APP_URL="${LOCAL_APP_URL:-http://localhost:3000}"
PREVIEW_APP_URL="${PREVIEW_APP_URL:-https://preview-by2p--vfs-castanhas-page.amplify.app}"
PROD_APP_URL="${PROD_APP_URL:-https://vfscastanhas.andresinho20049.com.br}"
# Opcional: URL extra de produção (ex.: domínio customizado final https://vfscastanhas.com.br)
EXTRA_PROD_APP_URL="${EXTRA_PROD_APP_URL:-}"

# --- Configuração de MFA / 2FA ---
# Valores aceitos: OPTIONAL | ON (recomendado OPTIONAL na transição para não bloquear usuários sem TOTP)
MFA_MODE="${COGNITO_MFA_MODE:-OPTIONAL}"
# EMAIL_OTP exige User Pool Tier Essentials/Plus + Amazon SES (EmailSendingAccount=DEVELOPER)
ENABLE_EMAIL_MFA="${COGNITO_ENABLE_EMAIL_MFA:-false}"
EMAIL_MFA_SUBJECT="${COGNITO_EMAIL_MFA_SUBJECT:-VFS Castanhas — Código de verificação 2FA}"
EMAIL_MFA_MESSAGE="${COGNITO_EMAIL_MFA_MESSAGE:-Seu código de verificação VFS Castanhas é {####}. Ele expira em poucos minutos.}"

# --- Configuração de Precedência dos Grupos ---
# No Cognito, menor número = maior prioridade (Admin < staff_ops)
STAFF_OPS_MIN_PRECEDENCE="${STAFF_OPS_MIN_PRECEDENCE:-10}"
STAFF_OPS_DESCRIPTION="${STAFF_OPS_DESCRIPTION:-Equipe operacional VFS Castanhas (pedidos, envios, divergências e comunidade)}"

DRY_RUN="false"
TMP_FILES=()

cleanup() {
  for f in "${TMP_FILES[@]:-}"; do
    if [[ -n "$f" && -f "$f" ]]; then
      rm -f "$f"
    fi
  done
}
trap cleanup EXIT

log()  { printf '[cognito-setup] %s\n' "$*" >&2; }
warn() { printf '[cognito-setup][WARN] %s\n' "$*" >&2; }
err()  { printf '[cognito-setup][ERROR] %s\n' "$*" >&2; exit 1; }

require_tools() {
  command -v aws >/dev/null 2>&1 || err "AWS CLI v2 não encontrado no PATH."
  command -v jq  >/dev/null 2>&1 || err "'jq' não encontrado no PATH. Instale com: sudo apt install -y jq"
}

aws_idp() {
  aws cognito-idp --region "$COGNITO_REGION" --no-cli-pager "$@"
}

make_secure_tmp() {
  local tmp
  tmp="$(mktemp)"
  chmod 600 "$tmp"
  TMP_FILES+=("$tmp")
  printf '%s' "$tmp"
}

resolve_app_client_id() {
  if [[ -n "$APP_CLIENT_ID" ]]; then
    return 0
  fi

  local clients_json count
  clients_json="$(aws_idp list-user-pool-clients --user-pool-id "$USER_POOL_ID" --max-results 60)"
  count="$(jq '.UserPoolClients | length' <<<"$clients_json")"

  if [[ "$count" -eq 0 ]]; then
    err "Nenhum App Client encontrado no User Pool $USER_POOL_ID."
  elif [[ "$count" -eq 1 ]]; then
    APP_CLIENT_ID="$(jq -r '.UserPoolClients[0].ClientId' <<<"$clients_json")"
    log "App Client detectado automaticamente: $APP_CLIENT_ID"
  else
    warn "Múltiplos App Clients encontrados no User Pool $USER_POOL_ID:"
    jq -r '.UserPoolClients[] | "  - \(.ClientId) (\(.ClientName))"' <<<"$clients_json" >&2
    err "Defina COGNITO_APP_CLIENT_ID=<client_id> antes de executar este comando."
  fi
}

print_next_steps() {
  if [[ "$DRY_RUN" == "true" ]]; then
    return 0
  fi

  cat <<EOF

=====================================================================
=== Próximos Passos (Cognito: ${USER_POOL_ID} / ${COGNITO_REGION}) ===
=====================================================================

1) [Setup / IaC] Provisione a infraestrutura do ambiente preview:
   ./scripts/deploy-infra.sh \\
     --env preview \\
     --username "${VFS_USERNAME}" \\
     --region "${COGNITO_REGION}" \\
     --cognito-user-pool-id "${USER_POOL_ID}"

2) [Setup / Vars] Sincronize variáveis e segredos no Amplify Gen 3 (preview):
   ./scripts/sync-amplify-vars.sh \\
     --env preview \\
     --username "${VFS_USERNAME}" \\
     --region "${COGNITO_REGION}" \\
     --prompt-secrets

3) [Start / Deploy] Publique a aplicação no Amplify Gen 3:
   aws amplifygen3 deploy --env preview
   - URL Preview: ${PREVIEW_APP_URL}
   - URL Prod:    ${PROD_APP_URL}
EOF
}

# =============================================================================
# 1. INSPECT — Diagnóstico completo do User Pool, Clients, Domínio, Grupos, MFA e IdPs
# =============================================================================
cmd_inspect() {
  require_tools
  log "Inspecionando User Pool $USER_POOL_ID ($USER_POOL_NAME) em $COGNITO_REGION..."

  local pool_json domain custom_domain
  pool_json="$(aws_idp describe-user-pool --user-pool-id "$USER_POOL_ID")"

  printf '\n=== 1. User Pool ===\n'
  jq '{
    Id: .UserPool.Id,
    Name: .UserPool.Name,
    Arn: .UserPool.Arn,
    UserPoolTier: (.UserPool.UserPoolTier // "UNKNOWN"),
    UsernameAttributes: (.UserPool.UsernameAttributes // []),
    AutoVerifiedAttributes: (.UserPool.AutoVerifiedAttributes // []),
    MfaConfiguration: .UserPool.MfaConfiguration,
    EmailSendingAccount: (.UserPool.EmailConfiguration.EmailSendingAccount // "COGNITO_DEFAULT"),
    Domain: (.UserPool.Domain // null),
    CustomDomain: (.UserPool.CustomDomain // null)
  }' <<<"$pool_json"

  printf '\n=== 2. Configuração de MFA / 2FA ===\n'
  aws_idp get-user-pool-mfa-config --user-pool-id "$USER_POOL_ID" | jq .

  printf '\n=== 3. Domínio OAuth / Hosted UI ===\n'
  domain="$(jq -r '.UserPool.Domain // empty' <<<"$pool_json")"
  custom_domain="$(jq -r '.UserPool.CustomDomain // empty' <<<"$pool_json")"
  if [[ -n "$domain" ]]; then
    aws_idp describe-user-pool-domain --domain "$domain" | jq '{
      Domain: .DomainDescription.Domain,
      Status: .DomainDescription.Status,
      Version: .DomainDescription.Version,
      HostedUIUrl: ("https://" + .DomainDescription.Domain + ".auth." + "'"$COGNITO_REGION"'" + ".amazoncognito.com"),
      GoogleRedirectURI: ("https://" + .DomainDescription.Domain + ".auth." + "'"$COGNITO_REGION"'" + ".amazoncognito.com/oauth2/idpresponse")
    }'
  elif [[ -n "$custom_domain" ]]; then
    aws_idp describe-user-pool-domain --domain "$custom_domain" | jq '{
      CustomDomain: .DomainDescription.Domain,
      Status: .DomainDescription.Status,
      GoogleRedirectURI: ("https://" + .DomainDescription.Domain + "/oauth2/idpresponse")
    }'
  else
    warn "Nenhum domínio OAuth configurado. Google Sign-In exige um domínio Cognito (use: ./scripts/cognito-setup.sh setup-domain <prefixo>)."
  fi

  printf '\n=== 4. Grupos (Admin / staff_ops) ===\n'
  aws_idp list-groups --user-pool-id "$USER_POOL_ID" | jq '[.Groups[] | {GroupName, Precedence, Description}] | sort_by(.Precedence // 999999)'

  printf '\n=== 5. Identity Providers (Google etc.) ===\n'
  aws_idp list-identity-providers --user-pool-id "$USER_POOL_ID" | jq '[.Providers[] | {ProviderName, ProviderType}]'
  if aws_idp describe-identity-provider --user-pool-id "$USER_POOL_ID" --provider-name Google >/dev/null 2>&1; then
    aws_idp describe-identity-provider --user-pool-id "$USER_POOL_ID" --provider-name Google | jq '{
      ProviderName: .IdentityProvider.ProviderName,
      ProviderType: .IdentityProvider.ProviderType,
      AuthorizeScopes: .IdentityProvider.ProviderDetails.authorize_scopes,
      ClientIdConfigured: ((.IdentityProvider.ProviderDetails.client_id // "") | length > 0),
      AttributeMapping: .IdentityProvider.AttributeMapping
    }'
  else
    log "Identity Provider 'Google' ainda não configurado."
  fi

  printf '\n=== 6. App Clients ===\n'
  local client_ids cid
  client_ids="$(aws_idp list-user-pool-clients --user-pool-id "$USER_POOL_ID" --max-results 60 | jq -r '.UserPoolClients[].ClientId')"
  if [[ -z "$client_ids" ]]; then
    warn "Nenhum App Client encontrado."
  else
    for cid in $client_ids; do
      aws_idp describe-user-pool-client --user-pool-id "$USER_POOL_ID" --client-id "$cid" | jq '{
        ClientId: .UserPoolClient.ClientId,
        ClientName: .UserPoolClient.ClientName,
        HasClientSecret: ((.UserPoolClient.ClientSecret // "") | length > 0),
        SupportedIdentityProviders: (.UserPoolClient.SupportedIdentityProviders // []),
        AllowedOAuthFlowsUserPoolClient: (.UserPoolClient.AllowedOAuthFlowsUserPoolClient // false),
        AllowedOAuthFlows: (.UserPoolClient.AllowedOAuthFlows // []),
        AllowedOAuthScopes: (.UserPoolClient.AllowedOAuthScopes // []),
        CallbackURLs: (.UserPoolClient.CallbackURLs // []),
        LogoutURLs: (.UserPoolClient.LogoutURLs // []),
        ExplicitAuthFlows: (.UserPoolClient.ExplicitAuthFlows // [])
      }'
    done
  fi
}

# =============================================================================
# 2. SETUP-GROUPS — Garante o grupo staff_ops com precedência inferior ao Admin
# =============================================================================
cmd_setup_groups() {
  require_tools
  log "Verificando grupo 'Admin' e configurando grupo 'staff_ops' em $USER_POOL_ID..."

  local admin_precedence=1
  if aws_idp get-group --user-pool-id "$USER_POOL_ID" --group-name Admin >/dev/null 2>&1; then
    admin_precedence="$(aws_idp get-group --user-pool-id "$USER_POOL_ID" --group-name Admin | jq -r '.Group.Precedence // 1')"
    log "Grupo 'Admin' encontrado com Precedence=$admin_precedence."
  else
    warn "Grupo 'Admin' não encontrado. Usando precedência de referência=$admin_precedence."
  fi

  # No Cognito, menor número = maior prioridade. Garante staff_ops > Admin.
  local staff_precedence="$STAFF_OPS_MIN_PRECEDENCE"
  if [[ "$staff_precedence" -le "$admin_precedence" ]]; then
    staff_precedence=$((admin_precedence + 10))
  fi

  if aws_idp get-group --user-pool-id "$USER_POOL_ID" --group-name staff_ops >/dev/null 2>&1; then
    log "Grupo 'staff_ops' já existe. Atualizando descrição e precedência ($staff_precedence)..."
    if [[ "$DRY_RUN" == "true" ]]; then
      log "[DRY-RUN] aws cognito-idp update-group --user-pool-id $USER_POOL_ID --group-name staff_ops --precedence $staff_precedence --description \"$STAFF_OPS_DESCRIPTION\""
      return 0
    fi
    aws_idp update-group \
      --user-pool-id "$USER_POOL_ID" \
      --group-name staff_ops \
      --description "$STAFF_OPS_DESCRIPTION" \
      --precedence "$staff_precedence" | jq '.Group | {GroupName, Precedence, Description}'
  else
    log "Criando grupo 'staff_ops' com Precedence=$staff_precedence..."
    if [[ "$DRY_RUN" == "true" ]]; then
      log "[DRY-RUN] aws cognito-idp create-group --user-pool-id $USER_POOL_ID --group-name staff_ops --precedence $staff_precedence --description \"$STAFF_OPS_DESCRIPTION\""
      return 0
    fi
    aws_idp create-group \
      --user-pool-id "$USER_POOL_ID" \
      --group-name staff_ops \
      --description "$STAFF_OPS_DESCRIPTION" \
      --precedence "$staff_precedence" | jq '.Group | {GroupName, Precedence, Description}'
  fi
  print_next_steps
}

# =============================================================================
# 3. GESTÃO DE USUÁRIOS EM GRUPOS (Admin / staff_ops)
# =============================================================================
validate_group_name() {
  local group="$1"
  case "$group" in
    Admin|staff_ops) return 0 ;;
    *) err "Grupo inválido: '$group'. Use 'Admin' ou 'staff_ops'." ;;
  esac
}

cmd_add_user() {
  require_tools
  local username="${1:-}" group="${2:-}"
  [[ -n "$username" && -n "$group" ]] || err "Uso: $0 add-user <username-ou-sub> <Admin|staff_ops>"
  validate_group_name "$group"

  if [[ "$DRY_RUN" == "true" ]]; then
    log "[DRY-RUN] aws cognito-idp admin-add-user-to-group --user-pool-id $USER_POOL_ID --username $username --group-name $group"
    return 0
  fi

  aws_idp admin-add-user-to-group \
    --user-pool-id "$USER_POOL_ID" \
    --username "$username" \
    --group-name "$group"
  log "Usuário '$username' associado ao grupo '$group' (idempotente)."
  aws_idp admin-list-groups-for-user --user-pool-id "$USER_POOL_ID" --username "$username" \
    | jq '[.Groups[] | {GroupName, Precedence}]'
  print_next_steps
}

cmd_remove_user() {
  require_tools
  local username="${1:-}" group="${2:-}"
  [[ -n "$username" && -n "$group" ]] || err "Uso: $0 remove-user <username-ou-sub> <Admin|staff_ops>"
  validate_group_name "$group"

  if [[ "$DRY_RUN" == "true" ]]; then
    log "[DRY-RUN] aws cognito-idp admin-remove-user-from-group --user-pool-id $USER_POOL_ID --username $username --group-name $group"
    return 0
  fi

  aws_idp admin-remove-user-from-group \
    --user-pool-id "$USER_POOL_ID" \
    --username "$username" \
    --group-name "$group"
  log "Usuário '$username' removido do grupo '$group' (idempotente)."
  aws_idp admin-list-groups-for-user --user-pool-id "$USER_POOL_ID" --username "$username" \
    | jq '[.Groups[] | {GroupName, Precedence}]'
  print_next_steps
}

cmd_list_group_users() {
  require_tools
  local group="${1:-}"
  [[ -n "$group" ]] || err "Uso: $0 list-group-users <Admin|staff_ops>"
  validate_group_name "$group"

  aws_idp list-users-in-group --user-pool-id "$USER_POOL_ID" --group-name "$group" | jq '[
    .Users[] | {
      Username: .Username,
      Status: .UserStatus,
      Enabled: .Enabled,
      Email: ((.Attributes[]? | select(.Name == "email") | .Value) // null),
      Name: ((.Attributes[]? | select(.Name == "name") | .Value) // null)
    }
  ]'
}

# =============================================================================
# 4. SETUP-MFA — Configura 2FA (TOTP e opcionalmente EMAIL_OTP via SES)
# =============================================================================
cmd_setup_mfa() {
  require_tools
  case "$MFA_MODE" in
    OPTIONAL|ON) ;;
    *) err "COGNITO_MFA_MODE inválido: '$MFA_MODE'. Use 'OPTIONAL' ou 'ON'." ;;
  esac

  local pool_json tier email_account
  pool_json="$(aws_idp describe-user-pool --user-pool-id "$USER_POOL_ID")"
  tier="$(jq -r '.UserPool.UserPoolTier // "UNKNOWN"' <<<"$pool_json")"
  email_account="$(jq -r '.UserPool.EmailConfiguration.EmailSendingAccount // "COGNITO_DEFAULT"' <<<"$pool_json")"

  log "User Pool Tier=$tier | EmailSendingAccount=$email_account | MFA_MODE=$MFA_MODE | ENABLE_EMAIL_MFA=$ENABLE_EMAIL_MFA"

  if [[ "$ENABLE_EMAIL_MFA" == "true" ]]; then
    if [[ "$tier" == "LITE" ]]; then
      err "EMAIL_OTP MFA exige User Pool no tier ESSENTIALS ou PLUS (atual: LITE). Desative COGNITO_ENABLE_EMAIL_MFA=false para usar apenas TOTP ou faça upgrade do tier no Console Cognito."
    fi
    if [[ "$email_account" != "DEVELOPER" ]]; then
      err "EMAIL_OTP MFA exige Amazon SES configurado (EmailSendingAccount=DEVELOPER; atual: $email_account). Configure o SES no User Pool ou execute com COGNITO_ENABLE_EMAIL_MFA=false para habilitar TOTP agora."
    fi

    local payload_file
    payload_file="$(make_secure_tmp)"
    jq -n \
      --arg poolId "$USER_POOL_ID" \
      --arg mfaMode "$MFA_MODE" \
      --arg subject "$EMAIL_MFA_SUBJECT" \
      --arg message "$EMAIL_MFA_MESSAGE" \
      '{
        UserPoolId: $poolId,
        MfaConfiguration: $mfaMode,
        SoftwareTokenMfaConfiguration: { Enabled: true },
        EmailMfaConfiguration: {
          Subject: $subject,
          Message: $message
        }
      }' >"$payload_file"

    if [[ "$DRY_RUN" == "true" ]]; then
      log "[DRY-RUN] set-user-pool-mfa-config (TOTP + EMAIL_OTP):"
      cat "$payload_file"
      return 0
    fi

    aws_idp set-user-pool-mfa-config --cli-input-json "file://$payload_file" | jq .
    log "MFA configurado com sucesso: TOTP + EMAIL_OTP (modo $MFA_MODE)."
  else
    if [[ "$DRY_RUN" == "true" ]]; then
      log "[DRY-RUN] aws cognito-idp set-user-pool-mfa-config --user-pool-id $USER_POOL_ID --mfa-configuration $MFA_MODE --software-token-mfa-configuration Enabled=true"
      return 0
    fi

    aws_idp set-user-pool-mfa-config \
      --user-pool-id "$USER_POOL_ID" \
      --mfa-configuration "$MFA_MODE" \
      --software-token-mfa-configuration Enabled=true | jq .
    log "MFA configurado com sucesso: TOTP (modo $MFA_MODE). Para ativar também EMAIL_OTP após configurar SES, execute com COGNITO_ENABLE_EMAIL_MFA=true."
  fi
  print_next_steps
}

# =============================================================================
# 5. SETUP-DOMAIN — Cria domínio Cognito Hosted UI caso ainda não exista
# =============================================================================
cmd_setup_domain() {
  require_tools
  local prefix="${1:-}"
  [[ -n "$prefix" ]] || err "Uso: $0 setup-domain <prefixo-unico-global> (ex.: vfs-castanhas-auth)"

  local existing
  existing="$(aws_idp describe-user-pool --user-pool-id "$USER_POOL_ID" | jq -r '.UserPool.Domain // empty')"
  if [[ -n "$existing" ]]; then
    log "User Pool já possui domínio configurado: $existing"
    log "Redirect URI para o Google Cloud Console: https://${existing}.auth.${COGNITO_REGION}.amazoncognito.com/oauth2/idpresponse"
    print_next_steps
    return 0
  fi

  if [[ "$DRY_RUN" == "true" ]]; then
    log "[DRY-RUN] aws cognito-idp create-user-pool-domain --user-pool-id $USER_POOL_ID --domain $prefix"
    return 0
  fi

  aws_idp create-user-pool-domain --user-pool-id "$USER_POOL_ID" --domain "$prefix" | jq .
  log "Domínio criado. Cadastre no Google Cloud Console a Redirect URI:"
  log "  https://${prefix}.auth.${COGNITO_REGION}.amazoncognito.com/oauth2/idpresponse"
  print_next_steps
}

# =============================================================================
# 6. SETUP-GOOGLE — Cria ou atualiza o Identity Provider Google (idempotente)
# =============================================================================
cmd_setup_google() {
  require_tools
  local google_client_id="${GOOGLE_CLIENT_ID:-}"
  local google_client_secret="${GOOGLE_CLIENT_SECRET:-}"

  [[ -n "$google_client_id" ]] || err "Defina GOOGLE_CLIENT_ID no ambiente antes de executar setup-google."
  [[ -n "$google_client_secret" ]] || err "Defina GOOGLE_CLIENT_SECRET no ambiente antes de executar setup-google."

  local payload_file exists="false"
  payload_file="$(make_secure_tmp)"

  if aws_idp describe-identity-provider --user-pool-id "$USER_POOL_ID" --provider-name Google >/dev/null 2>&1; then
    exists="true"
  fi

  # Mapeamento de atributos: email, name, picture e email_verified
  if [[ "$exists" == "true" ]]; then
    jq -n \
      --arg poolId "$USER_POOL_ID" \
      --arg cid "$google_client_id" \
      --arg csecret "$google_client_secret" \
      '{
        UserPoolId: $poolId,
        ProviderName: "Google",
        ProviderDetails: {
          client_id: $cid,
          client_secret: $csecret,
          authorize_scopes: "openid email profile"
        },
        AttributeMapping: {
          email: "email",
          email_verified: "email_verified",
          name: "name",
          picture: "picture",
          username: "sub"
        }
      }' >"$payload_file"

    if [[ "$DRY_RUN" == "true" ]]; then
      log "[DRY-RUN] update-identity-provider (Google) com escopos 'openid email profile' e mapeamento email/name/picture/email_verified (segredos omitidos)."
      return 0
    fi

    aws_idp update-identity-provider --cli-input-json "file://$payload_file" \
      | jq '{ProviderName: .IdentityProvider.ProviderName, ProviderType: .IdentityProvider.ProviderType, AttributeMapping: .IdentityProvider.AttributeMapping}'
    log "Identity Provider 'Google' atualizado com sucesso."
  else
    jq -n \
      --arg poolId "$USER_POOL_ID" \
      --arg cid "$google_client_id" \
      --arg csecret "$google_client_secret" \
      '{
        UserPoolId: $poolId,
        ProviderName: "Google",
        ProviderType: "Google",
        ProviderDetails: {
          client_id: $cid,
          client_secret: $csecret,
          authorize_scopes: "openid email profile"
        },
        AttributeMapping: {
          email: "email",
          email_verified: "email_verified",
          name: "name",
          picture: "picture",
          username: "sub"
        }
      }' >"$payload_file"

    if [[ "$DRY_RUN" == "true" ]]; then
      log "[DRY-RUN] create-identity-provider (Google) com escopos 'openid email profile' e mapeamento email/name/picture/email_verified (segredos omitidos)."
      return 0
    fi

    aws_idp create-identity-provider --cli-input-json "file://$payload_file" \
      | jq '{ProviderName: .IdentityProvider.ProviderName, ProviderType: .IdentityProvider.ProviderType, AttributeMapping: .IdentityProvider.AttributeMapping}'
    log "Identity Provider 'Google' criado com sucesso."
  fi
  print_next_steps
}

# =============================================================================
# 7. UPDATE-APP-CLIENT — Preserva config atual e habilita Google + OAuth URLs
# =============================================================================
cmd_update_app_client() {
  require_tools
  resolve_app_client_id

  local current_json payload_file
  current_json="$(aws_idp describe-user-pool-client --user-pool-id "$USER_POOL_ID" --client-id "$APP_CLIENT_ID")"
  payload_file="$(make_secure_tmp)"

  # Monta listas de CallbackURLs e LogoutURLs para localhost, preview Amplify e produção
  local callbacks_json logouts_json
  callbacks_json="$(jq -n \
    --arg local "$LOCAL_APP_URL" \
    --arg preview "$PREVIEW_APP_URL" \
    --arg prod "$PROD_APP_URL" \
    --arg extra "$EXTRA_PROD_APP_URL" \
    '
    [
      ($local + "/api/auth/callback/cognito"),
      ($local + "/login"),
      ($preview + "/api/auth/callback/cognito"),
      ($preview + "/login"),
      ($prod + "/api/auth/callback/cognito"),
      ($prod + "/login")
    ] + (if ($extra | length) > 0 then [($extra + "/api/auth/callback/cognito"), ($extra + "/login")] else [] end)
    '
  )"

  logouts_json="$(jq -n \
    --arg local "$LOCAL_APP_URL" \
    --arg preview "$PREVIEW_APP_URL" \
    --arg prod "$PROD_APP_URL" \
    --arg extra "$EXTRA_PROD_APP_URL" \
    '
    [
      $local,
      ($local + "/login"),
      $preview,
      ($preview + "/login"),
      $prod,
      ($prod + "/login")
    ] + (if ($extra | length) > 0 then [$extra, ($extra + "/login")] else [] end)
    '
  )"

  # update-user-pool-client sobrescreve campos omitidos; preservamos a config atual e fazemos merge seguro.
  jq \
    --argjson newCallbacks "$callbacks_json" \
    --argjson newLogouts "$logouts_json" \
    '
    .UserPoolClient
    | del(.ClientSecret, .CreationDate, .LastModifiedDate, .ClientType)
    | .SupportedIdentityProviders = (((.SupportedIdentityProviders // []) + ["COGNITO", "Google"]) | unique)
    | .ExplicitAuthFlows = (((.ExplicitAuthFlows // []) + ["ALLOW_USER_PASSWORD_AUTH", "ALLOW_USER_SRP_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]) | unique)
    | .AllowedOAuthFlowsUserPoolClient = true
    | .AllowedOAuthFlows = ["code"]
    | .AllowedOAuthScopes = (((.AllowedOAuthScopes // []) + ["openid", "email", "profile"]) | unique)
    | .CallbackURLs = (((.CallbackURLs // []) + $newCallbacks) | unique)
    | .LogoutURLs = (((.LogoutURLs // []) + $newLogouts) | unique)
    | .PreventUserExistenceErrors = (.PreventUserExistenceErrors // "ENABLED")
    | .EnableTokenRevocation = (if has("EnableTokenRevocation") then .EnableTokenRevocation else true end)
    ' <<<"$current_json" >"$payload_file"

  if [[ "$DRY_RUN" == "true" ]]; then
    log "[DRY-RUN] Payload de update-user-pool-client para ClientId=$APP_CLIENT_ID:"
    cat "$payload_file"
    return 0
  fi

  aws_idp update-user-pool-client --cli-input-json "file://$payload_file" | jq '{
    ClientId: .UserPoolClient.ClientId,
    ClientName: .UserPoolClient.ClientName,
    SupportedIdentityProviders: .UserPoolClient.SupportedIdentityProviders,
    ExplicitAuthFlows: .UserPoolClient.ExplicitAuthFlows,
    AllowedOAuthFlows: .UserPoolClient.AllowedOAuthFlows,
    AllowedOAuthScopes: .UserPoolClient.AllowedOAuthScopes,
    CallbackURLs: .UserPoolClient.CallbackURLs,
    LogoutURLs: .UserPoolClient.LogoutURLs
  }'
  log "App Client '$APP_CLIENT_ID' atualizado com sucesso."
  print_next_steps
}

usage() {
  cat <<EOF
VFS Castanhas — Automação Amazon Cognito ($USER_POOL_ID / $COGNITO_REGION)

Comandos:
  inspect                              Inspeciona User Pool, MFA, Domínio, Grupos, IdPs e App Clients
  setup-groups                         Cria/atualiza o grupo 'staff_ops' com precedência abaixo de 'Admin'
  add-user <username> <grupo>          Associa usuário ao grupo 'Admin' ou 'staff_ops'
  remove-user <username> <grupo>       Remove usuário do grupo 'Admin' ou 'staff_ops'
  list-group-users <grupo>             Lista usuários do grupo 'Admin' ou 'staff_ops'
  setup-mfa                            Habilita 2FA (TOTP; adicione COGNITO_ENABLE_EMAIL_MFA=true p/ EMAIL_OTP)
  setup-domain <prefixo>               Cria domínio Hosted UI caso o User Pool ainda não tenha um
  setup-google                         Cria/atualiza o IdP Google (usa GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET)
  update-app-client                    Configura OAuth (code/PKCE), Google IdP e Callback/Logout URLs

Opções:
  --dry-run                            Apenas exibe as alterações sem aplicar na AWS

Variáveis úteis:
  COGNITO_REGION=us-east-1
  COGNITO_USER_POOL_ID=us-east-1_XwSvfu9uz
  COGNITO_APP_CLIENT_ID=<id>           (auto-detectado se houver apenas 1 App Client)
  COGNITO_MFA_MODE=OPTIONAL|ON
  COGNITO_ENABLE_EMAIL_MFA=false|true  (requer Tier Essentials/Plus + Amazon SES)
  PROD_APP_URL=https://vfscastanhas.andresinho20049.com.br
  EXTRA_PROD_APP_URL=https://vfscastanhas.com.br
EOF
}

# --- Parse de argumentos ---
ARGS=()
for arg in "$@"; do
  if [[ "$arg" == "--dry-run" ]]; then
    DRY_RUN="true"
  else
    ARGS+=("$arg")
  fi
done

CMD="${ARGS[0]:-help}"
case "$CMD" in
  inspect)           cmd_inspect ;;
  setup-groups)      cmd_setup_groups ;;
  add-user)          cmd_add_user "${ARGS[1]:-}" "${ARGS[2]:-}" ;;
  remove-user)       cmd_remove_user "${ARGS[1]:-}" "${ARGS[2]:-}" ;;
  list-group-users)  cmd_list_group_users "${ARGS[1]:-}" ;;
  setup-mfa)         cmd_setup_mfa ;;
  setup-domain)      cmd_setup_domain "${ARGS[1]:-}" ;;
  setup-google)      cmd_setup_google ;;
  update-app-client) cmd_update_app_client ;;
  help|-h|--help)    usage ;;
  *)                 err "Comando desconhecido: '$CMD'. Execute '$0 --help'." ;;
esac