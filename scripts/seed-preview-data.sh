#!/usr/bin/env bash
# =============================================================================
# VFS Castanhas — Seed / Gestão de Dados de Referência (DynamoDB / Preview)
# =============================================================================
# Comandos:
#   ./scripts/seed-preview-data.sh include [--dry-run]   # Sobe itens caso não existam (idempotente)
#   ./scripts/seed-preview-data.sh clean   [--dry-run]   # Remove itens das tabelas do ambiente alvo
#   ./scripts/seed-preview-data.sh reset   [--dry-run]   # Limpa e reinsere os dados iniciais (initial_data)
#
# Por segurança, exige confirmação explícita em `clean` e `reset` quando o alvo
# for `prod` (ou `--force`).
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

USERNAME="${VFS_USERNAME:-andresinho20049}"
REGION="${AWS_REGION:-us-east-1}"
ENVIRONMENT="preview"
FORCE="false"
DRY_RUN="false"
TMP_DIR=""

cleanup() {
  if [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT

log()  { printf '[seed-preview] %s\n' "$*" >&2; }
warn() { printf '[seed-preview][WARN] %s\n' "$*" >&2; }
err()  { printf '[seed-preview][ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Uso: ./scripts/seed-preview-data.sh <include|clean|reset> [opções]

Comandos:
  include                  Insere dados de referência apenas se ainda não existirem
  clean                    Remove os itens das tabelas do ambiente alvo
  reset                    Executa `clean` seguido de `include` (retorna ao initial_data)

Opções:
  --env <preview|prod>     Ambiente alvo (padrão: preview; aceita "production" como "prod")
  --username <prefixo>     Prefixo da convenção (padrão: andresinho20049)
  --region <região>        Região AWS unificada (padrão: us-east-1)
  --force                  Dispensa confirmação interativa em `clean` / `reset`
  --dry-run                Exibe as operações planejadas sem alterar o DynamoDB
  -h, --help               Exibe esta ajuda
EOF
}

CMD=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    include|clean|reset)
      CMD="$1"
      shift
      ;;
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
    --force)
      FORCE="true"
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
      err "Argumento desconhecido: '$1' (use --help)"
      ;;
  esac
done

[[ -n "$CMD" ]] || { usage >&2; exit 1; }

if [[ "$ENVIRONMENT" == "production" ]]; then
  ENVIRONMENT="prod"
fi
if [[ "$ENVIRONMENT" != "preview" && "$ENVIRONMENT" != "prod" ]]; then
  err "--env deve ser 'preview' ou 'prod' (recebido: '$ENVIRONMENT')."
fi
if [[ "$REGION" != "us-east-1" ]]; then
  err "A região unificada obrigatória do projeto é 'us-east-1' (recebido: '$REGION')."
fi

command -v aws     >/dev/null 2>&1 || err "AWS CLI v2 não encontrado no PATH."
command -v jq      >/dev/null 2>&1 || err "'jq' não encontrado no PATH."
command -v python3 >/dev/null 2>&1 || err "'python3' não encontrado no PATH."

STACK_NAME="${USERNAME}-${REGION}-cfn-vfs-castanhas-${ENVIRONMENT}"

get_stack_output() {
  local outputs_json="$1"
  local key="$2"
  jq -r --arg k "$key" '.[] | select(.OutputKey == $k) | .OutputValue // empty' <<<"$outputs_json"
}

log "Consultando outputs da stack CloudFormation '$STACK_NAME' em $REGION..."
OUTPUTS_JSON="$(aws cloudformation describe-stacks \
  --region "$REGION" \
  --stack-name "$STACK_NAME" \
  --query 'Stacks[0].Outputs' \
  --output json \
  --no-cli-pager)"

PRODUCTS_TABLE="$(get_stack_output "$OUTPUTS_JSON" "ProductsTableName")"
ORDERS_TABLE="$(get_stack_output "$OUTPUTS_JSON" "OrdersTableName")"
COMMUNITY_TABLE="$(get_stack_output "$OUTPUTS_JSON" "CommunityTableName")"
CHATBOT_PROFILE_TABLE="$(get_stack_output "$OUTPUTS_JSON" "ChatbotProfileTableName")"
NOTIFICATIONS_TABLE="$(get_stack_output "$OUTPUTS_JSON" "NotificationsTableName")"

