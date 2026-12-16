#!/usr/bin/env bash
# =============================================================================
# VFS Castanhas — CLI Interativa & Carregável no Bash (`cajuzinho`)
# =============================================================================
# Localização recomendada: ./cajuzinho.sh (na raiz do projeto)
#
# Como carregar no shell atual (source) para usar `cajuzinho` e `chat`:
#   source ./cajuzinho.sh
#
# Como executar diretamente:
#   ./cajuzinho.sh chat -m "Olá Cajuzinho, quais castanhas têm no B2B?"
#   ./cajuzinho.sh infra --env preview --username andresinho20049
#   ./cajuzinho.sh seed include --env preview
#   ./cajuzinho.sh cognito inspect
#   ./cajuzinho.sh vars --env preview
#   ./cajuzinho.sh deploy --env preview
# =============================================================================

_cajuzinho_resolve_script_path() {
  if [[ -n "${BASH_SOURCE[0]:-}" && "${BASH_SOURCE[0]}" != "$0" ]]; then
    printf '%s' "${BASH_SOURCE[0]}"
  else
    printf '%s' "$0"
  fi
}

_cajuzinho_src="$(_cajuzinho_resolve_script_path)"
CAJUZINHO_ROOT_DIR="$(cd "$(dirname "$_cajuzinho_src")" && pwd)"
CAJUZINHO_SCRIPTS_DIR="${CAJUZINHO_ROOT_DIR}/scripts"

_cajuzinho_log()  { printf '[cajuzinho] %s\n' "$*" >&2; }
_cajuzinho_warn() { printf '[cajuzinho][WARN] %s\n' "$*" >&2; }
_cajuzinho_err()  { printf '[cajuzinho][ERROR] %s\n' "$*" >&2; return 1; }

_cajuzinho_normalize_env() {
  local raw="${1:-preview}"
  case "$raw" in
    production|prod) printf 'prod' ;;
    preview) printf 'preview' ;;
    *) printf '%s' "$raw" ;;
  esac
}

_cajuzinho_amplify_env() {
  local raw="${1:-preview}"
  case "$raw" in
    production|prod) printf 'production' ;;
    preview) printf 'preview' ;;
    *) printf '%s' "$raw" ;;
  esac
}

_cajuzinho_resolve_chat_url() {
  local env_arg="${1:-${VFS_ENV_NAME:-preview}}"
  local username="${2:-${VFS_USERNAME:-andresinho20049}}"
  local region="${3:-${AWS_REGION:-us-east-1}}"
  local cfn_env url=""

  if [[ -n "${VFS_CHAT_API_GATEWAY_URL:-}" ]]; then
    printf '%s' "$VFS_CHAT_API_GATEWAY_URL"
    return 0
  fi

  cfn_env="$(_cajuzinho_normalize_env "$env_arg")"
  local stack_name="${username}-${region}-cfn-vfs-castanhas-${cfn_env}"

  if command -v aws >/dev/null 2>&1 && command -v jq >/dev/null 2>&1; then
    url="$(aws cloudformation describe-stacks \
      --region "$region" \
      --stack-name "$stack_name" \
      --query 'Stacks[0].Outputs[?OutputKey==`ChatbotApiGatewayUrl`].OutputValue | [0]' \
      --output text \
      --no-cli-pager 2>/dev/null || true)"
    if [[ -n "$url" && "$url" != "None" ]]; then
      printf '%s' "$url"
      return 0
    fi
  fi

  return 1
}

