# Configuração do Amazon Cognito — VFS Castanhas

Guia técnico de integração do portal **VFS Castanhas** (Next.js 16.5.1 + AWS Amplify Gen 3) ao **Amazon Cognito User Pool já existente**, sem recriar o pool.

---

## 1. Identificação do User Pool Existente

| Propriedade | Valor |
| :--- | :--- |
| **User Pool Name** | `vfscastanhaslandingpf36c0dfe_userpool_f36c0dfe-dev` |
| **User Pool ID** | `us-east-1_XwSvfu9uz` |
| **Região do Cognito** | `us-east-1` |
| **ARN** | `arn:aws:cognito-idp:us-east-1:039287066861:userpool/us-east-1_XwSvfu9uz` |

> **Atenção à região (Cross-Region):** O User Pool está provisionado em **`us-east-1`**, enquanto os demais serviços da plataforma (DynamoDB, S3, Bedrock e Lambda) usam `AWS_REGION=us-east-1`. Sempre informe `--region us-east-1` nos comandos AWS CLI do Cognito e mantenha a variável dedicada `NEXT_PUBLIC_COGNITO_REGION=us-east-1`.

---

## 2. Mapeamento de Grupos Cognito ↔ Perfis RBAC do Portal

No Amazon Cognito, **menor número de `Precedence` = maior prioridade**. O grupo `Admin` já existe e deve manter precedência mais alta (menor número) que `staff_ops`.

| Grupo no Cognito | Precedência recomendada | Role na aplicação (`lib/auth/session.ts`) | Escopo de acesso (`docs/rotas-e-permissoes.md`) |
| :--- | :---: | :--- | :--- |
| **`Admin`** *(já existente)* | `1` (ou valor atual `< 10`) | `admin` | Acesso total ao `/console` (catálogo/produtos, preços B2C/B2B, pedidos, comunidade e usuários) |
| **`staff_ops`** *(criar)* | `10` (sempre maior que `Admin`) | `staff_ops` | Operação no `/console` (gestão de pedidos, confirmação de envio / janela de 7 dias, divergências e comunidade) |
| *(sem grupo administrativo)* | — | `customer_b2c` / `customer_b2b` | Área autenticada do cliente (`/checkout`, `/pedidos`, `/notificacoes`) |

> Os grupos do usuário são entregues no JWT (ID Token e Access Token) na claim `cognito:groups` (ex.: `["Admin"]` ou `["staff_ops"]`).

---

## 3. Automação Segura e Idempotente via Script (`scripts/cognito-setup.sh`)

O repositório inclui o script idempotente [`scripts/cognito-setup.sh`](../scripts/cognito-setup.sh) (requer **AWS CLI v2** e **`jq`**). Todos os comandos de escrita suportam `--dry-run` para revisão prévia antes de aplicar.

### 3.1 Pré-requisitos
```bash
aws sts get-caller-identity   # Confirme a conta 039287066861 e permissões cognito-idp:*
chmod +x scripts/cognito-setup.sh
```

### 3.2 Inspecionar o estado atual do User Pool
Lista detalhes do User Pool, MFA, domínio OAuth, grupos (`Admin`/`staff_ops`), Identity Providers e App Clients:
```bash
./scripts/cognito-setup.sh inspect
```

### 3.3 Criar/atualizar o grupo `staff_ops` e gerenciar usuários
```bash
# 1. Simular e depois criar/atualizar o grupo staff_ops (com precedência > Admin)
./scripts/cognito-setup.sh setup-groups --dry-run
./scripts/cognito-setup.sh setup-groups

# 2. Associar usuários de exemplo aos grupos Admin e staff_ops (idempotente)
./scripts/cognito-setup.sh add-user "gestor@vfscastanhas.com.br" Admin
./scripts/cognito-setup.sh add-user "operacao@vfscastanhas.com.br" staff_ops

# 3. Listar membros de cada grupo
./scripts/cognito-setup.sh list-group-users Admin
./scripts/cognito-setup.sh list-group-users staff_ops

# 4. Remover um usuário de um grupo (idempotente)
./scripts/cognito-setup.sh remove-user "operacao@vfscastanhas.com.br" staff_ops
```

