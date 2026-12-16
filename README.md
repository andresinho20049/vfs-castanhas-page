# VFS Castanhas — Plataforma Comercial B2C & B2B (`vfs-castanhas-page`)

Plataforma web, operacional e de atendimento inteligente da **VFS Castanhas**, construída em **Next.js (App Router + React + Tailwind CSS)** sobre **AWS Amplify Gen 3**, com infraestrutura declarativa e idempotente via **Infrastructure as Code (IaC)** na **AWS**.

> **Status do Projeto:** **MVP em evolução contínua**, já com **maturidade arquitetural e autenticidade de domínio**, construído sobre um caso real de negócio e estruturado como estudo prático de **AI Business Strategy** e engenharia **IA-First**.


## 1. Sobre a VFS Castanhas: Operação Real, Valor de Negócio e Potencial de Expansão

A **VFS Castanhas** é uma empresa real, com operação consolidada e identidade artesanal no segmento de castanhas selecionadas, doces tradicionais e displays para ponto de venda (PDV). Sua atuação nasce do relacionamento próximo com o comércio local — abrangendo **adegas, supermercados, quiosques, hortifrútis e açougues** — com forte capilaridade em **Itanhaém (SP)** e expansão acelerada pelo **Litoral Norte** e por polos regionais como **Sorocaba (SP)**.

### Valor de Negócio e Frentes de Atuação
A plataforma foi desenhada para unificar controle operacional e experiência comercial sem perder a proximidade comunitária da marca:

* **Frente Varejo (B2C):** Jornada direta e acessível para consumidores finais e visitantes comprarem unidades, potes e caixas com agilidade.
* **Frente Atacado & Revenda (B2B):** Fluxo estruturado para lojistas e pontos de venda parceiros focados em reposição contínua, volumes fechados, displays de PDV, emissão de **NF-e** e rastreabilidade ponta a ponta.
* **Comunidade & Presença Física:** Espaço vivo que conecta o digital à fábrica/loja física de frente para o mar em **Itanhaém (SP)** (ao lado de adega parceira com sinuca), fortalecendo a comunidade local e a confiança de quem compra ou revende.

### Potencial de Crescimento
* **Capilaridade regional comprovada:** Base comercial já ativa no comércio local de Itanhaém, servindo como laboratório real de demanda, giro de estoque e logística de reposição.
* **Escala repetível por praça:** Padronização de catálogo B2C/B2B, displays PDV e fluxos de pedido/NF-e preparados para replicar o modelo em novas cidades do Litoral Paulista e interior paulista (como Sorocaba).
* **Automação de atendimento e pós-venda:** Redução de atrito operacional na triagem B2C/B2B, montagem de pedidos assistida, notificações assíncronas e janela de confirmação de entrega de 7 dias.


## 2. Concepção: Case de Estudo em `AI Business Strategy` & Engenharia IA-First

Este repositório nasceu como um **case de estudo prático** para o tema **`AI Business Strategy`**, reunindo ideias, artigos e tendências de mercado aplicados a uma **empresa e operação reais**. O objetivo foi validar na prática como alinhar estratégia de negócio, arquitetura serverless e uso pragmático de Inteligência Artificial.

### Origem, Inicialização e Evolução do Projeto
* **Escolha da Stack & Controle de Renderização:** A arquitetura começou com o deploy na **AWS** em mente para operar com recursos *serverless* e manter controle granular sobre **SSR**, **CSR** e **SSG** no portal.
* **Bootstrap Oficial:** O projeto foi inicializado seguindo a documentação oficial de **AWS Amplify + Next.js** (`https://docs.aws.amazon.com/amplify/latest/userguide/getting-started-next.html`).
* **Padrões e Sequência de 4 Prompts:** Após o commit inicial, foram estabelecidos os primeiros padrões arquiteturais e conduzida uma estrutura de **4 prompts sequenciais** alimentando `CONTEXT.md` e a documentação do projeto até alcançar a primeira versão consolidada no commit **`0efae18d456ea0b114509591100ad93bec61b3db`*.
* **Engenharia Híbrida (Humano + IA):** O projeto não foi conduzido como "100% prompt engineering". Processos menores e ajustes pontuais foram geridos diretamente no código, enquanto a IA foi delegada de forma direcionada para **análise, testes, refatorações e desenvolvimentos de maior escala**, preservando clareza, previsibilidade e autenticidade do produto.

