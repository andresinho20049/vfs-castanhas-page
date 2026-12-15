# Arquitetura AWS e Modelagem de Dados — VFS Castanhas

Este documento descreve a arquitetura técnica da plataforma **VFS Castanhas** sobre **AWS Amplify Gen 3**, **Amazon Bedrock**, **AWS Lambda**, **DynamoDB** e **EfiPay**.

---

## 1. Visão Geral da Arquitetura

```text
                      ┌─────────────────────────────────────────┐
                      │         Cliente (Web / Mobile)          │
                      └────────────────────┬────────────────────┘
                                           │ HTTPS
                      ┌────────────────────▼────────────────────┐
                      │   Next.js 16.5 (App Router + Tailwind)  │
                      │       AWS Amplify Gen 3 (.amplify)      │
                      │   Auth: @aws-amplifygen3/auth-js        │
                      └──┬──────────┬──────────┬─────────────┬──┘
                         │          │          │             │
          ┌──────────────▼─┐   ┌────▼─────┐  ┌─▼──────────┐ ┌▼──────────────────┐
          │ Amazon Bedrock │   │  EfiPay  │  │  DynamoDB  │ │    AWS Lambda     │
          │ LLM: cajuzinho │   │ Pix/Card │  │  (Tabelas  │ │  • Notificações   │
          │  (CardAction)  │   │  Boleto  │  │  Isoladas) │ │  • Canal Interno  │
          └────────────────┘   └────┬─────┘  └─────▲──────┘ │    (+ NF-e anexa) │
                                    │ Webhook      │        │  • Timer 7 dias   │
                                    └──────────────┴────────┴───────────────────┘
```

---

## 2. Frontend e Hospedagem (Next.js + AWS Amplify Gen 3)

Configuração já presente no repositório (`package.json`, `amplify.jsonc`, `next.config.ts`):
- **Framework:** Next.js `16.5.1` (App Router) + React `19.3.1` + TypeScript `5`.
- **Estilização e Build:** Tailwind CSS `4.3.3` com `@tailwindcss/turbopack`.
- **Recursos Next.js ativos:** `cacheComponents: true` e `partialPrefetching: true`.
- **Deploy Amplify Gen 3 (`amplify.jsonc`):**
  - Build: `npx @aws-amplifygen3/adapter-nextjs`
  - Diretório de saída: `.amplify`
  - Ambientes declarados: `production` e `preview`
  - Autenticação: `emailAndPassword` habilitado (`@aws-amplifygen3/auth-js`), com SDKs `@aws-amplifygen3/backend-client-js`, `@aws-amplifygen3/db-js` e `@aws-amplifygen3/postgrest-js`.

---

## 3. IA e Chatbot (Amazon API Gateway → Lambda → Amazon Bedrock `cajuzinho`)

- **Fluxo ponta a ponta:** `ChatbotShell` (Next.js) → `POST /api/chat` (`lib/services/chatbot-service.ts`) → **Amazon API Gateway** (`VFS_CHAT_API_GATEWAY_URL`, com `x-api-key` opcional) → **AWS Lambda** (`lambdas/chatbot-cajuzinho/handler.ts`) → **Amazon Bedrock Runtime** (`ConverseCommand`) executando o LLM proprietário **`https://ollama.com/andresinho20049/cajuzinho`** (`VFS_BEDROCK_MODEL_ID` / `VFS_BEDROCK_MODEL_ARN`).
- **Papel no produto (`lib/ai/cajuzinho-prompt.ts`):** Recepcionista de vendas (triagem B2C/B2B, reforço da confiança e abastecimento contínuo B2B com NF-e e janela de 7 dias, orientação presencial sobre a fábrica frente ao mar em Itanhaém ao lado da adega parceira com sinuca e fechamento no próprio chat sem transferir para WhatsApp).
- **Memória e perfilamento:** Cada conversa é persistida na tabela exclusiva `vfs-users-chatbot-profile` (`PROFILE` + `MSG#<iso>#<id>`) e restaurada automaticamente via `GET /api/chat` para usuários autenticados (com fallback seguro para visitantes anônimos ou modo de desenvolvimento).
- **Contrato de `CardAction` (`lib/cart/merge-cart.ts`):**
  - O modelo emite blocos estruturados `<card_action>...</card_action>`, validados por `parseCajuzinhoResponse` com `mode: "MERGE_PRESERVE_MANUAL"`.
  - **Regra obrigatória:** O merge no carrinho preserva integralmente os itens adicionados manualmente pelo cliente e, se o produto já existir no carrinho, ajusta apenas a quantidade.

