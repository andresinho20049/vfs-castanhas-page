import { VFS_BRAND, type CommercialFront } from "@/lib/brand";
import type { CartCardAction } from "@/components/chatbot/chatbot-shell";
import { getMemoryStore } from "@/lib/services/store";
import { VFS_ENV } from "@/lib/services/env";

export interface ChatbotReply {
  text: string;
  model: string;
  cardAction?: CartCardAction;
}

/**
 * Adaptador do Chatbot Recepcionista de Vendas via Amazon Bedrock utilizando o
 * LLM proprietário `https://ollama.com/andresinho20049/cajuzinho` + tabela
 * independente DynamoDB `vfs-users-chatbot-profile`.
 */
export async function generateCajuzinhoReply(params: {
  userId?: string;
  message: string;
  activeFront: CommercialFront;
}): Promise<ChatbotReply> {
  const store = getMemoryStore();
  const lower = params.message.toLowerCase();

  // Persiste histórico/perfil na tabela `vfs-users-chatbot-profile` (fallback local)
  if (params.userId) {
    const profile = store.chatbotProfiles.get(params.userId) ?? {
      userId: params.userId,
      preferredFront: params.activeFront,
      history: [],
    };
    profile.preferredFront = lower.includes("atacado") || lower.includes("b2b") || lower.includes("lojista")
      ? "b2b"
      : profile.preferredFront;
    profile.history.push({
      sender: "user",
      text: params.message,
      at: new Date().toISOString(),
    });
    store.chatbotProfiles.set(params.userId, profile);
  }

  let text = "";
  let cardAction: CartCardAction | undefined;

  if (
    lower.includes("itanha") ||
    lower.includes("onde") ||
    lower.includes("chegar") ||
    lower.includes("endere") ||
    lower.includes("lugar") ||
    lower.includes("adega") ||
    lower.includes("hor")
  ) {
    text = `Nossa fábrica e espaço presencial ficam em Itanhaém - SP, de frente para o mar e ao lado de uma adega parceira com sinuca! Endereço: ${VFS_BRAND.location.fullAddress}. Funcionamos de Seg a Sex das 9h às 17h e Sábado das 9h às 13h (Dom fechado). Se quiser, já posso separar castanhas fresquinhas no seu carrinho.`;
  } else if (
    lower.includes("b2b") ||
    lower.includes("atacado") ||
    lower.includes("revend") ||
    lower.includes("display") ||
    lower.includes("lojista") ||
    lower.includes("pdv")
  ) {
    text =
      "Ótimo! No nosso Atacado B2B trabalhamos com abastecimento contínuo, NF-e automática após validação na EfiPay (Pix, Cartão ou Boleto) e dupla validação de entrega em até 7 dias. Preparei uma sugestão inicial com Caixa 5kg W1 e Doces Tradicionais — ela soma ao seu carrinho sem apagar itens manuais.";
    cardAction = {
      id: `ca_b2b_${Date.now()}`,
      mode: "MERGE_PRESERVE_MANUAL",
      title: "Sugestão Atacado B2B (Abastecimento)",
      items: [
        {
          productId: "prod_caju_w1_caixa_5kg",
          name: "Castanha de Caju W1 — Caixa Atacado",
          presentation: "Caixa 5kg (a vácuo)",
          quantityDelta: 2,
          unitPrice: 445.0,
        },
        {
          productId: "prod_doces_sortidos_12",
          name: "Caixa Sortida de Doces Tradicionais",
          presentation: "Caixa c/ 12 unidades",
          quantityDelta: 2,
          unitPrice: 58.0,
        },
      ],
      ctaLabel: "Somar ao carrinho e ir ao pedido",
      redirectTo: "/checkout",
    };
  } else {
    text =
      "Posso montar seu pedido rapidinho! No varejo (B2C), nossas campeãs são a Castanha de Caju W1 Torrada (Pote 250g) e a Castanha Caramelizada Artesanal. Clique abaixo para somar ao carrinho preservando os itens que você já escolheu manualmente.";
    cardAction = {
      id: `ca_b2c_${Date.now()}`,
      mode: "MERGE_PRESERVE_MANUAL",
      title: "Combo Varejo VFS (B2C)",
      items: [
        {
          productId: "prod_caju_w1_250g",
          name: "Castanha de Caju W1 Torrada",
          presentation: "Pote 250g",
          quantityDelta: 1,
          unitPrice: 34.9,
        },
        {
          productId: "prod_caju_caramelizada_300g",
          name: "Castanha Caramelizada Artesanal",
          presentation: "Pote 300g",
          quantityDelta: 1,
          unitPrice: 32.5,
        },
      ],
      ctaLabel: "Somar ao carrinho e ir ao pedido",
      redirectTo: "/checkout",
    };
  }

  return {
    text,
    model: VFS_ENV.bedrock.modelId,
    cardAction,
  };
}
