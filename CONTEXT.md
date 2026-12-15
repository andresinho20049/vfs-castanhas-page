# CONTEXT.md — VFS Castanhas

Documento de contexto executivo e técnico da **VFS Castanhas** para o time de engenharia, produto e agentes de IA.

## 1. Resumo Executivo

- **Produto:** Portal oficial, espaço de comunidade e plataforma de pedidos **B2C** e **B2B** da **VFS Castanhas**.
- **Referência de MVP:** https://vfscastanhas.andresinho20049.com.br/ (apresentação inicial já validada pelo cliente).
- **Momento atual:** Evolução do MVP validado para **operação real**, incluindo cadastro e gestão de produtos via **console administrativo**, fechamento de pedidos com **EfiPay**, emissão/anexo de **NF-e**, notificações assíncronas e atendimento ativo via chatbot.
- **Identidade:** **Não** deve parecer um e-commerce genérico. Deve transmitir autenticidade artesanal/local e atuar como **espaço de comunidade**, onde a equipe compartilha postagens, novidades, tira dúvidas e interage com clientes e parceiros.

### Localização e Experiência Presencial
- **Endereço:** R. José Plácido de Medeiros, 27 — Jardim Jamaica, Itanhaém - SP, CEP 11754-040.
- **Telefone / WhatsApp:** `(13) 99790-7864`.
- **Funcionamento:** Seg–Sex `9h–17h` | Sáb `9h–13h` | Dom `fechado`.
- **Diferencial presencial:** Fábrica/estabelecimento de frente para o mar, ao lado de uma **adega parceira com sinuca**.
- **Regra de descoberta local:** Sempre que um cliente (no portal ou no chatbot) buscar lugares/estabelecimentos em Itanhaém ou apoio local, destacar o espaço presencial e orientar como chegar.

---

## 2. Regras de Negócio Essenciais

### 2.1 Duas Frentes Comerciais
| Frente | Público e Foco | Formatos / Mix | Experiência Esperada |
| :--- | :--- | :--- | :--- |
| **B2C (Varejo)** | Consumidor final | Unidade, caixas e potes | Acesso público à home e ao catálogo, triagem e compra simples e ágil. |
| **B2B (Atacado / Parcerias / Revenda)** | Lojistas, mercados, bares, adegas e revendedores | Castanhas selecionadas, doces tradicionais e **displays para PDV** em volumes maiores | Confiança, abastecimento contínuo, qualidade e trilha completa de pedido, pagamento, NF-e e entrega. |

### 2.2 Fluxo de Pedido, Pós-Pedido e Regra de 7 Dias
A jornada completa (especialmente estruturante no B2B e aplicável à operação de pedidos) segue a trilha:

1. **Conhecer Catálogo** → **Adicionar ao Carrinho** → **Realizar Pedido (EfiPay)**
2. **Pagar** via **Cartão de Crédito, Pix ou Boleto**
3. **Validar Pagamento** (confirmação via API/webhook EfiPay)
4. **Gerar NF-e**
5. **Preparar Pedido** — dispara **notificação ao canal interno operacional com a NF-e em anexo**
6. **Envio do Pedido** — equipe da VFS Castanhas confirma o despacho
7. **Confirmação de Entrega (Dupla Validação — Janela de 7 dias):**
   - Após a confirmação de envio pela VFS Castanhas, abre-se uma janela de **até 7 dias** para o cliente **confirmar o recebimento** ou **apontar divergência**.
   - **Sem manifestação em 7 dias:** o sistema encerra automaticamente o questionário, **confirma a entrega** e **registra um apontamento** de encerramento por decurso de prazo.

### 2.3 Regras de Carrinho, Recompra e `CardAction`
- **Preservação do carrinho (invariante crítica):** Nenhuma ação automatizada pode apagar itens adicionados manualmente pelo cliente.
- **Refazer Pedido (Histórico):** Clientes logados podem clicar em **Refazer Pedido** no histórico. A ação **soma os itens do pedido anterior ao carrinho atual sem remover** itens já presentes e redireciona para a tela de pedido.
- **Chatbot e `CardAction`:** O chatbot atua como recepcionista de vendas (triagem, tira-dúvidas e fechamento). Ele emite **CardActions** para **incluir itens ou ajustar quantidades** no carrinho *sem apagar* itens manuais do cliente e conduzir ao pedido.

### 2.4 Canal de Atendimento e WhatsApp
- **Canal prioritário no portal:** Chatbot (Amazon Bedrock + LLM proprietário `cajuzinho`).
- **WhatsApp `(13) 99790-7864`:** Link direto mantido **no rodapé** para casos específicos, sem competir com o fluxo principal do chatbot.

---

## 3. Stack e Arquitetura (Visão Rápida)

- **Frontend / Deploy:** Next.js `16.5.1` (App Router, React 19, Tailwind CSS v4, Turbopack, `cacheComponents` e `partialPrefetching`) hospedado e integrado via **AWS Amplify Gen 3** (`amplify.jsonc`, `@aws-amplifygen3/adapter-nextjs`, `@aws-amplifygen3/auth-js`).
- **IA / Chatbot:** **Amazon Bedrock** executando o LLM proprietário `https://ollama.com/andresinho20049/cajuzinho`.
- **Pagamentos:** **API EfiPay** (`https://dev.efipay.com.br/`) com Cartão de Crédito, Pix e Boleto.
- **Notificações:** **AWS Lambda** alimentando a tabela exclusiva de caixa de notificações do usuário e disparando avisos operacionais.
- **Banco de Dados (DynamoDB):** **Tabelas exclusivas e independentes** por frente/operação:
  - Perfil/contato e histórico do chatbot por usuário (para ofertas progressivamente mais adequadas).
  - Caixa de notificações exclusiva por usuário (alimentada por Lambda).
  - Catálogo/produtos, pedidos/entregas e comunidade/posts em tabelas separadas.

---

## 4. Mapa de Rotas e Acessos (Resumo)

| Camada | Rotas Principais | Acesso |
| :--- | :--- | :--- |
| **Público** | `/`, `/catalogo`, `/catalogo/[slug]`, `/atacado`, `/comunidade`, `/comunidade/[slug]`, `/visite-nos`, `/carrinho`, `/login`, `/cadastro` | Livre (visitantes e logados) |
| **Cliente Autenticado** | `/pedido` (checkout EfiPay), `/minha-conta/pedidos`, `/minha-conta/pedidos/[id]`, `/minha-conta/notificacoes`, `/minha-conta/perfil` | Usuário autenticado (B2C / B2B) |
| **Console Administrativo** | `/admin`, `/admin/produtos`, `/admin/pedidos`, `/admin/comunidade`, `/admin/clientes` | Equipe VFS Castanhas (`admin` / `operacao`) |

---

## 5. Documentação Detalhada (`docs/`)

- [Negócio, Frentes Comerciais e Jornada](./docs/negocio-e-frentes.md) — B2C, B2B, comunidade, localização em Itanhaém, catálogo e fluxo pós-venda de 7 dias.
- [Arquitetura AWS e Dados](./docs/arquitetura-aws.md) — Amplify Gen 3, Bedrock (`andresinho20049/cajuzinho`), Lambda de notificações, EfiPay e tabelas independentes no DynamoDB.
- [Rotas e Permissões](./docs/rotas-e-permissoes.md) — Páginas públicas, área logada, console administrativo, APIs e regras de autorização.
- [Configuração do Amazon Cognito](./docs/cognito-setup.md) — User Pool existente (`us-east-1_XwSvfu9uz`), grupos `Admin`/`staff_ops`, MFA/2FA e login social Google.