### 3.4 Configurar 2FA (MFA por TOTP e/ou E-mail)
```bash
# Modo recomendado na implantação: OPTIONAL + TOTP (compatível com todos os tiers do Cognito)
COGNITO_MFA_MODE=OPTIONAL ./scripts/cognito-setup.sh setup-mfa --dry-run
COGNITO_MFA_MODE=OPTIONAL ./scripts/cognito-setup.sh setup-mfa

# Para habilitar também EMAIL_OTP (exige User Pool Tier Essentials/Plus + Amazon SES DEVELOPER):
COGNITO_MFA_MODE=OPTIONAL COGNITO_ENABLE_EMAIL_MFA=true ./scripts/cognito-setup.sh setup-mfa
```

### 3.5 Configurar Domínio OAuth, Provider Google e App Client
```bash
# 1. (Somente se o `inspect` indicar que não existe domínio OAuth)
./scripts/cognito-setup.sh setup-domain vfs-castanhas-auth

# 2. Criar/atualizar o Identity Provider Google (sem gravar segredos em disco ou histórico)
read -r -p "Google Client ID: " GOOGLE_CLIENT_ID
read -r -s -p "Google Client Secret: " GOOGLE_CLIENT_SECRET; echo
export GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET

./scripts/cognito-setup.sh setup-google --dry-run
./scripts/cognito-setup.sh setup-google
unset GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET

# 3. Atualizar App Client preservando configurações atuais + Google + Callback/Logout URLs
#    (se houver mais de 1 App Client, informe COGNITO_APP_CLIENT_ID=<id>)
PROD_APP_URL="https://vfscastanhas.andresinho20049.com.br" \
  ./scripts/cognito-setup.sh update-app-client --dry-run

PROD_APP_URL="https://vfscastanhas.andresinho20049.com.br" \
  ./scripts/cognito-setup.sh update-app-client
```

---

## 4. Referência Direta de Comandos AWS CLI

Caso prefira executar comandos avulsos sem o script:

### 4.1 Inspeção
```bash
aws cognito-idp describe-user-pool \
  --user-pool-id us-east-1_XwSvfu9uz --region us-east-1

aws cognito-idp get-user-pool-mfa-config \
  --user-pool-id us-east-1_XwSvfu9uz --region us-east-1

aws cognito-idp list-user-pool-clients \
  --user-pool-id us-east-1_XwSvfu9uz --region us-east-1

aws cognito-idp list-groups \
  --user-pool-id us-east-1_XwSvfu9uz --region us-east-1

aws cognito-idp get-group \
  --user-pool-id us-east-1_XwSvfu9uz --group-name Admin --region us-east-1

aws cognito-idp list-identity-providers \
  --user-pool-id us-east-1_XwSvfu9uz --region us-east-1
```

### 4.2 Criação do grupo `staff_ops` e associação de usuários
```bash
aws cognito-idp create-group \
  --user-pool-id us-east-1_XwSvfu9uz \
  --group-name staff_ops \
  --description "Equipe operacional VFS Castanhas (pedidos, envios, divergências e comunidade)" \
  --precedence 10 \
  --region us-east-1

# Adicionar usuário ao grupo
aws cognito-idp admin-add-user-to-group \
  --user-pool-id us-east-1_XwSvfu9uz \
  --username "<USERNAME_OU_SUB>" \
  --group-name staff_ops \
  --region us-east-1

# Remover usuário do grupo
aws cognito-idp admin-remove-user-from-group \
  --user-pool-id us-east-1_XwSvfu9uz \
  --username "<USERNAME_OU_SUB>" \
  --group-name staff_ops \
  --region us-east-1
```

### 4.3 Habilitar MFA (TOTP e EMAIL_OTP)
```bash
# TOTP (Authenticator App)
aws cognito-idp set-user-pool-mfa-config \
  --user-pool-id us-east-1_XwSvfu9uz \
  --mfa-configuration OPTIONAL \
  --software-token-mfa-configuration Enabled=true \
  --region us-east-1

# TOTP + E-mail OTP (requer User Pool Essentials/Plus + Amazon SES DEVELOPER)
aws cognito-idp set-user-pool-mfa-config \
  --user-pool-id us-east-1_XwSvfu9uz \
  --mfa-configuration OPTIONAL \
  --software-token-mfa-configuration Enabled=true \
  --email-mfa-configuration 'Subject="VFS Castanhas — Código de verificação 2FA",Message="Seu código de verificação VFS Castanhas é {####}."' \
  --region us-east-1
```

---