```json
{
  "type": "CARD_ACTION",
  "mode": "MERGE_PRESERVE_MANUAL",
  "items": [
    { "productId": "prod_castanha_caju_w1_1kg", "quantityDelta": 2 }
  ],
  "ctaLabel": "Ir para o pedido",
  "redirectTo": "/pedido"
}
```

---

## 4. Pagamentos (API EfiPay)

- **Provedor:** EfiPay (`https://dev.efipay.com.br/`).
- **Meios suportados:** Cartão de Crédito, Pix e Boleto.
- **Fluxo de integração:**
  1. Criação do pedido em estado `AWAITING_PAYMENT` e abertura da cobrança na EfiPay (com chave de idempotência baseada no `orderId`).
  2. Recebimento de confirmação assíncrona via **webhook EfiPay** (com validação de assinatura/mTLS conforme especificação EfiPay).
  3. Ao confirmar pagamento (`PAID`), dispara-se o pipeline de **emissão de NF-e** e preparação do pedido.

---

## 5. Automação e Notificações (AWS Lambda)

As funções **AWS Lambda** (implementadas em `lambdas/` e invocadas via `lib/aws/lambda-dispatcher.ts` com `@aws-sdk/client-lambda`) orquestram os eventos assíncronos desacoplados da navegação síncrona:

1. **Lambda `vfs-castanhas-notifications-worker` (`lambdas/notifications-worker/handler.ts`):**
   - `USER_NOTIFICATION`: grava registros na tabela exclusiva `vfs-user-notifications` vinculada ao `userId`.
   - `INTERNAL_OPS_NFE`: envia notificação ao **canal interno operacional** (`VFS_INTERNAL_OPS_WEBHOOK_URL`) com a **NF-e em anexo** (chave S3 + URL) para separação e despacho.
2. **Lambda `vfs-castanhas-order-lifecycle` (`lambdas/order-lifecycle/handler.ts`):**
   - `PAYMENT_CONFIRMED`: valida pagamento EfiPay, emite metadados/chave S3 da NF-e, atualiza pedido em `vfs-orders-deliveries` para `PREPARING` (com item de auditoria `EVENT#<iso>`) e dispara a Lambda de notificações (canal interno + cliente).
   - `ORDER_SHIPPED`: confirma envio pela VFS Castanhas, grava `deliveryConfirmDeadlineAt = shippedAt + 7 dias` e notifica o cliente.
   - `DELIVERY_FEEDBACK`: registra confirmação manual (`DELIVERED_CONFIRMED`) ou divergência (`DELIVERY_DISPUTED`).
   - `SWEEP_7D_DEADLINE` (regra agendada no Amazon EventBridge): consulta `GSI_StatusDeadline` para pedidos `SHIPPED` vencidos, encerra o questionário, confirma automaticamente (`DELIVERED_AUTO_CONFIRMED`), grava o **apontamento formal** e notifica o cliente.

---

## 6. Modelagem DynamoDB (5 Tabelas Exclusivas e Independentes)

Schemas declarativos definidos em `lib/aws/dynamodb-schemas.ts` e acessados pelos repositórios `@aws-sdk/lib-dynamodb` em `lib/repositories/`:

| Tabela (Env Var) | Responsabilidade | Chave Primária (`HASH` / `RANGE`) | GSIs Provisionados |
| :--- | :--- | :--- | :--- |
| **`vfs-catalog-products`** (`VFS_DDB_TABLE_PRODUCTS`) | Catálogo B2C/B2B, preços unitários/caixas/volumes ou `consultPrice`, estoque (`stockQuantity`), status (`active`) e mídia S3 (`imageKey`/`imageUrl`) | `productId` (S) / `entityType` (`META` \| `VARIANT#<id>`) | `GSI_Slug` (`slug`)<br>`GSI_ChannelCategory` (`front`, `category`) |
| **`vfs-orders-deliveries`** (`VFS_DDB_TABLE_ORDERS`) | Pedidos B2C/B2B, status EfiPay, referência/chave S3 da NF-e, envio, janela de **7 dias**, confirmação manual/automática e eventos de auditoria | `orderId` (S) / `recordType` (`META` \| `EVENT#<iso>`) | `GSI_UserOrders` (`userId`, `createdAt`)<br>`GSI_StatusDeadline` (`status`, `deliveryConfirmDeadlineAt`) |
| **`vfs-community-posts`** (`VFS_DDB_TABLE_COMMUNITY`) | Postagens, avisos, dúvidas e interações publicadas pelo time da VFS Castanhas | `postId` (S) / `itemType` (`META` \| `COMMENT#<iso>#<id>`) | `GSI_PublishedFeed` (`publishStatus`, `createdAt`) |
| **`vfs-users-chatbot-profile`** (`VFS_DDB_TABLE_CHATBOT_PROFILE`) | Contato, perfil de compra/preferências (`PROFILE`) e histórico de conversas (`MSG#<iso>#<id>`) por usuário | `userId` (S) / `recordKey` (`PROFILE` \| `MSG#<iso>#<id>`) | `GSI_PreferredFront` (`preferredFront`, `lastInteractionAt`) |
| **`vfs-user-notifications`** (`VFS_DDB_TABLE_NOTIFICATIONS`) | Caixa de notificações exclusiva vinculada ao perfil do usuário, alimentada via AWS Lambda | `userId` (S) / `notificationKey` (`NOTIF#<iso>#<id>`) | `GSI_UnreadByUser` (`userId`, `readStatusCreatedAt`) |

### Variáveis de Ambiente e Estratégia de Fallback Local
Consulte `../.env.example` para a lista completa sem segredos:
- `AWS_REGION`, `VFS_PERSISTENCE_MODE` (`auto` | `dynamodb` | `memory`), `VFS_ALLOW_LOCAL_FALLBACK` (`true` em dev local; `false` em produção), `VFS_DDB_ENDPOINT` (opcional para DynamoDB Local/LocalStack).
- Nomes das 5 tabelas (`VFS_DDB_TABLE_*`), **bucket S3 único** (`VFS_S3_BUCKET`, `VFS_S3_PUBLIC_BASE_URL`, `VFS_S3_ENDPOINT`), Lambdas (`VFS_LAMBDA_INVOKE_REMOTE`, `VFS_LAMBDA_NOTIFICATIONS_FN`, `VFS_LAMBDA_ORDER_LIFECYCLE_FN`, `VFS_INTERNAL_OPS_WEBHOOK_URL`), Bedrock (`VFS_BEDROCK_MODEL_ID`) e EfiPay (`EFIPAY_*`).
- O catálogo (`lib/repositories/catalog-repository.ts`) persiste diretamente na tabela real `vfs-catalog-products` sem dependência de `getMemoryStore`, retornando erro `503` explícito (`VfsPersistenceError`) se a tabela ou credenciais ainda não estiverem provisionadas.

---

## 7. Armazenamento de Arquivos (Bucket Amazon S3 Único)

Todos os arquivos da plataforma são centralizados em **um único bucket S3** (`VFS_S3_BUCKET`, padrão `vfs-castanhas-storage`), gerenciado pelo módulo `lib/aws/s3-storage.ts` e organizado por pastas e sub-pastas:

| Prefixo / Pasta | Uso | Acesso |
| :--- | :--- | :--- |
| **`produtos/imagens/<sku-ou-id>/...`** | Fotos de castanhas, doces, displays PDV e variações | Upload admin (`/api/storage/upload`); leitura pública via CloudFront ou `/api/storage/file` |
| **`pedidos/nfe/<orderId>/...`** | PDF/XML das NF-es emitidas e anexadas ao canal operacional | Restrito a usuários autenticados (URL pré-assinada curta) |
| **`comunidade/midia/<postId>/...`** | Imagens e anexos das postagens da equipe | Upload equipe/admin; leitura pública controlada |
| **`documentos/<subpasta>/...`** | Documentos operacionais e anexos internos | Restrito a usuários autenticados |

### Boas Práticas de Segurança e Operação no DynamoDB e S3
- **Menor privilégio (IAM):** A Lambda de notificações só precisa de escrita em `vfs-user-notifications`; o serviço do chatbot acessa `vfs-users-chatbot-profile` e leitura em `vfs-catalog-products`; o S3 valida prefixos permitidos, MIME types e tamanho máximo antes de gravar ou assinar URLs.
- **Idempotência:** Webhooks da EfiPay e o job de encerramento dos 7 dias devem usar `ConditionExpression` no DynamoDB para evitar transições duplicadas de estado.
