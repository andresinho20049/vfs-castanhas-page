# Rotas, Permissões e Guardas de Acesso — VFS Castanhas

Este documento define o mapa de rotas da aplicação Next.js (App Router), os perfis de usuário e as regras de autorização entre área pública, área autenticada e console administrativo.

---

## 1. Perfis de Acesso (RBAC)

| Perfil | Descrição | Autenticação |
| :--- | :--- | :--- |
| **`visitor` (Público)** | Visitante não logado navegando na home, catálogo, comunidade, localização e carrinho local. | Não autenticado |
| **`customer_b2c`** | Cliente varejo autenticado (histórico, refazer pedido, checkout, notificações e validação de entrega). | Amplify Gen 3 Auth |
| **`customer_b2b`** | Cliente atacado/parceiro autenticado (volumes maiores, displays PDV, dados fiscais para NF-e, trilha completa pós-pedido). | Amplify Gen 3 Auth |
| **`staff_ops`** | Equipe operacional da VFS Castanhas (gestão de pedidos, confirmação de envio, acompanhamento de divergências e comunidade). | Amplify Gen 3 Auth + role `staff_ops` |
| **`admin`** | Administração completa (todos os acessos operacionais + gestão de catálogo/produtos, preços B2C/B2B e usuários). | Amplify Gen 3 Auth + role `admin` |

---

## 2. Mapa de Páginas

### 2.1 Páginas Públicas
Acessíveis sem login; o widget do chatbot fica disponível como canal principal de atendimento e o link direto do WhatsApp `(13) 99790-7864` fica no rodapé.

| Rota | Objetivo | Perfis |
| :--- | :--- | :--- |
| `/` | Home autêntica da VFS Castanhas: história, destaques B2C/B2B, chamadas da comunidade e convite para visita em Itanhaém | Todos |
| `/catalogo` | Catálogo público com filtros por frente (Varejo B2C / Atacado B2B), categoria e apresentação (unidade, pote, caixa, display PDV) | Todos |
| `/catalogo/[slug]` | Detalhe do produto, variações disponíveis e inclusão no carrinho | Todos |
| `/atacado` | Página dedicada à frente **B2B** (parcerias, abastecimento contínuo, displays para PDV e explicação da trilha com NF-e) | Todos |
| `/comunidade` | Feed de postagens da equipe, novidades e espaço para tirar dúvidas | Todos (interação/comentário pode exigir login) |
| `/comunidade/[slug]` | Leitura completa de postagem e perguntas/respostas com a equipe | Todos |
| `/visite-nos` | Experiência presencial em Itanhaém - SP (endereço, horários, mapa/como chegar, frente para o mar e adega parceira com sinuca) | Todos |
| `/carrinho` | Visualização e ajuste do carrinho (itens manuais + itens adicionados via `CardAction` do chatbot) | Todos |
| `/login` e `/cadastro` | Autenticação e criação de conta (com opção de perfil B2C ou B2B) via Amplify Gen 3 Auth | Visitantes |

### 2.2 Páginas Autenticadas (Área do Cliente)
Exigem sessão válida. Visitantes são redirecionados para `/login?next=<rota>` preservando o carrinho atual.

| Rota | Objetivo | Perfis |
| :--- | :--- | :--- |
| `/pedido` | Tela de fechamento de pedido e pagamento **EfiPay** (Cartão de Crédito, Pix ou Boleto) + dados fiscais para NF-e | `customer_b2c`, `customer_b2b`, `staff_ops`, `admin` |
| `/minha-conta/pedidos` | Histórico de pedidos com ação **Refazer Pedido** (soma itens ao carrinho atual *sem apagar* itens existentes e redireciona para `/pedido`) | `customer_b2c`, `customer_b2b` |
| `/minha-conta/pedidos/[id]` | Acompanhamento detalhado do pedido, acesso à NF-e e **questionário de confirmação de entrega / divergência (janela de 7 dias)** | Dono do pedido |
| `/minha-conta/notificacoes` | Caixa de notificações exclusiva do usuário (alimentada via AWS Lambda) | Usuário autenticado (somente próprias notificações) |
| `/minha-conta/perfil` | Dados cadastrais (CPF/CNPJ, endereço de entrega, preferências B2C/B2B) | Usuário autenticado |

### 2.3 Console Administrativo (`/admin`)
Área restrita à equipe da VFS Castanhas para operação real da loja e da comunidade.

| Rota | Objetivo | Perfis |
| :--- | :--- | :--- |
| `/admin` | Visão geral operacional (pedidos pagos aguardando preparo, NF-es emitidas, entregas na janela de 7 dias e divergências abertas) | `staff_ops`, `admin` |
| `/admin/produtos` | Cadastro, edição, ativação/desativação e precificação do catálogo (B2C e B2B, incluindo displays para PDV) | `admin` |
| `/admin/pedidos` | Gestão de pedidos: acompanhar pagamento EfiPay, NF-e, **confirmar envio** (dispara janela de 7 dias) e tratar divergências/apontamentos | `staff_ops`, `admin` |
| `/admin/comunidade` | Criação/edição de postagens, novidades e respostas às dúvidas de clientes e parceiros | `staff_ops`, `admin` |
| `/admin/clientes` | Consulta de clientes B2C/B2B e contexto consolidado de perfil para suporte comercial | `staff_ops`, `admin` |

---

## 3. Rotas de API e Webhooks (Referência)

| Endpoint | Método(s) | Acesso / Validação | Função |
| :--- | :--- | :--- | :--- |
| `/api/chat` | `POST` | Público (anônimo com sessão temporária) ou autenticado (vincula à `vfs-users-chatbot-profile`) | Integração com Amazon Bedrock (`cajuzinho`) e emissão de `CardAction` |
| `/api/orders` | `GET`, `POST` | Autenticado | Listagem de histórico próprio e criação de pedido + cobrança EfiPay |
| `/api/orders/[id]/delivery-feedback` | `POST` | Dono do pedido (dentro da janela de 7 dias) | Confirmação de recebimento ou registro de divergência |
| `/api/notifications` | `GET`, `PATCH` | Autenticado | Leitura e marcação de leitura da caixa de notificações do usuário |
| `/api/payments/efipay/webhook` | `POST` | Validação de assinatura/mTLS EfiPay (sem sessão de usuário) | Confirmação de pagamento, disparo de NF-e e notificação interna operacional |
| `/api/admin/*` | `GET`, `POST`, `PATCH`, `DELETE` | Autenticado + verificação server-side de role (`admin` / `staff_ops`) | Operações do console administrativo |

---

## 4. Diretrizes de Segurança e Autorização

1. **Validação sempre no servidor:** Guardas de UI (ex.: ocultar links de `/admin`) são apenas conveniência; toda Server Action, Route Handler e acesso ao DynamoDB deve validar sessão e `role` no servidor.
2. **Isolamento por titularidade:** Consultas em `/minha-conta/pedidos/[id]` e `/minha-conta/notificacoes` devem filtrar obrigatoriamente pelo `userId` autenticado (`PK = USER#<userId>` ou validação de `order.userId === session.userId`).
3. **Continuidade do carrinho no login:** Ao autenticar-se vindo de `/carrinho` ou de uma `CardAction` do chatbot, os itens do carrinho local devem ser preservados sem perdas até o fechamento em `/pedido`.
4. **Proteção de webhooks:** `/api/payments/efipay/webhook` deve validar autenticidade da EfiPay e processar eventos de forma idempotente.