## 5. Passo a Passo no Google Cloud Console

1. Acesse **Google Cloud Console** → **APIs & Services** → **OAuth consent screen** (ou **Google Auth Platform → Branding / Audience**):
   - **User Type:** `External` (clientes B2C/B2B e equipe VFS Castanhas).
   - **App name:** `VFS Castanhas`.
   - **User support email / Developer contact:** e-mail oficial da equipe VFS Castanhas.
   - **Authorized domains:**
     - `amazoncognito.com`
     - `amplify.app`
     - domínio de produção (ex.: `andresinho20049.com.br` e/ou `vfscastanhas.com.br`).
   - **Scopes:** `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
   - Publique o app para **Production** quando estiver pronto para clientes externos (em modo *Testing*, apenas contas de teste cadastradas conseguem logar).

2. Acesse **APIs & Services** → **Credentials** → **Create Credentials** → **OAuth client ID**:
   - **Application type:** `Web application`.
   - **Name:** `VFS Castanhas — Cognito (us-east-1)`.
   - **Authorized JavaScript origins:**
     - `http://localhost:3000`
     - `https://preview-by2p--vfs-castanhas-page.amplify.app`
     - `https://vfscastanhas.andresinho20049.com.br` *(e domínio customizado de produção, se aplicável)*
     - `https://<SEU_DOMINIO_COGNITO>.auth.us-east-1.amazoncognito.com`
   - **Authorized redirect URIs** *(crítico — deve apontar para o domínio do Cognito, não para o Next.js diretamente)*:
     - `https://<SEU_DOMINIO_COGNITO>.auth.us-east-1.amazoncognito.com/oauth2/idpresponse`

3. Copie o **Client ID** e o **Client Secret** gerados e armazene-os apenas no **Amazon Cognito** (ou AWS Secrets Manager) — **nunca** commite no repositório.

---

## 6. Passo a Passo no Console AWS Cognito

Verifique cada seção no User Pool **`us-east-1_XwSvfu9uz`** (`us-east-1`):

1. **Branding → Domain (Domínio OAuth):**
   - Confirme que existe um domínio Cognito ativo (`https://<prefixo>.auth.us-east-1.amazoncognito.com`) ou domínio customizado.
   - É esse domínio que recebe o callback `/oauth2/idpresponse` do Google.

2. **Authentication → Sign-in / MFA (2FA):**
   - **Sign-in options:** `Email` habilitado.
   - **MFA enforcement:** `Optional` (recomendado na adoção gradual) ou `Required` (obrigatório para logins nativos com e-mail/senha; usuários federados via Google autenticam o 2FA diretamente na conta Google).
   - **MFA methods:**
     - **Authenticator apps (TOTP):** **Enabled** (recomendado como fator principal por não depender de envio de e-mail e funcionar em todos os tiers).
     - **Email message (EMAIL_OTP):** **Enabled** somente após configurar **Amazon SES** em **Messaging → Email** (`Send email with Amazon SES` / `DEVELOPER`) com identidade verificada em `us-east-1` e confirmar que o User Pool está no tier **Essentials** ou **Plus**.

3. **Authentication → Social and external providers → Google:**
   - **Client ID** e **Client Secret** preenchidos com as credenciais do Google Cloud Console.
   - **Authorized scopes:** `openid email profile`.
   - **Attribute mapping:**
     - `email` → `email`
     - `email_verified` → `email_verified`
     - `name` → `name`
     - `picture` → `picture`
     - `username` → `sub` (padrão Cognito)

4. **User management → Groups:**
   - `Admin` — já existente, precedência `1` (maior prioridade).
   - `staff_ops` — criado com precedência `10` (prioridade operacional abaixo de `Admin`).

5. **Applications → App clients → `<App Client do Portal>` → Login pages:**
   - **Identity providers:** `Cognito user pool` e `Google`.
   - **OAuth 2.0 grant types:** **somente** `Authorization code grant` (com PKCE no cliente — nunca habilite `Implicit grant`).
   - **OpenID Connect scopes:** `openid`, `email`, `profile`.
   - **Allowed callback URLs:**
     - `http://localhost:3000/api/auth/callback/cognito`
     - `http://localhost:3000/login`
     - `https://preview-by2p--vfs-castanhas-page.amplify.app/api/auth/callback/cognito`
     - `https://preview-by2p--vfs-castanhas-page.amplify.app/login`
     - `https://vfscastanhas.andresinho20049.com.br/api/auth/callback/cognito`
     - `https://vfscastanhas.andresinho20049.com.br/login`
   - **Allowed sign-out URLs:**
     - `http://localhost:3000`
     - `http://localhost:3000/login`
     - `https://preview-by2p--vfs-castanhas-page.amplify.app`
     - `https://preview-by2p--vfs-castanhas-page.amplify.app/login`
     - `https://vfscastanhas.andresinho20049.com.br`
     - `https://vfscastanhas.andresinho20049.com.br/login`
   - **Security:** `Prevent user existence errors = ENABLED` e `Token revocation = ENABLED`.

