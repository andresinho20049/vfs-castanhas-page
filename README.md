# VFS Castanhas — Plataforma Comercial B2C & B2B

Plataforma web e operacional da **VFS Castanhas** construída em **Next.js 16.5.1** (App Router + React 19 + Tailwind CSS 4) sobre **AWS Amplify Gen 3**, com infraestrutura 100% provisionada via **IaC idempotente (AWS CloudFormation)** na região unificada **`us-east-1`**.

- **Produção:** https://vfscastanhas.andresinho20049.com.br
- **Preview (Amplify Gen 3):** https://preview-by2p--vfs-castanhas-page.amplify.app
- **Branch de desenvolvimento:** `dev`

---

## 1. Visão Geral do Produto & Arquitetura

### Frentes Comerciais & Experiência Presencial
- **Varejo (B2C):** Castanhas selecionadas, doces tradicionais e presentes em unidades, potes e caixas para consumidor final e visitantes do litoral.
- **Atacado & Revenda (B2B):** Caixas fechadas, fardos e **displays para PDV** com foco em confiança, padrão de qualidade e **abastecimento contínuo** com NF-e.
- **Espaço Físico em Itanhaém - SP:** Fábrica e atendimento presencial **de frente para o mar**, ao lado de uma **adega parceira com sinuca** — **R. José Plácido de Medeiros, 27 — Jardim Jamaica, Itanhaém - SP (CEP 11754-040)**. Seg a Sex `9h–17h`, Sáb `9h–13h`, Dom fechado.

### Fluxos Principais da Plataforma
1. **Catálogo Dinâmico + Carrinho Não Destrutivo:** Gestão de produtos B2C/B2B no console administrativo (`/console`) com upload de imagens no S3. Ações de **Refazer Pedido** e **`CardAction`** do chatbot somam itens ao carrinho preservando sempre os itens adicionados manualmente.
2. **Checkout EfiPay + NF-e no S3 + Dupla Validação de Entrega (7 dias):**
   - Pagamento via **EfiPay** (Cartão de Crédito, Pix ou Boleto) com webhook assíncrono.
   - Confirmação de pagamento dispara a Lambda de ciclo de vida (`order-lifecycle`), gera/armazena a **NF-e** no bucket S3 único (`pedidos/nfe/<orderId>/...`) e notifica o canal operacional interno + caixa de notificações do cliente.
   - Após confirmação de envio pela VFS Castanhas, abre-se a **janela de 7 dias** para o cliente confirmar recebimento ou apontar divergência; sem manifestação em D+7, uma regra diária do **Amazon EventBridge** encerra o questionário, confirma a entrega automaticamente e grava o apontamento de auditoria.
3. **Chatbot `Cajuzinho` (API Gateway → Lambda → Amazon Bedrock):**
   - Recepcionista de vendas com modelo proprietário (`andresinho20049/cajuzinho`), histórico/perfilamento por usuário no DynamoDB e emissão de blocos **`CardAction`** (`MERGE_PRESERVE_MANUAL`) para fechar o pedido no próprio portal.
4. **Autenticação e RBAC via Amazon Cognito (User Pool existente):**
   - User Pool existente **`us-east-1_XwSvfu9uz`** (NÃO recriado pela IaC), com login e-mail/senha, 2FA (TOTP) e Google OAuth (PKCE), além dos grupos **`Admin`** (acesso total ao `/console`, catálogo, pedidos e notificações) e **`staff_ops`** (operação de pedidos, envios e divergências).

### Diagrama de Arquitetura AWS (`us-east-1`)

```text
                       ┌──────────────────────────────────────────┐
                       │         Cliente (Web / Mobile)           │
                       └────────────────────┬─────────────────────┘
                                            │ HTTPS
                       ┌────────────────────▼─────────────────────┐
                       │   Next.js 16.5.1 (App Router + SSR)      │
                       │       AWS Amplify Gen 3 (.amplify)       │
                       │  Auth: Amazon Cognito (us-east-1_XwSv..) │
                       └──┬──────────┬───────────┬─────────────┬──┘
                          │          │           │             │
        ┌─────────────────▼─┐  ┌─────▼────┐  ┌───▼─────────┐ ┌─▼─────────────────────┐
        │ API Gateway HTTP  │  │  EfiPay  │  │  DynamoDB   │ │      Amazon S3        │
        │  → Lambda Chatbot │  │ Pix/Card │  │ (5 Tabelas  │ │    (Bucket Único)     │
        │  → Amazon Bedrock │  │  Boleto  │  │ Exclusivas) │ │ produtos/imagens/...  │
        │   (cajuzinho)     │  └────┬─────┘  └──────▲──────┘ │ pedidos/nfe/...       │
        └───────────────────┘       │ Webhook       │        │ comunidade/midia/...  │
                                    ▼               │        │ documentos/...        │
                       ┌────────────────────────────┴──┐     └───────────────────────┘
                       │   AWS Lambda + EventBridge    │
                       │ • vfs-order-lifecycle (7d)    │
                       │ • vfs-notifications-worker    │
                       └───────────────────────────────┘
```

