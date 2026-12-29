# VFS Castanhas & Doces — Governança, Compliance & Plataforma AI-First (`vfs-castanhas-page`)

<p align="center">
  <img src="public/assets/cajuzinho.png" alt="Cajuzinho" width="220" /><br />
  <sub>Cajuzinho — assistente e mascote da VFS Castanhas &amp; Doces</sub>
</p>

Plataforma digital e console operacional da **VFS Castanhas & Doces**, construída em **Next.js (App Router)** sobre **AWS Amplify Gen 3** sob o conceito **AI-First** com **Workflow Agent end-to-end**. A solução apoia **Admins** e **Operators** na gestão de estoque, vendas, extratos de movimentação e governança, ao mesmo tempo em que atua como recepcionista inteligente para novos clientes e parceiros comerciais — com forte operação em **Itanhaém e Região**, expansão consolidada no **Litoral Norte** e **Interior de São Paulo**, e trajetória de expansão nacional.

> **Aviso de marca e compliance:** A licença de código (`LICENSE`) rege a reutilização arquitetural; nomes comerciais, logotipos, mascote (castanha de boné vermelho) e identidade da **VFS Castanhas** não são licenciados para uso indevido. Consulte `TRADEMARKS.md` antes de derivar o projeto.

---

## Sumário

