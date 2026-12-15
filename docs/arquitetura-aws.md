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

## 3. IA e Chatbot (Amazon Bedrock + `cajuzinho`)

- **Motor de IA:** **Amazon Bedrock** executando o modelo proprietário **`https://ollama.com/andresinho20049/cajuzinho`**.
- **Papel no produto:** Recepcionista de vendas (triagem B2C/B2B, dúvidas sobre catálogo/conservação/revenda, orientação sobre a loja física em Itanhaém e fechamento de pedido).
- **Memória e perfilamento:** Cada conversa é persistida na tabela de contato/perfil do chatbot vinculada ao `userId`, permitindo construir preferências (frente B2C/B2B, produtos recorrentes, faixa de volume) para ofertas mais adequadas.
- **Contrato de `CardAction`:**
  - O backend do chatbot valida e devolve ações estruturadas (`CardAction`) junto à resposta textual.
  - Operações suportadas: `ADD_ITEMS` e `UPDATE_QUANTITIES` + CTA para redirecionar a `/pedido`.
  - **Regra obrigatória:** O merge no carrinho é sempre **não destrutivo** — itens adicionados manualmente pelo cliente nunca são apagados.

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

As funções **AWS Lambda** orquestram os eventos assíncronos desacoplados da navegação síncrona:

1. **Lambda de Caixa de Notificações do Usuário:**
   - Escreve registros na tabela exclusiva `vfs-user-notifications` vinculada ao perfil do usuário.
   - Eventos cobertos: confirmação de pagamento, NF-e emitida, pedido enviado, lembrete de confirmação de entrega, encerramento da janela de 7 dias e respostas da equipe na comunidade.
2. **Lambda de Notificação Operacional Interna:**
   - Acionada após geração da NF-e (`NFE_ISSUED` → `PREPARING`).
   - Envia notificação ao **canal interno operacional** da VFS Castanhas com o **arquivo/PDF/XML da NF-e em anexo** para separação e despacho.
3. **Lambda de Verificação da Janela de 7 Dias (Scheduler / EventBridge):**
   - Monitora pedidos com status `SHIPPED` cujo prazo `deliveryConfirmDeadlineAt` (envio + 7 dias) expirou sem resposta do cliente.
   - Encerra o questionário, atualiza status para `DELIVERED_AUTO_CONFIRMED`, grava o **apontamento de decurso de prazo** e envia notificação ao cliente.

---

## 6. Modelagem DynamoDB (Tabelas Exclusivas e Independentes)

Por diretriz arquitetural, cada domínio/frente possui **sua própria tabela DynamoDB independente**, facilitando isolamento de permissões IAM, escala dedicada, retenção e evolução sem acoplamento.

| Tabela | Responsabilidade | Chave Primária (`PK` / `SK`) | GSIs Principais | Produtores / Consumidores |
| :--- | :--- | :--- | :--- | :--- |
| **`vfs-users-chatbot-profile`** | Contato, perfil comercial (B2C/B2B), preferências e histórico de conversas do chatbot para personalização de ofertas | `PK = USER#<userId>`<br>`SK = PROFILE` ou `MSG#<timestamp>#<msgId>` | `GSI1`: `segment` + `lastInteractionAt` | API do Chatbot (Bedrock `cajuzinho`), Console Admin (leitura de contexto) |
| **`vfs-user-notifications`** | Caixa de notificações exclusiva vinculada ao perfil do usuário | `PK = USER#<userId>`<br>`SK = NOTIF#<createdAt>#<notifId>` | `GSI1`: `USER#<userId>` + `readStatus#createdAt` | **AWS Lambda** (escrita), Portal `/minha-conta/notificacoes` (leitura/marcar como lida) |
| **`vfs-catalog-products`** | Catálogo de produtos, apresentações B2C (unidade/pote/caixa) e B2B (atacado/displays PDV), preços e status | `PK = PROD#<productId>`<br>`SK = META` ou `VARIANT#<variantId>` | `GSI1`: `slug`<br>`GSI2`: `channel` (`B2C`/`B2B`/`BOTH`) + `active#category` | Console Admin `/admin/produtos` (CRUD), Catálogo público e Chatbot (leitura) |
| **`vfs-orders-deliveries`** | Pedidos, itens, transação EfiPay, metadados/anexo de NF-e, envio, questionário de 7 dias e apontamentos | `PK = ORDER#<orderId>`<br>`SK = META` ou `EVENT#<timestamp>` | `GSI1`: `USER#<userId>` + `createdAt`<br>`GSI2`: `status` + `deliveryConfirmDeadlineAt` | Checkout/EfiPay Webhook, Lambdas (NF-e / 7 dias), Histórico do Cliente e `/admin/pedidos` |
| **`vfs-community-posts`** | Postagens da equipe da VFS Castanhas, novidades, dúvidas e comentários da comunidade | `PK = POST#<postId>`<br>`SK = META` ou `COMMENT#<createdAt>#<commentId>` | `GSI1`: `status` (`PUBLISHED`) + `publishedAt` | Console Admin `/admin/comunidade`, Portal `/comunidade` |

### Boas Práticas de Segurança e Operação no DynamoDB
- **Menor privilégio (IAM):** A Lambda de notificações só precisa de permissão de escrita em `vfs-user-notifications`; o serviço do chatbot acessa `vfs-users-chatbot-profile` e leitura em `vfs-catalog-products`.
- **Idempotência:** Webhooks da EfiPay e o job de encerramento dos 7 dias devem usar `ConditionExpression` no DynamoDB para evitar transições duplicadas de estado.
- **Anexos binários (NF-e / imagens de catálogo):** Armazenar arquivos (PDF/XML da NF-e e mídia de produtos/comunidade) em bucket S3 dedicado, persistindo apenas a referência/chave no item da tabela DynamoDB correspondente.