### Convenção de Nomenclatura Obrigatória

Todos os recursos seguem o padrão **`$username.$region.$resource-name.$name.$environment`** (com `username=andresinho20049`, `region=us-east-1`, `environment=preview|prod`):

| Serviço | Nome Provisionado (`<env>` = `preview` \| `prod`) | Observação |
| :--- | :--- | :--- |
| **CloudFormation Stack** | `andresinho20049-us-east-1-cfn-vfs-castanhas-<env>` | AWS proíbe pontos em stack names |
| **DynamoDB (Produtos)** | `andresinho20049.us-east-1.ddb.vfs-catalog-products.<env>` | PK `productId` / SK `entityType` + `GSI_Slug`, `GSI_ChannelCategory` |
| **DynamoDB (Pedidos)** | `andresinho20049.us-east-1.ddb.vfs-orders-deliveries.<env>` | PK `orderId` / SK `recordType` + `GSI_UserOrders`, `GSI_StatusDeadline` |
| **DynamoDB (Comunidade)** | `andresinho20049.us-east-1.ddb.vfs-community-posts.<env>` | PK `postId` / SK `itemType` + `GSI_PublishedFeed` |
| **DynamoDB (Chatbot)** | `andresinho20049.us-east-1.ddb.vfs-users-chatbot-profile.<env>` | PK `userId` / SK `recordKey` + `GSI_PreferredFront` |
| **DynamoDB (Notificações)** | `andresinho20049.us-east-1.ddb.vfs-user-notifications.<env>` | PK `userId` / SK `notificationKey` + `GSI_UnreadByUser` |
| **S3 (Bucket Único)** | `andresinho20049.us-east-1.s3.vfs-castanha.<env>` | Suporta override para bucket existente (ex.: `andresinho20049.us-east-1.vfs-castanha.prod`) |
| **API Gateway HTTP** | `andresinho20049.us-east-1.apigw.vfs-chatbot-cajuzinho.<env>` | Rota `POST /chat` integrada à Lambda do Cajuzinho |
| **IAM Runtime Policy** | `andresinho20049.us-east-1.iam.vfs-castanhas-runtime.<env>` | Menor privilégio para a role SSR do Amplify Gen 3 |
| **Lambda (Notificações)** | `andresinho20049-us-east-1-lambda-vfs-notif-worker-<env>` | Tag `CanonicalName`: `andresinho20049.us-east-1.lambda.vfs-notifications-worker.<env>`* |
| **Lambda (Pedidos / 7d)** | `andresinho20049-us-east-1-lambda-vfs-order-lifecycle-<env>` | Tag `CanonicalName`: `andresinho20049.us-east-1.lambda.vfs-order-lifecycle.<env>`* |
| **Lambda (Chatbot)** | `andresinho20049-us-east-1-lambda-vfs-chatbot-cajuzinho-<env>` | Tag `CanonicalName`: `andresinho20049.us-east-1.lambda.vfs-chatbot-cajuzinho.<env>`* |

> \* **Nota AWS Lambda:** A API do AWS Lambda restringe `FunctionName` a `[a-zA-Z0-9-_]` (sem pontos) e no máximo 64 caracteres. Os nomes físicos respeitam essa restrição e o script `sync-amplify-vars.sh` sincroniza automaticamente os valores exatos a partir dos `Outputs` da stack.

---

## 2. Pré-requisitos

Antes de começar, garanta que seu ambiente possui:

- **Node.js `>= 24`** (recomendado LTS 24/26) e **npm**
- **AWS CLI v2 `>= 2.43.0`** com suporte ao subcomando **`aws amplifygen3`** (`aws --version` e `aws amplifygen3 help`)
- **`jq`** instalado no PATH (`sudo apt install -y jq` ou `brew install jq`)
- **`zip` ou `python3`** (usado pelo `scripts/deploy-infra.sh` para empacotar os bundles das Lambdas)
- **Credenciais AWS configuradas** com permissão na conta alvo e região padrão **`us-east-1`** (`aws sts get-caller-identity --region us-east-1`)

---

## 3. Step-by-Step Getting Started (Ambiente Local)

### Passo 1 — Clonar o repositório e instalar dependências

```bash
git clone <URL_DO_REPOSITORIO>
cd vfs-castanhas-page
git checkout dev
npm install
```