- [Tese AI-First e Governança](https://www.google.com/search?q=%23tese-ai-first-e-governan%C3%A7a)
- [Workflow Agent End-to-End: Perfis e Responsabilidades](https://www.google.com/search?q=%23workflow-agent-end-to-end-perfis-e-responsabilidades)
- [Expansão Territorial e Frentes Comerciais](https://www.google.com/search?q=%23expans%C3%A3o-territorial-e-frentes-comerciais)
- [Controles de Compliance, Guardrails e Rastreabilidade](https://www.google.com/search?q=%23controles-de-compliance-guardrails-e-rastreabilidade)
- [Arquitetura de Referência e Ciclo de Modelos IA](https://www.google.com/search?q=%23arquitetura-de-refer%C3%AAncia-e-ciclo-de-modelos-ia)
- [Operação Local, CLI `cajuzinho` e Ambientes](https://www.google.com/search?q=%23opera%C3%A7%C3%A3o-local-cli-cajuzinho-e-ambientes)
- [Gestão de Código, Assinatura e Git Flow](https://www.google.com/search?q=%23gest%C3%A3o-de-C%C3%B3digo-assinatura-e-git-flow)

---

## Tese AI-First e Governança

Em vez de tratar o assistente como um widget isolado, a plataforma adota IA no centro da operação e do console administrativo com **limites explícitos de autoridade**:

- **Console assistido para `Admin` e `staff_ops`:** orquestração de fluxos de estoque, pedidos, conciliação/extratos de movimentação, NF-e e notificações, mantendo aprovação humana para ações sensíveis e segregação de funções (RBAC).

- **Recepção e qualificação comercial:** o agente **Cajuzinho** acolhe novos visitantes, identifica o perfil (consumidor final, revenda, varejo regional ou parceiro de distribuição) e direciona para a jornada adequada sem perder o estado do carrinho (preservação em `CardAction` e _Refazer Pedido_).

- **Compliance por desenho:** separação estrita entre identidade de marca (`TRADEMARKS.md`), segredos fora do Git (`.gitignore` / _push protection_), commits assinados (GPG) e infraestrutura versionada por ambiente.

---

## Workflow Agent End-to-End: Perfis e Responsabilidades

| Perfil / Canal                      | Escopo Principal                                                                                                      | Controles & Limites                                                                                              |
| :---------------------------------- | :-------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------- |
| **`Admin`**                         | Governança total do console, catálogo, preços/condições, usuários, grupos Cognito, auditoria e configurações críticas | MFA/2FA recomendado; trilha de alterações e revisão de políticas IAM                                             |
| **`staff_ops` (Operators)**         | Rotina de estoque, separação, emissão/anexo de NF-e, acompanhamento de envios, extratos operacionais e suporte        | Acesso restrito ao escopo operacional; sem privilégios irrestritos de administração global                       |
| **Recepção & Vendas (`Cajuzinho`)** | Triagem de novos usuários, qualificação B2C/B2B, recomendação de mix, apoio a parcerias e emissão de `CardAction`     | Proibição de inventar preços, descontos, prazos ou estoque em tempo real; escalonamento humano quando necessário |
| **Cliente Final / Parceiro**        | Catálogo, carrinho, checkout (EfiPay: Cartão, Pix, Boleto), histórico, notificações e validação pós-venda             | Confirmação de entrega com dupla validação e janela de **7 dias** (encerramento e registro de ocorrência)        |

## Expansão Territorial e Frentes Comerciais

- **Base e Região imediata:** entregas e relacionamento de alta frequência em **Itanhaém e Região**

- **Expansão regional ativa:** abastecimento e prospecção de parcerias no **Litoral Norte** e no **Interior de São Paulo**.

- **Horizonte nacional:** arquitetura preparada para escalar catálogos, regras fiscais/logísticas e parcerias B2B para todo o Brasil sem acoplar regras regionais no frontend.

---

## Controles de Compliance, Guardrails e Rastreabilidade

- **Anti-alucinação e integridade de dados:** o modelo não deve fabricar valores monetários, percentuais de desconto, disponibilidade de lote ou prazos; dados transacionais e extratos devem vir de fontes persistidas.

- **Segregação de dados e storage:** tabelas dedicadas por domínio no DynamoDB e bucket S3 particionado por prefixos lógicos (`produtos/imagens/`, `pedidos/nfe/`, `comunidade/midia/`, `documentos/`) com bloqueio de acesso público.

- **Segurança de entrega:** zero credenciais, ARNs de preview ou dumps no repositório; uso de _Secret scanning_ e _Push protection_ no GitHub.
- **Auditoria operacional:** logs centralizados de build, acesso, banco e workers para investigação de incidentes, disputas de entrega (janela de 7 dias) e conciliação.

---

## Arquitetura de Referência e Ciclo de Modelos IA

- **Aplicação & Auth:** Next.js (App Router) no **AWS Amplify Gen 3** (`amplify.jsonc`) + **Amazon Cognito** (RBAC, MFA, federação social).

- **Backend & Mensageria:** **AWS Lambda**, **Amazon API Gateway**, **Amazon EventBridge**, **Amazon DynamoDB** e **Amazon S3** (convenção `<prefixo>.<regiao>.<servico>.<recurso>.<ambiente>`).

- **Experimentação local (GPU):** fluxo padronizado em Windows 11 + WSL2 (Debian) com Docker/CUDA, **Ollama** e **Open WebUI** para iterar `Modelfile` e publicar versões (ex.: `andresinho20049/cajuzinho`).

- **Publicação & Inferência:** versionamento de artefatos no prefixo `modelos/cajuzinho/*` no S3, IAM Role dedicada ao **Amazon Bedrock** (`bedrock.amazonaws.com`) com menor privilégio e vínculo explícito do ARN do modelo/profile na Lambda.

---

## Operação Local, CLI `cajuzinho` e Ambientes

```bash
git clone https://github.com/andresinho20049/vfs-castanhas-page.git
cd vfs-castanhas-page
npm install
cp .env.example .env.local
```

Em ambiente local sem dependência remota obrigatória:

```env
VFS_PERSISTENCE_MODE=auto
VFS_ALLOW_LOCAL_FALLBACK=true
VFS_LAMBDA_INVOKE_REMOTE=false
VFS_BEDROCK_INVOKE_REMOTE=false
```

Comandos de ciclo via `cajuzinho.sh`:

```bash
source ./cajuzinho.sh
cajuzinho dev
cajuzinho build
cajuzinho status
```

Para sincronização de variáveis, seed e deploy em `preview` ou `production`, consulte os guias internos em `docs/` (sempre validando o ARN da policy de runtime e evitando persistir segredos em disco).

## Gestão de Código, Assinatura e Git Flow

- **Branches:** `main` (base/produção, protegida) ← `development` (integração e preview via GitHub Actions + OIDC) ← branches de feature (ex.: `landing-page`).
- **Commits verificáveis:** assinatura GPG obrigatória (`commit.gpgsign = true` e `tag.gpgsign = true`) e histórico reescrito apenas em janelas controladas com `--force-with-lease`.
- **Documentação de apoio:** `LICENSE`, `TRADEMARKS.md`, `CONTEXT.md` e `docs/` (negócio, arquitetura AWS, rotas/permissões e políticas IAM).

## Copyright & Autoría

Desenvolvido e mantido por **Andresinho20049** — [github.com/andresinho20049](https://github.com/andresinho20049).

- **Copyright:** © 2020–2026 Andresinho20049. Todos os direitos de marca reservados conforme `TRADEMARKS.md`.
- **Licenciamento do código:** consulte `LICENSE` para as condições de reuso da arquitetura.