### IA-First Aplicada ao Negócio
* **Recepcionista Comercial `Cajuzinho` (Amazon Bedrock):** Realiza triagem entre B2C e B2B, responde dúvidas sobre mix, revenda e logística, divulga a presença em Itanhaém, persiste histórico/perfil por cliente e apoia o fechamento de pedidos.
* **Workflows Determinísticos + Agentes Delimitados:**
  * **Agente de Vendas (`Cajuzinho`):** Emite ações estruturadas (`CardAction`) para somar/ajustar quantidades no carrinho **sem sobrescrever ou apagar** itens adicionados manualmente pelo usuário.
  * **Worker de Ciclo de Vida de Pedidos & NF-e:** Coordena validação de pagamento, NF-e, notificação operacional interna e janela de dupla validação de entrega de **7 dias** com encerramento automático auditado.
  * **Worker de Notificações:** Atualiza de forma assíncrona a caixa de notificações de cada cliente ou parceiro.

## 3. Arquitetura & Convenção de Recursos (MVP com Maturidade)

Por ser um **MVP em evolução**, alguns fluxos e integrações seguem em refinamento incremental, mas a base já conta com **segregação de domínios, convenção de nomes IaC, RBAC, persistência em tabelas dedicadas e automação via scripts**.

### Visão Geral da Stack
* **Frontend & SSR:** Next.js (App Router, React, Tailwind CSS) no **AWS Amplify Gen 3** (`amplify.jsonc`), combinando SSR, CSR e SSG conforme a necessidade de cada rota.
* **Autenticação & RBAC:** **Amazon Cognito** com login por e-mail/senha, **2FA (MFA)**, federação social e grupos (`Admin` e `staff_ops`).
* **Persistência (Amazon DynamoDB):** Cinco tabelas por domínio operacional (`vfs-catalog-products`, `vfs-orders-deliveries`, `vfs-community-posts`, `vfs-users-chatbot-profile` e `vfs-user-notifications`).
* **Armazenamento (Amazon S3):** Bucket único particionado por prefixos lógicos (`produtos/imagens/`, `pedidos/nfe/`, `comunidade/midia/`, `documentos/`) com bloqueio de acesso público e acesso controlado.
* **Compute, Eventos & IA:** **AWS Lambda**, **Amazon EventBridge**, **Amazon API Gateway** e **Amazon Bedrock**, além de gateway de pagamentos (**Cartão de Crédito, Pix e Boleto**) com validação de webhooks.

### Convenção de Nomenclatura (IaC)
Todos os recursos seguem o padrão parametrizado por ambiente (`preview` e `prod`):

```text
<prefixo>.<regiao>.<servico>.<recurso>.<ambiente>

```

* **Tabelas DynamoDB:** `<prefixo>.<regiao>.ddb.vfs-catalog-products.<ambiente>`, `vfs-orders-deliveries`, `vfs-community-posts`, `vfs-users-chatbot-profile` e `vfs-user-notifications`.


* **Bucket S3 Único:** `<prefixo>.<regiao>.s3.vfs-castanha.<ambiente>` (com suporte a reaproveitamento de bucket existente).


* **API Gateway & IAM:** `<prefixo>.<regiao>.apigw.vfs-chatbot-cajuzinho.<ambiente>` e `<prefixo>.<regiao>.iam.vfs-castanhas-runtime.<ambiente>`.


* **Funções Lambda:** `<prefixo>-<regiao>-lambda-vfs-notif-worker-<ambiente>`, `vfs-order-lifecycle` e `vfs-chatbot-cajuzinho`.



## 4. Pré-requisitos

* **Node.js `>= 24**` e **npm**


* **AWS CLI v2 `>= 2.43.0**` com suporte a `aws amplifygen3`


* **`jq`**, **`curl`** e **`zip`** (ou **`python3`**) no `PATH`


* **Credenciais AWS configuradas** na sessão do terminal para CloudFormation, IAM, DynamoDB, S3, Lambda, API Gateway, Bedrock, Cognito e Amplify Gen 3.

## 5. Step-by-Step Getting Started (CLI `cajuzinho`)
Todo o fluxo de desenvolvimento local, provisionamento, sincronização de variáveis, carga de dados e deploy é centralizado na CLI **`cajuzinho`**, carregada no shell via `source ./cajuzinho.sh`.

### Base: Carregando e inspecionando a CLI `cajuzinho`

Carregue o script na sessão atual do shell para habilitar os comandos `cajuzinho`, consulte a ajuda e inspecione o status inicial do ambiente:

```bash
source ./cajuzinho.sh
cajuzinho -h
cajuzinho status
````

- **`cajuzinho <subcomando>`**: orquestra `infra`, `seed`, `cognito`, `vars`, `deploy`, `dev`, `build` e `status`.
    
- **`chat -m "<mensagem>"`** (ou `cajuzinho chat -m "<mensagem>"`): valida a URL do endpoint de chat antes de enviar o `POST`; se não encontrada ou validada, exibe o guia com os passos necessários em vez de disparar a requisição.
    

> **Regra de ouro ao seguir o passo a passo:** sempre utilize os valores exibidos no **output dos comandos anteriores** (como os **Próximos Passos** exibidos ao final de `cajuzinho infra` e `cajuzinho vars`, além das saídas de `cajuzinho cognito inspect` e `cajuzinho status`), em vez de chutar nomes de roles ou ARNs manualmente.

### 1. Preparação inicial (1x)

Clone o repositório, instale as dependências e crie o arquivo `.env.local` a partir do `.env.example`:

```shell
git clone https://github.com/andresinho20049/vfs-castanhas-page
cd vfs-castanhas-page
npm install
cp .env.example .env.local
```

- **Modo Sandbox / Fallback Local:** mantenha `VFS_PERSISTENCE_MODE=auto`, `VFS_ALLOW_LOCAL_FALLBACK=true`, `VFS_LAMBDA_INVOKE_REMOTE=false` e `VFS_BEDROCK_INVOKE_REMOTE=false`.
    
- **Modo Conectado à AWS (`preview`):** configure as credenciais AWS, preencha os recursos de `preview` e ajuste `VFS_PERSISTENCE_MODE=dynamodb` e `VFS_ALLOW_LOCAL_FALLBACK=false`.
    

#### Subir servidor e validar build via CLI

```shell
source ./cajuzinho.sh
cajuzinho dev
```

Para rodar lint e build localmente:

```shell
cajuzinho build
```

#### Inspecionar e configurar o Cognito (RBAC, MFA e App Client)
```shell
source ./cajuzinho.sh

# Seu COGNITO users_pool deve ser provisionado antes
export COGNITO_USER_POOL_ID="your-user-pool" 

cajuzinho cognito inspect
cajuzinho cognito setup-groups
cajuzinho cognito setup-mfa
cajuzinho cognito update-app-client

# Execute os comandos abaixo caso deseja adicionar users
# cajuzinho cognito add-user "<USUARIO_ADMIN>" Admin
# cajuzinho cognito add-user "<USUARIO_OPERACAO>" staff_ops
```

Use os dados retornados por `cajuzinho cognito inspect` e pelos **Próximos Passos** do comando como referência para os próximos passos.

  

### 2. Provisionar stack IaC (`preview`)
<details> 
<summary>
:eyes: Exibir
</summary>
<content>

  Simule com `--dry-run` e execute o provisionamento da stack CloudFormation + Lambdas:

  ```shell
  cajuzinho infra --env preview --username "your-username" --dry-run
  cajuzinho infra --env preview --username "your-username"
  ```

  Ao final, o script exibe os **Próximos Passos** com os valores resolvidos do ambiente (incluindo `RuntimeIamPolicyArn`, `ChatbotApiGatewayUrl` e comandos prontos).

    

  #### Sincronizar variáveis e segredos no Amplify Gen 3 (`preview`)
  ```shell
  cajuzinho vars --env preview --username "your-username" --region "us-east-1" --prompt-secrets
  ```

  Ao concluir, o script também imprime os **Próximos Passos** com os valores atualizados do ambiente (`COGNITO_POOL_ID`, role SSR detectada, `RuntimeIamPolicyArn`, `APP_BASE_URL` e `ChatbotApiGatewayUrl`).

    

  #### Vincular a Policy IAM à Role SSR do Amplify Gen 3 (seguindo o output anterior)

  Use exatamente o **ARN da policy** (`RuntimeIamPolicyArn` retornado no passo 2/3) e o **nome da role SSR** (`RoleName` exibido no output/próximos passos do passo 3 ou consultado na sua conta IAM):

  ```shell
  aws iam attach-role-policy \
    --role-name "<ROLE_SSR_DO_OUTPUT_ANTERIOR>" \
    --policy-arn "<RUNTIME_IAM_POLICY_ARN_DO_OUTPUT_ANTERIOR>" \
    --region "us-east-1"
  ```

  #### Popular / gerenciar dados de referência no `preview` (Opcional)
  ```shell
  # Execute esse comando se desejar popular a base de preview com initial data
  cajuzinho seed include --env preview
  # Outros comandos disponíveis:
  # cajuzinho seed clean --env preview
  # cajuzinho seed reset --env preview
  ```

  #### Publicar no Amplify Gen 3 (`preview`) e testar o chat
  ```shell
  cajuzinho deploy --env preview
  cajuzinho status
  chat -m "Olá Cajuzinho, como funciona a revenda em Itanhaém e como formar parceria de revenda?"
  ```

  Opera com persistência estrita (`VFS_ALLOW_LOCAL_FALLBACK=false`), validação de webhooks e segregação de dados em relação ao `preview`.
</content>
</details>
  

### 3. Provisionar stack IaC (`prod`)
<details> 
<summary>
:eyes: Exibir
</summary>
<content>

Carregue a CLI `cajuzinho` no shell e execute o provisionamento da infraestrutura de produção (`prod`) na região `us-east-1`

```shell
source ./cajuzinho.sh
cajuzinho infra --env prod --username "your-username" --region "us-east-1"