_cajuzinho_print_missing_chat_url_guide() {
  local env_arg="${1:-${VFS_ENV_NAME:-preview}}"
  local username="${2:-${VFS_USERNAME:-andresinho20049}}"
  local region="${3:-${AWS_REGION:-us-east-1}}"
  local cfn_env amplify_env stack_name

  cfn_env="$(_cajuzinho_normalize_env "$env_arg")"
  amplify_env="$(_cajuzinho_amplify_env "$env_arg")"
  stack_name="${username}-${region}-cfn-vfs-castanhas-${cfn_env}"

  cat >&2 <<EOF

=====================================================================
[cajuzinho] URL do endpoint de chat não encontrada ou não validada
=====================================================================
Stack consultada: ${stack_name} (${region})

Para habilitar o comando \`chat -m "texto"\`, execute os passos abaixo:

1) [Setup / IaC] Provisione/atualize a stack CloudFormation (que cria o API Gateway e a Lambda do Cajuzinho):
   ./scripts/deploy-infra.sh --env ${cfn_env} --username "${username}" --region "${region}"

2) [Setup / Vars] Sincronize os outputs (incluindo ChatbotApiGatewayUrl) no Amplify Gen 3 (${amplify_env}):
   ./scripts/sync-amplify-vars.sh --env ${amplify_env} --username "${username}" --region "${region}"

3) [Opcional / Sessão Atual] Exporte a URL diretamente caso já tenha sido gerada:
   export VFS_CHAT_API_GATEWAY_URL="https://<api-id>.execute-api.${region}.amazonaws.com/chat"

4) [Teste] Execute novamente o chat:
   chat -m "Olá Cajuzinho, quais produtos B2B vocês têm?"
EOF
}

cajuzinho_usage() {
  cat <<'EOF'
VFS Castanhas — CLI `cajuzinho` (carregável via `source ./cajuzinho.sh` ou executável)

Subcomandos:
  chat -m "<mensagem>" [--env <preview|prod>] [--session <id>] [--user <id>]
                       Envia mensagem via POST para o endpoint do Cajuzinho (valida URL antes)

  infra [args...]      Executa ./scripts/deploy-infra.sh com os argumentos informados
  seed <cmd> [args...] Executa ./scripts/seed-preview-data.sh (include | clean | reset)
  cognito [args...]    Executa ./scripts/cognito-setup.sh (inspect | setup-groups | setup-mfa | ...)
  vars [args...]       Executa ./scripts/sync-amplify-vars.sh com os argumentos informados
  deploy [--env <env>] Executa `aws amplifygen3 deploy --env <preview|production>`
  dev                  Inicia o servidor local (`npm run dev`)
  build                Executa `npm run lint && npm run build`
  status               Exibe status de variáveis, scripts e URL do chat

Atalho direto no shell (quando carregado via `source ./cajuzinho.sh`):
  chat -m "Quero saber sobre revenda em Itanhaém"
EOF
}

chat() {
  local message=""
  local env_arg="${VFS_ENV_NAME:-preview}"
  local username="${VFS_USERNAME:-andresinho20049}"
  local region="${AWS_REGION:-us-east-1}"
  local session_id="${CAJUZINHO_SESSION_ID:-cli-session-default}"
  local user_id="${CAJUZINHO_USER_ID:-cli-user}"

  while [[ $# -gt 0 ]]; do
    case "$1" in
      -m|--message)
        message="${2:-}"
        shift 2
        ;;
      --env)
        env_arg="${2:-}"
        shift 2
        ;;
      --username)
        username="${2:-}"
        shift 2
        ;;
      --region)
        region="${2:-}"
        shift 2
        ;;
      --session)
        session_id="${2:-}"
        shift 2
        ;;
      --user)
        user_id="${2:-}"
        shift 2
        ;;
      -h|--help)
        cat <<'EOF'
Uso: chat -m "<mensagem>" [--env <preview|prod>] [--session <id>] [--user <id>]
EOF
        return 0
        ;;
      *)
        _cajuzinho_err "Argumento desconhecido em chat: '$1'. Use: chat -m \"<texto>\""
        return 1
        ;;
    esac
  done

  if [[ -z "$message" ]]; then
    _cajuzinho_err "Informe a mensagem com a flag -m. Exemplo: chat -m \"Olá Cajuzinho\""
    return 1
  fi

  local chat_url=""
  if ! chat_url="$(_cajuzinho_resolve_chat_url "$env_arg" "$username" "$region")"; then
    _cajuzinho_print_missing_chat_url_guide "$env_arg" "$username" "$region"
    return 1
  fi

  if [[ ! "$chat_url" =~ ^https://[A-Za-z0-9._-]+(\.[A-Za-z0-9._-]+)+(/.*)?$ ]]; then
    _cajuzinho_warn "URL recuperada parece inválida ou incompleta: '$chat_url'"
    _cajuzinho_print_missing_chat_url_guide "$env_arg" "$username" "$region"
    return 1
  fi

  if ! command -v curl >/dev/null 2>&1; then
    _cajuzinho_err "'curl' não encontrado no PATH para realizar o POST em $chat_url"
    return 1
  fi

  local payload
  if command -v jq >/dev/null 2>&1; then
    payload="$(jq -n \
      --arg msg "$message" \
      --arg env "$(_cajuzinho_normalize_env "$env_arg")" \
      --arg sid "$session_id" \
      --arg uid "$user_id" \
      '{
        message: $msg,
        text: $msg,
        prompt: $msg,
        env: $env,
        sessionId: $sid,
        userId: $uid,
        channel: "cli-cajuzinho"
      }')"
  else
    local escaped_msg
    escaped_msg="${message//\\/\\\\}"
    escaped_msg="${escaped_msg//\"/\\\"}"
    payload="{\"message\":\"${escaped_msg}\",\"channel\":\"cli-cajuzinho\"}"
  fi

  _cajuzinho_log "Enviando POST para ${chat_url}..."
  curl --silent --show-error --fail-with-body \
    -X POST "$chat_url" \
    -H "Content-Type: application/json" \
    -H "Accept: application/json" \
    -d "$payload"
  printf '\n'
}

cajuzinho() {
  local subcmd="${1:-help}"
  [[ $# -gt 0 ]] && shift

  case "$subcmd" in
    chat)
      chat "$@"
      ;;
    infra)
      "${CAJUZINHO_SCRIPTS_DIR}/deploy-infra.sh" "$@"
      ;;
    seed)
      "${CAJUZINHO_SCRIPTS_DIR}/seed-preview-data.sh" "$@"
      ;;
    cognito)
      "${CAJUZINHO_SCRIPTS_DIR}/cognito-setup.sh" "$@"
      ;;
    vars)
      "${CAJUZINHO_SCRIPTS_DIR}/sync-amplify-vars.sh" "$@"
      ;;
    deploy)
      local env_arg="${1:-preview}"
      if [[ "$env_arg" == "--env" ]]; then
        env_arg="${2:-preview}"
      fi
      local amp_env
      amp_env="$(_cajuzinho_amplify_env "$env_arg")"
      _cajuzinho_log "Executando deploy no AWS Amplify Gen 3 (env: ${amp_env})..."
      aws amplifygen3 deploy --env "$amp_env"
      ;;
    dev)
      (cd "$CAJUZINHO_ROOT_DIR" && npm run dev)
      ;;
    build)
      (cd "$CAJUZINHO_ROOT_DIR" && npm run lint && npm run build)
      ;;
    status)
      local resolved_url="não configurada/encontrada"
      if resolved_url="$(_cajuzinho_resolve_chat_url "${VFS_ENV_NAME:-preview}" "${VFS_USERNAME:-andresinho20049}" "${AWS_REGION:-us-east-1}" 2>/dev/null)"; then
        :
      else
        resolved_url="não configurada/encontrada"
      fi
      cat <<EOF
=== Status CLI Cajuzinho ===
  Root Dir:          ${CAJUZINHO_ROOT_DIR}
  VFS_USERNAME:      ${VFS_USERNAME:-andresinho20049}
  AWS_REGION:        ${AWS_REGION:-us-east-1}
  VFS_ENV_NAME:      ${VFS_ENV_NAME:-preview}
  Chat API URL:      ${resolved_url}
EOF
      ;;
    help|-h|--help)
      cajuzinho_usage
      ;;
    *)
      _cajuzinho_err "Subcomando desconhecido: '$subcmd'"
      cajuzinho_usage
      return 1
      ;;
  esac
}

if [[ -z "${BASH_SOURCE[0]:-}" || "${BASH_SOURCE[0]}" == "$0" ]]; then
  cajuzinho "$@"
fi