> **Importante sobre contas duplicadas (E-mail + Google):** Se um usuário já criou conta por e-mail/senha e depois fizer login com Google usando o mesmo e-mail, o Cognito cria um usuário federado separado (`Google_<sub_id>`) a menos que seja configurado o vínculo (`AdminLinkProviderForUser` em um trigger *Pre Sign-Up* Lambda). Planeje esse trigger caso queira unificação automática de perfis B2C/B2B e de grupos `Admin`/`staff_ops`.

---

## 7. Variáveis de Ambiente Necessárias (Sem Segredos)

Adicione as variáveis abaixo ao `.env.local` (desenvolvimento) e nas **Environment Variables** do AWS Amplify Gen 3 (`preview` e `production`). Consulte também [`.env.example`](../.env.example).

| Variável | Visibilidade | Exemplo / Descrição |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_COGNITO_REGION` | Pública | `us-east-1` |
| `NEXT_PUBLIC_COGNITO_USER_POOL_ID` | Pública | `us-east-1_XwSvfu9uz` |
| `NEXT_PUBLIC_COGNITO_CLIENT_ID` | Pública | `<ID do App Client do User Pool>` |
| `NEXT_PUBLIC_COGNITO_DOMAIN` | Pública | `<prefixo>.auth.us-east-1.amazoncognito.com` *(sem `https://`)* |
| `NEXT_PUBLIC_COGNITO_REDIRECT_SIGN_IN` | Pública | Local: `http://localhost:3000/api/auth/callback/cognito`<br>Preview: `https://preview-by2p--vfs-castanhas-page.amplify.app/api/auth/callback/cognito`<br>Prod: `https://vfscastanhas.andresinho20049.com.br/api/auth/callback/cognito` |
| `NEXT_PUBLIC_COGNITO_REDIRECT_SIGN_OUT` | Pública | Local: `http://localhost:3000`<br>Preview: `https://preview-by2p--vfs-castanhas-page.amplify.app`<br>Prod: `https://vfscastanhas.andresinho20049.com.br` |
| `COGNITO_CLIENT_SECRET` | **Server-only** *(opcional)* | Preencher **somente** se o App Client tiver `ClientSecret` habilitado (para SPA/PKCE público, manter vazio). |
| `COGNITO_ADMIN_GROUP` | Server-only | `Admin` |
| `COGNITO_STAFF_OPS_GROUP` | Server-only | `staff_ops` |

> **Segurança:** `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` **não** precisam ficar nas variáveis de ambiente do Next.js/Amplify — eles ficam armazenados exclusivamente dentro do Identity Provider **Google** no Amazon Cognito.

---

## 8. Checklist de Validação Pós-Configuração

- [ ] `./scripts/cognito-setup.sh inspect` confirma `UserPoolId = us-east-1_XwSvfu9uz` e domínio OAuth ativo.
- [ ] Grupos `Admin` (precedência menor) e `staff_ops` (precedência `10`) existem e possuem os usuários esperados.
- [ ] MFA habilitado (`OPTIONAL` ou `ON`) com TOTP (e `EMAIL_OTP` caso SES esteja ativo).
- [ ] Identity Provider `Google` ativo com escopos `openid email profile` e mapeamento de `email`, `name` e `picture`.
- [ ] App Client com `AllowedOAuthFlows = ["code"]`, `SupportedIdentityProviders = ["COGNITO", "Google"]` e URLs de callback/logout para `localhost:3000`, `preview-by2p--vfs-castanhas-page.amplify.app` e produção.
- [ ] Teste de login via Google redireciona para o Hosted UI/Google, retorna com `?code=...` e emite ID Token contendo `email`, `name`, `picture` e `cognito:groups`.