: "${PRODUCTS_TABLE:=${USERNAME}.${REGION}.ddb.vfs-catalog-products.${ENVIRONMENT}}"
: "${ORDERS_TABLE:=${USERNAME}.${REGION}.ddb.vfs-orders-deliveries.${ENVIRONMENT}}"
: "${COMMUNITY_TABLE:=${USERNAME}.${REGION}.ddb.vfs-community-posts.${ENVIRONMENT}}"
: "${CHATBOT_PROFILE_TABLE:=${USERNAME}.${REGION}.ddb.vfs-users-chatbot-profile.${ENVIRONMENT}}"
: "${NOTIFICATIONS_TABLE:=${USERNAME}.${REGION}.ddb.vfs-user-notifications.${ENVIRONMENT}}"

TMP_DIR="$(mktemp -d)"
INITIAL_DATA_FILE="$TMP_DIR/initial_data.json"

python3 - "$INITIAL_DATA_FILE" "$ENVIRONMENT" <<'PYEOF'
import json
import sys

out_path, env = sys.argv[1], sys.argv[2]
now = "2026-12-16T03:00:00.000Z"

initial_data = {
    "products": [
        {
            "id": "prod-castanha-caju-w1-500g",
            "sku": "VFS-CAJU-W1-500",
            "name": "Castanha de Caju Torrada e Salgada W1 (500g)",
            "slug": "castanha-caju-torrada-salgada-w1-500g",
            "category": "castanhas",
            "fronts": ["b2c", "b2b"],
            "price": 42.90,
            "b2bPrice": 34.50,
            "b2bMinQty": 12,
            "unit": "pote",
            "stock": 140,
            "featured": True,
            "active": True,
            "description": "Seleção inteira W1 torrada no ponto artesanal em Itanhaém-SP.",
            "imageKey": "produtos/imagens/castanha-caju-w1-500g.jpg",
            "env": env,
            "createdAt": now,
            "updatedAt": now,
        },
        {
            "id": "prod-castanha-para-500g",
            "sku": "VFS-PARA-500",
            "name": "Castanha-do-Pará Selecionada (500g)",
            "slug": "castanha-do-para-selecionada-500g",
            "category": "castanhas",
            "fronts": ["b2c", "b2b"],
            "price": 38.50,
            "b2bPrice": 30.90,
            "b2bMinQty": 12,
            "unit": "pote",
            "stock": 115,
            "featured": True,
            "active": True,
            "description": "Castanhas selecionadas de alto padrão, ideais para consumo diário ou revenda.",
            "imageKey": "produtos/imagens/castanha-para-500g.jpg",
            "env": env,
            "createdAt": now,
            "updatedAt": now,
        },
        {
            "id": "prod-doce-amendoim-24un",
            "sku": "VFS-DOCE-AM-24",
            "name": "Doce Tradicional de Amendoim & Castanha (Caixa 24 un)",
            "slug": "doce-tradicional-amendoim-castanha-caixa-24un",
            "category": "doces",
            "fronts": ["b2c", "b2b"],
            "price": 54.00,
            "b2bPrice": 43.20,
            "b2bMinQty": 6,
            "unit": "caixa",
            "stock": 85,
            "featured": True,
            "active": True,
            "description": "Receita artesanal com textura macia e giro rápido em balcões e adegas.",
            "imageKey": "produtos/imagens/doce-amendoim-24un.jpg",
            "env": env,
            "createdAt": now,
            "updatedAt": now,
        },
        {
            "id": "prod-display-pdv-balcao",
            "sku": "VFS-PDV-DISP-01",
            "name": "Display Expositor PDV para Balcão / Adega",
            "slug": "display-expositor-pdv-balcao-adega",
            "category": "pdv",
            "fronts": ["b2b"],
            "price": 89.00,
            "b2bPrice": 69.00,
            "b2bMinQty": 2,
            "unit": "unidade",
            "stock": 40,
            "featured": False,
            "active": True,
            "description": "Expositor compacto para ponto de venda em adegas, quiosques, mercados e açougues.",
            "imageKey": "produtos/imagens/display-pdv-balcao.jpg",
            "env": env,
            "createdAt": now,
            "updatedAt": now,
        },
    ],
    "orders": [
        {
            "id": "ord-preview-b2b-1001",
            "orderNumber": "VFS-2026-1001",
            "userId": "demo-parceiro-itanhaem",
            "customerName": "Adega & Quiosque Praia do Sonho",
            "customerEmail": "parceiro.preview@vfscastanhas.local",
            "front": "b2b",
            "status": "delivered_pending_confirmation",
            "paymentMethod": "pix",
            "paymentStatus": "paid",
            "total": 483.00,
            "items": [
                {
                    "productId": "prod-castanha-caju-w1-500g",
                    "name": "Castanha de Caju Torrada e Salgada W1 (500g)",
                    "quantity": 12,
                    "unitPrice": 34.50,
                },
                {
                    "productId": "prod-display-pdv-balcao",
                    "name": "Display Expositor PDV para Balcão / Adega",
                    "quantity": 1,
                    "unitPrice": 69.00,
                },
            ],
            "deliveryWindowDays": 7,
            "nfeKey": "pedidos/nfe/nfe-vfs-2026-1001.pdf",
            "env": env,
            "createdAt": now,
            "updatedAt": now,
        }
    ],
    "community": [
        {
            "id": "post-preview-frente-mar-itanhaem",
            "title": "Fábrica e Loja Frente ao Mar em Itanhaém — Novidades da Safra",
            "authorName": "Equipe VFS Castanhas",
            "authorRole": "Admin",
            "category": "novidades",
            "excerpt": "Nosso espaço em Itanhaém segue recebendo parceiros do Litoral e visitantes com degustação, linha B2C/B2B e novidades.",
            "content": "A VFS Castanhas mantém seu ponto presencial de frente para o mar em Itanhaém-SP, fortalecendo parcerias com adegas, supermercados, quiosques, hortifrútis e açougues da região.",
            "mediaKey": "comunidade/midia/frente-mar-itanhaem.jpg",
            "published": True,
            "env": env,
            "createdAt": now,
            "updatedAt": now,
        }
    ],
    "chatbot_profile": [
        {
            "userId": "demo-parceiro-itanhaem",
            "preferredFront": "b2b",
            "city": "Itanhaém",
            "state": "SP",
            "notes": "Perfil de referência para testes do assistente Cajuzinho no ambiente preview.",
            "history": [
                {
                    "role": "assistant",
                    "content": "Olá! Sou o Cajuzinho, assistente da VFS Castanhas. Posso ajudar com varejo (B2C), revenda/atacado (B2B), displays PDV ou nossa unidade em Itanhaém.",
                    "timestamp": now,
                }
            ],
            "env": env,
            "updatedAt": now,
        }
    ],
    "notifications": [
        {
            "id": "notif-preview-welcome-001",
            "userId": "demo-parceiro-itanhaem",
            "title": "Pedido VFS-2026-1001 em janela de confirmação (7 dias)",
            "message": "A entrega foi registrada. Você tem até 7 dias para confirmar o recebimento ou reportar divergência.",
            "type": "order_delivery_window",
            "read": False,
            "env": env,
            "createdAt": now,
        }
    ],
}