### Passo 2 — Configurar `.env.local` a partir do `.env.example`

```bash
cp .env.example .env.local
```

Escolha como rodar localmente:

- **Modo Fallback Local (desenvolvimento rápido sem AWS):**
  - Mantenha `VFS_PERSISTENCE_MODE=auto` (ou `memory`), `VFS_ALLOW_LOCAL_FALLBACK=true`, `VFS_LAMBDA_INVOKE_REMOTE=false` e `VFS_BEDROCK_INVOKE_REMOTE=false`.
  - O chatbot e o fluxo de pedidos operam com fallback seguro local; basta preencher `NEXT_PUBLIC_COGNITO_CLIENT_ID` (ou `NEXT_PUBLIC_COGNITO_APP_CLIENT_ID`) se quiser testar login real no Cognito.
- **Modo AWS Real (DynamoDB, S3, Lambdas e Cognito na `us-east-1`):**
  - Garanta credenciais AWS ativas no shell (`aws configure` ou `AWS_PROFILE`), defina `VFS_PERSISTENCE_MODE=dynamodb`, `VFS_ALLOW_LOCAL_FALLBACK=false` e aponte os nomes das tabelas/bucket da stack `preview` (gerados na Seção 4).
  - O código aceita tanto `NEXT_PUBLIC_COGNITO_CLIENT_ID` quanto `NEXT_PUBLIC_COGNITO_APP_CLIENT_ID` sem conflito.

### Passo 3 — Rodar servidor local, lint e build

```bash
# Servidor de desenvolvimento em http://localhost:3000
npm run dev

# Verificação de lint (ESLint)
npm run lint

# Build de produção Next.js
npm run build
```

---

## 4. Step-by-Step Provisionamento AWS (IaC Idempotente + Cognito)

> **Importante:** O User Pool do Cognito (`us-east-1_XwSvfu9uz`) já existe e **não** é recriado pela stack CloudFormation.

### Passo 1 — Validar e configurar o User Pool Cognito existente

Use o script idempotente [scripts/cognito-setup.sh](./scripts/cognito-setup.sh):

```bash
# 1. Inspecionar User Pool, App Clients, Domínio, Grupos, MFA e IdPs
./scripts/cognito-setup.sh inspect

# 2. Garantir os grupos RBAC (Admin e staff_ops)
./scripts/cognito-setup.sh setup-groups

# 3. Habilitar MFA / 2FA (TOTP)
./scripts/cognito-setup.sh setup-mfa

# 4. Atualizar callbacks OAuth (localhost, preview Amplify e produção)
./scripts/cognito-setup.sh update-app-client

# 5. Vincular usuários aos grupos Admin ou staff_ops
./scripts/cognito-setup.sh add-user gestor@vfscastanhas.com.br Admin
./scripts/cognito-setup.sh add-user operacao@vfscastanhas.com.br staff_ops
```

*(Opcional: para habilitar login com Google, consulte [docs/cognito-setup.md](./docs/cognito-setup.md) e rode `./scripts/cognito-setup.sh setup-google`.)*

### Passo 2 — Provisionar a stack IaC na `us-east-1` (`preview` e `prod`)

O template [infra/cloudformation/vfs-castanhas-stack.yaml](./infra/cloudformation/vfs-castanhas-stack.yaml) e o orquestrador [scripts/deploy-infra.sh](./scripts/deploy-infra.sh) são **100% idempotentes** (`aws cloudformation deploy --no-fail-on-empty-changeset`) e também empacotam/publicam automaticamente as 3 funções Lambda TypeScript:

```bash
# Validação seca (dry-run) antes de aplicar
./scripts/deploy-infra.sh --env preview --dry-run

# Provisionar / atualizar ambiente PREVIEW
./scripts/deploy-infra.sh --env preview

# Provisionar / atualizar ambiente PRODUÇÃO (criando bucket padrão s3.vfs-castanha.prod)
./scripts/deploy-infra.sh --env prod

# OU em PRODUÇÃO reaproveitando o bucket S3 já existente sem conflito:
./scripts/deploy-infra.sh \
  --env prod \
  --existing-s3-bucket andresinho20049.us-east-1.vfs-castanha.prod
```

### Passo 3 — Anexar a IAM Managed Policy gerada à role SSR do Amplify Gen 3

Ao final do `deploy-infra.sh`, copie o output **`RuntimeIamPolicyArn`** (`andresinho20049.us-east-1.iam.vfs-castanhas-runtime.<env>`) e anexe-o à execution role SSR do seu app no AWS Amplify Gen 3:

```bash
# Descubra o ARN/nome da role SSR do app Amplify Gen 3 (se necessário)
aws amplifygen3 app get --region us-east-1

# Anexe a policy de menor privilégio (DynamoDB 5 tabelas, S3 4 pastas, 3 Lambdas, Bedrock e leitura Cognito)
aws iam attach-role-policy \
  --role-name <AMPLIFY_GEN3_SSR_ROLE_NAME> \
  --policy-arn arn:aws:iam::<ACCOUNT_ID>:policy/andresinho20049.us-east-1.iam.vfs-castanhas-runtime.preview
```

Repita com o sufixo `.prod` para a role de produção (se distinta).

---

## 5. Step-by-Step Deploy no AWS Amplify Gen 3

A configuração do Amplify Gen 3 fica em [amplify.jsonc](./amplify.jsonc) com os ambientes `preview` e `production`.

### Passo 1 — Sincronizar variáveis e segredos com `aws amplifygen3 var set`

O script [scripts/sync-amplify-vars.sh](./scripts/sync-amplify-vars.sh) lê automaticamente todos os `Outputs` da stack CloudFormation e aplica todas as variáveis não sensíveis no ambiente alvo do Amplify Gen 3:

```bash
# Visualizar o plano sem alterar o Amplify (dry-run)
./scripts/sync-amplify-vars.sh --env preview --dry-run

# Sincronizar ambiente PREVIEW
./scripts/sync-amplify-vars.sh --env preview

# Sincronizar ambiente PRODUCTION (com prompt seguro para segredos)
./scripts/sync-amplify-vars.sh --env production --prompt-secrets
```

Se preferir cadastrar os **segredos externos** manualmente (sem deixá-los no histórico do shell, pois `--secret` lê de prompt oculto):

```bash
aws amplifygen3 var set EFIPAY_CLIENT_ID --secret --env preview --region us-east-1
aws amplifygen3 var set EFIPAY_CLIENT_SECRET --secret --env preview --region us-east-1
aws amplifygen3 var set EFIPAY_PIX_KEY --secret --env preview --region us-east-1
aws amplifygen3 var set EFIPAY_WEBHOOK_SECRET --secret --env preview --region us-east-1
aws amplifygen3 var set VFS_BEDROCK_MODEL_ARN --secret --env preview --region us-east-1
```

*(Para produção, troque `--env preview` por `--env production`.)*

### Passo 2 — Deploy em Preview e Promoção para Produção

```bash
# Deploy no ambiente preview (padrão do Amplify Gen 3)
aws amplifygen3 deploy

# Promoção / Deploy no ambiente de produção
aws amplifygen3 deploy --env production
```

### Passo 3 — Checklist Rápido de Validação Pós-Deploy

- [ ] **Login Cognito (2FA / Google):** Acesse `/login`, autentique com e-mail/senha + código TOTP (ou Google OAuth) e confirme o redirecionamento sem erro `cognito_not_configured`.
- [ ] **RBAC no `/console` (`Admin` vs `staff_ops`):**
  - Usuário no grupo `Admin` acessa todas as abas do `/console` (incluindo criação/edição/upload S3 de produtos).
  - Usuário no grupo `staff_ops` acessa gestão operacional de pedidos/envios/divergências sem permissão de mutação administrativa exclusiva de `Admin`.
  - Cliente comum sem grupo é bloqueado no `/console`.
- [ ] **Catálogo B2C e B2B:** Alterne entre as frentes B2C e B2B em `/catalogo`, valide listagem real do DynamoDB e carregamento de imagens via S3.
- [ ] **Chatbot `Cajuzinho` + `CardAction`:** Envie uma mensagem no chat, verifique a resposta via API Gateway (`POST /chat`), clique no CTA do `CardAction` e confirme que os itens sugeridos foram **somados** ao carrinho preservando itens manuais.
- [ ] **Checkout EfiPay + Ciclo de Vida:** Crie um pedido em `/checkout`, valide geração de cobrança EfiPay (Pix/Cartão/Boleto), emissão/gravação da NF-e em `pedidos/nfe/` no S3 e atualização do histórico em `/pedidos` e `/notificacoes`.

---

## Documentação Adicional

- [docs/arquitetura-aws.md](./docs/arquitetura-aws.md) — Modelagem DynamoDB, S3, Bedrock, Lambdas e API Gateway
- [docs/cognito-setup.md](./docs/cognito-setup.md) — Guia detalhado de configuração do Amazon Cognito (MFA, Google OAuth e grupos)
- [docs/negocio-e-frentes.md](./docs/negocio-e-frentes.md) — Regras de negócio B2C/B2B, Itanhaém e dupla validação de 7 dias
- [docs/rotas-e-permissoes.md](./docs/rotas-e-permissoes.md) — Mapa de rotas públicas, autenticadas e administrativas