```

*(Opcional: passe `--existing-s3-bucket "<NOME_DO_BUCKET>"` se for reaproveitar um bucket S3 existente.)*

Ao concluir o `cajuzinho infra`, inspecione o output e a seção de **Próximos Passos** exibida no terminal: anote o `RuntimeIamPolicyArn`, os nomes dos recursos/tabelas/lambdas gerados e o `ChatbotApiGatewayUrl` do ambiente `prod`.

#### Vincular a Policy IAM de produção à Role SSR (seguindo o output anterior)

Com base nos valores retornados no passo anterior (e/ou nos outputs da stack/role SSR do ambiente produtivo), anexe a `RuntimeIamPolicyArn` de produção à execution role SSR do Amplify Gen 3:

```shell
aws iam attach-role-policy \
  --role-name "<ROLE_SSR_PROD_DO_OUTPUT_ANTERIOR>" \
  --policy-arn "<RUNTIME_IAM_POLICY_ARN_PROD_DO_OUTPUT_ANTERIOR>" \
  --region "us-east-1"

```

Verifique na saída do comando se a vinculação foi concluída sem erros antes de prosseguir para a sincronização das variáveis do ambiente `production`.

#### Sincronizar variáveis e segredos produtivos

Na sequência, sincronize as variáveis não sensíveis e os segredos (como EfiPay e Bedrock ARN) no ambiente `production` do Amplify Gen 3 via `cajuzinho vars`:

```shell
cajuzinho vars --env production --username "your-username" --region "us-east-1" --prompt-secrets

```

Ao final, confira no output os valores atualizados para `production` (`VFS_ENV_NAME=prod`, persistência estrita sem fallback local, URL base de produção, `ChatbotApiGatewayUrl` e configurações do Cognito) e siga os comandos sugeridos nos **Próximos Passos**.

#### Publicar em Produção e validar

Por fim, publique a aplicação no ambiente `production` do Amplify Gen 3, confira o status apontando para `--env prod` e valide o endpoint do Cajuzinho com uma consulta B2B:

```shell
cajuzinho deploy --env production
cajuzinho status --env prod
chat -m "Olá Cajuzinho, quais castanhas têm no B2B?"

```
</content>
</details>

### Checklist de Aceite Pós-Deploy

- [ ] Autenticação Cognito (2FA TOTP / provedor social) e RBAC (`/console` com `Admin` e `staff_ops`) funcionando.
    
- [ ] Catálogo B2C/B2B, pedidos, notificações e comunidade carregando sem `AccessDeniedException`.
    
- [ ] Assistente `Cajuzinho` respondendo via API Gateway/Bedrock e somando itens via `CardAction` sem apagar itens manuais.
    
- [ ] Fluxo de pedido com NF-e no S3, notificações assíncronas e janela de confirmação de entrega de 7 dias operacional.


## 6. Documentação Complementar

* [`CONTEXT.md`](https://www.google.com/search?q=./CONTEXT.md) — Contexto executivo, regras comerciais B2C/B2B e fluxos essenciais.


* [`docs/negocio-e-frentes.md`](https://www.google.com/search?q=./docs/negocio-e-frentes.md) — Detalhamento das frentes comerciais, atendimento presencial e pós-venda.


* [`docs/arquitetura-aws.md`](https://www.google.com/search?q=./docs/arquitetura-aws.md) — Modelagem das tabelas DynamoDB, estrutura de pastas no S3, Lambdas e Bedrock.


* [`docs/rotas-e-permissoes.md`](https://www.google.com/search?q=./docs/rotas-e-permissoes.md) — Matriz de rotas públicas, autenticadas e administrativas.


* [`docs/cognito-setup.md`](https://www.google.com/search?q=./docs/cognito-setup.md) — Guia de configuração de identidade, grupos RBAC e provedores federados.