with open(out_path, "w", encoding="utf-8") as f:
    json.dump(initial_data, f, ensure_ascii=False, indent=2)
PYEOF

ddb_describe_keys() {
  local table_name="$1"
  aws dynamodb describe-table \
    --region "$REGION" \
    --table-name "$table_name" \
    --query 'Table.KeySchema[].AttributeName' \
    --output json \
    --no-cli-pager
}

ddb_scan_all() {
  local table_name="$1"
  aws dynamodb scan \
    --region "$REGION" \
    --table-name "$table_name" \
    --output json \
    --no-cli-pager | jq '.Items // []'
}

ddb_put_item_if_absent() {
  local table_name="$1"
  local item_json="$2"
  local key_attr="$3"
  local key_val="$4"
  local label="$5"

  if [[ "$DRY_RUN" == "true" ]]; then
    log "[DRY-RUN] put-item (if not exists) em $table_name [$key_attr=$key_val] — $label"
    return 0
  fi

  local expr_attr_names expr_attr_vals condition_expr marshalled_item
  expr_attr_names="$(jq -n --arg k "$key_attr" '{"#pk": $k}')"
  expr_attr_vals="$(python3 -c '
import boto3, json, sys
val = sys.argv[1]
ser = boto3.dynamodb.types.TypeSerializer()
print(json.dumps({":pk": ser.serialize(val)}))
' "$key_val" 2>/dev/null || true)"

  if [[ -z "$expr_attr_vals" ]]; then
    expr_attr_vals="$(jq -n --arg v "$key_val" '{":pk": {"S": $v}}')"
  fi
  condition_expr="attribute_not_exists(#pk)"

  marshalled_item="$(python3 -c '
import boto3, json, sys
raw = json.load(open(sys.argv[1], encoding="utf-8"))
ser = boto3.dynamodb.types.TypeSerializer()
def convert(obj):
    if isinstance(obj, bool):
        return {"BOOL": obj}
    if isinstance(obj, int) and not isinstance(obj, bool):
        return {"N": str(obj)}
    if isinstance(obj, float):
        return {"N": repr(obj)}
    if isinstance(obj, str):
        return {"S": obj}
    if isinstance(obj, list):
        return {"L": [convert(x) for x in obj]}
    if isinstance(obj, dict):
        return {"M": {k: convert(v) for k, v in obj.items()}}
    return ser.serialize(obj)
print(json.dumps({k: convert(v) for k, v in raw.items()}))
' <(printf '%s' "$item_json"))"

  local err_file="$TMP_DIR/ddb_put_err.txt"
  if aws dynamodb put-item \
    --region "$REGION" \
    --table-name "$table_name" \
    --item "$marshalled_item" \
    --condition-expression "$condition_expr" \
    --expression-attribute-names "$expr_attr_names" \
    --expression-attribute-values "$expr_attr_vals" \
    --no-cli-pager >"$err_file" 2>&1; then
    log "Inserido em $table_name ($key_attr=$key_val): $label"
  else
    if grep -q "ConditionalCheckFailedException" "$err_file"; then
      log "Já existe em $table_name ($key_attr=$key_val) — ignorado."
    else
      cat "$err_file" >&2
      err "Falha ao inserir item ($key_attr=$key_val) em $table_name."
    fi
  fi
}

