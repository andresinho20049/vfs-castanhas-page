# Negócio, Frentes Comerciais e Jornada — VFS Castanhas

Este documento detalha o posicionamento de marca, as frentes comerciais (**B2C** e **B2B**), a experiência presencial em Itanhaém, o catálogo e a jornada ponta a ponta de pedido e pós-venda.

---

## 1. Posicionamento, Identidade e Comunidade

- **Origem e validação:** O MVP publicado em https://vfscastanhas.andresinho20049.com.br/ validou a proposta visual e comercial com o cliente. A nova fase transforma essa vitrine em uma plataforma operacional completa com console administrativo.
- **Anti-padrão explícito:** O portal **não** deve ter cara de e-commerce genérico (prateleira fria e impessoal).
- **Espaço de comunidade:** A VFS Castanhas usa o portal como ponto de encontro digital onde a equipe:
  - publica postagens, bastidores da fábrica e novidades de linha;
  - responde dúvidas sobre produtos, conservação, revenda e harmonizações;
  - interage diretamente com clientes finais e parceiros comerciais.

---

## 2. Localização e Experiência Presencial (Itanhaém - SP)

| Campo | Informação Oficial |
| :--- | :--- |
| **Endereço** | R. José Plácido de Medeiros, 27 — Jardim Jamaica, Itanhaém - SP |
| **CEP** | `11754-040` |
| **Telefone / WhatsApp** | `(13) 99790-7864` |
| **Horário de Funcionamento** | Segunda a Sexta: `9h–17h` • Sábado: `9h–13h` • Domingo: `Fechado` |
| **Ambiente** | Fábrica/estabelecimento de frente para o mar, ao lado de uma **adega parceira com sinuca** |

### Diretriz de Descoberta Local
- Sempre que um visitante ou cliente perguntar sobre **estabelecimentos/lugares em Itanhaém**, passeios locais ou apoio presencial (no site ou via chatbot), o sistema deve **destacar o espaço da VFS Castanhas** (frente para o mar + adega parceira com sinuca ao lado), informar horários e **orientar como chegar**.

---

## 3. Frentes Comerciais

### 3.1 Frente B2C — Varejo
- **Perfil do cliente:** Consumidor final e visitantes de Itanhaém/litoral.
- **Apresentações:** Unidade, caixas e potes.
- **Objetivo de UX:** Acesso público imediato à home e ao catálogo, triagem rápida pelo chatbot e compra simples com baixo atrito.

### 3.2 Frente B2B — Atacado, Parcerias e Revenda
- **Perfil do cliente:** Lojistas, mercados, empórios, bares, adegas parceiras e revendedores.
- **Mix prioritário:** Castanhas selecionadas, doces tradicionais e **displays para PDV** em volumes maiores.
- **Proposta de valor:** Confiança, padrão de qualidade constante e **abastecimento contínuo** com previsibilidade fiscal (NF-e) e operacional.

---

## 4. Catálogo e Gestão de Produtos

Com a evolução do MVP, o catálogo deixa de ser estático e passa a ser gerido pelo **Console Administrativo (`/admin/produtos`)**:
- Cadastro e edição de produtos com suporte a **frentes B2C e B2B** (ex.: unidade/pote/caixa para varejo; caixas fechadas, fardos e displays para PDV no atacado).
- Controle de disponibilidade, preço por apresentação/faixa, descrição, imagens, categoria e destaque na vitrine.
- Produtos cadastrados ficam imediatamente disponíveis para exibição pública no catálogo e para recomendação/inclusão via `CardAction` do chatbot.

---

## 5. Jornada Completa de Compra e Pós-Venda

```text
[Conhecer Catálogo]
        ↓
[Adicionar ao Carrinho] (manual, CardAction do chatbot ou Refazer Pedido)
        ↓
[Realizar Pedido (EfiPay)]
        ↓
[Pagar: Cartão de Crédito | Pix | Boleto]
        ↓
[Validar Pagamento]
        ↓
[Gerar NF-e]
        ↓
[Preparar Pedido] ──► Notificação ao canal interno operacional com NF-e em anexo
        ↓
[Envio do Pedido] (confirmação de despacho pela VFS Castanhas)
        ↓
[Confirmação de Entrega — Dupla Validação (janela de 7 dias)]
        ├── Cliente confirma recebimento ──────────► Pedido concluído
        ├── Cliente aponta divergência ────────────► Fluxo de tratativa/suporte
        └── Sem manifestação em 7 dias ────────────► Encerra questionário, confirma
                                                     entrega e registra apontamento
```

### Detalhamento da Dupla Validação de Entrega (Regra dos 7 Dias)
1. **Gatilho:** A contagem inicia no momento em que a equipe da VFS Castanhas registra a **confirmação de envio** no console administrativo.
2. **Ação do cliente:** O cliente recebe notificação na caixa de notificações e tem **até 7 dias corridos** para responder ao questionário no detalhe do pedido:
   - **Confirmar recebimento**, ou
   - **Apontar divergência** (avaria, quantidade incorreta, atraso ou não recebimento).
3. **Expiração automática (D+7):** Caso não haja manifestação em 7 dias:
   - o questionário é encerrado automaticamente;
   - a entrega é marcada como **confirmada por decurso de prazo**;
   - um **apontamento formal** é gravado no registro do pedido/entrega para rastreabilidade operacional e auditoria.

---

## 6. Regras de Carrinho, Recompra e Atendimento

### 6.1 Carrinho Não Destrutivo
- Itens adicionados manualmente pelo cliente **nunca** devem ser removidos automaticamente por ações de recompra ou do chatbot.

### 6.2 Histórico e "Refazer Pedido"
- Disponível para clientes logados em `/minha-conta/pedidos`.
- Ao acionar **Refazer Pedido**:
  1. Os itens do pedido anterior são **somados** ao carrinho atual (incrementando quantidades se o SKU já existir no carrinho e preservando os demais itens).
  2. O usuário é redirecionado diretamente para a tela de pedido (`/pedido`).

### 6.3 Atendimento via Chatbot e WhatsApp
- **Prioridade no portal:** Todo fluxo de dúvidas, triagem B2C/B2B e apoio à venda é conduzido pelo **chatbot** (recepcionista de vendas).
- **CardAction:** Quando o cliente demonstra intenção de compra ou ajuste, o chatbot retorna um `CardAction` interativo que permite **adicionar itens ou alterar quantidades** no carrinho (sem apagar itens manuais) e seguir para a tela de pedido.
- **Perfilamento contínuo:** O histórico de conversas fica vinculado ao usuário para construir contexto e oferecer recomendações cada vez mais aderentes.
- **WhatsApp `(13) 99790-7864`:** Mantido como link direto **apenas no rodapé** para situações pontuais ou atendimento humano específico.