clean_table() {
  local table_name="$1"
  log "Limpando tabela DynamoDB '$table_name'..."

  if [[ "$DRY_RUN" == "true" ]]; then
    log "[DRY-RUN] scan + delete-item em todos os itens de '$table_name'"
    return 0
  fi

  local key_attrs items_json count
  key_attrs="$(ddb_describe_keys "$table_name")"
  items_json="$(ddb_scan_all "$table_name")"
  count="$(jq 'length' <<<"$items_json")"

  if [[ "$count" -eq 0 ]]; then
    log "Tabela '$table_name' já está vazia."
    return 0
  fi

  local keys_to_delete_file="$TMP_DIR/delete_keys.json"
  jq --argjson ka "$key_attrs" '
    [
      .[] as $item |
      reduce $ka[] as $k ({}; . + {($k): $item[$k]})
    ]
  ' <<<"$items_json" >"$keys_to_delete_file"

  local idx=0
  while [[ "$idx" -lt "$count" ]]; do
    local single_key
    single_key="$(jq -c ".[$idx]" "$keys_to_delete_file")"
    aws dynamodb delete-item \
      --region "$REGION" \
      --table-name "$table_name" \
      --key "$single_key" \
      --no-cli-pager >/dev/null
    idx=$((idx + 1))
  done

  log "Removidos $count item(ns) de '$table_name'."
}

include_initial_data() {
  log "Subindo dados de referência (initial_data) caso ainda não existam em '$ENVIRONMENT'..."

  local p_count o_count c_count cp_count n_count i
  p_count="$(jq '.products | length' "$INITIAL_DATA_FILE")"
  i=0
  while [[ "$i" -lt "$p_count" ]]; do
    item="$(jq -c ".products[$i]" "$INITIAL_DATA_FILE")"
    id_val="$(jq -r '.id' <<<"$item")"
    name_val="$(jq -r '.name' <<<"$item")"
    ddb_put_item_if_absent "$PRODUCTS_TABLE" "$item" "id" "$id_val" "$name_val"
    i=$((i + 1))
  done

  o_count="$(jq '.orders | length' "$INITIAL_DATA_FILE")"
  i=0
  while [[ "$i" -lt "$o_count" ]]; do
    item="$(jq -c ".orders[$i]" "$INITIAL_DATA_FILE")"
    id_val="$(jq -r '.id' <<<"$item")"
    num_val="$(jq -r '.orderNumber' <<<"$item")"
    ddb_put_item_if_absent "$ORDERS_TABLE" "$item" "id" "$id_val" "$num_val"
    i=$((i + 1))
  done

  c_count="$(jq '.community | length' "$INITIAL_DATA_FILE")"
  i=0
  while [[ "$i" -lt "$c_count" ]]; do
    item="$(jq -c ".community[$i]" "$INITIAL_DATA_FILE")"
    id_val="$(jq -r '.id' <<<"$item")"
    title_val="$(jq -r '.title' <<<"$item")"
    ddb_put_item_if_absent "$COMMUNITY_TABLE" "$item" "id" "$id_val" "$title_val"
    i=$((i + 1))
  done

  cp_count="$(jq '.chatbot_profile | length' "$INITIAL_DATA_FILE")"
  i=0
  while [[ "$i" -lt "$cp_count" ]]; do
    item="$(jq -c ".chatbot_profile[$i]" "$INITIAL_DATA_FILE")"
    uid_val="$(jq -r '.userId' <<<"$item")"
    ddb_put_item_if_absent "$CHATBOT_PROFILE_TABLE" "$item" "userId" "$uid_val" "Perfil chatbot $uid_val"
    i=$((i + 1))
  done

  n_count="$(jq '.notifications | length' "$INITIAL_DATA_FILE")"
  i=0
  while [[ "$i" -lt "$n_count" ]]; do
    item="$(jq -c ".notifications[$i]" "$INITIAL_DATA_FILE")"
    id_val="$(jq -r '.id' <<<"$item")"
    title_val="$(jq -r '.title' <<<"$item")"
    ddb_put_item_if_absent "$NOTIFICATIONS_TABLE" "$item" "id" "$id_val" "$title_val"
    i=$((i + 1))
  done
}

confirm_destructive_if_needed() {
  if [[ "$DRY_RUN" == "true" || "$FORCE" == "true" ]]; then
    return 0
  fi
  if [[ "$ENVIRONMENT" == "prod" ]]; then
    printf '[seed-preview][WARN] Você está prestes a executar "%s" em PRODUÇÃO (%s). Digite "prod" para confirmar: ' "$CMD" "$ENVIRONMENT" >&2
    read -r answer
    [[ "$answer" == "prod" ]] || err "Operação cancelada pelo usuário."
  fi
}

ALL_TABLES=(
  "$PRODUCTS_TABLE"
  "$ORDERS_TABLE"
  "$COMMUNITY_TABLE"
  "$CHATBOT_PROFILE_TABLE"
  "$NOTIFICATIONS_TABLE"
)

case "$CMD" in
  include)
    include_initial_data
    ;;
  clean)
    confirm_destructive_if_needed
    for tbl in "${ALL_TABLES[@]}"; do
      clean_table "$tbl"
    done
    ;;
  reset)
    confirm_destructive_if_needed
    for tbl in "${ALL_TABLES[@]}"; do
      clean_table "$tbl"
    done
    include_initial_data
    ;;
esac

AMPLIFY_ENV="$ENVIRONMENT"
[[ "$ENVIRONMENT" == "prod" ]] && AMPLIFY_ENV="production"

cat <<EOF

=====================================================================
=== Próximos Passos (${AMPLIFY_ENV} / comando: ${CMD}) ===
=====================================================================

1) [Validação / API] Confira os dados no ambiente ${AMPLIFY_ENV}:
   - Catálogo B2C/B2B: https://preview-by2p--vfs-castanhas-page.amplify.app/api/products?front=b2b&category=all
   - Comunidade:      https://preview-by2p--vfs-castanhas-page.amplify.app/api/community
   - Notificações:    https://preview-by2p--vfs-castanhas-page.amplify.app/api/notifications

2) [Reset / Teste] Para restaurar exatamente o initial_data:
   ./scripts/seed-preview-data.sh reset --env ${ENVIRONMENT} --username "${USERNAME}" --region "${REGION}"

3) [Start / Deploy] Caso precise publicar novas alterações no Amplify Gen 3:
   aws amplifygen3 deploy --env ${AMPLIFY_ENV}
EOF