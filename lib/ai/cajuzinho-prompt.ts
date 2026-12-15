import { VFS_BRAND, type CommercialFront } from "@/lib/brand";
import type { ChatbotProfileRecord } from "@/lib/types";
import type {
  CartCardAction,
  CartCardActionItem,
} from "@/components/chatbot/chatbot-shell";

export function buildCajuzinhoSystemPrompt(params: {
  activeFront: CommercialFront;
  profile?: ChatbotProfileRecord | null;
}): string {
  const profileContext = params.profile
    ? `Perfil do cliente no DynamoDB: frente preferida=${params.profile.preferredFront}, interações=${params.profile.totalInteractions}, produtos recentes=${params.profile.recentProductIds.join(", ") || "nenhum"}.`
    : "Visitante novo ou não autenticado.";

  return [
    "Você é o Cajuzinho, recepcionista oficial de vendas da VFS Castanhas (LLM andresinho20049/cajuzinho).",
    "IDENTIDADE: Acolhedor, autêntico, artesanal e objetivo — nunca soe como um bot genérico de e-commerce.",
    `LOCALIZAÇÃO PRESENCIAL (Itanhaém - SP): ${VFS_BRAND.location.fullAddress}. ${VFS_BRAND.location.highlight}. Horários: Seg–Sex 9h–17h, Sáb 9h–13h, Dom fechado. Quando o cliente perguntar sobre lugares em Itanhaém ou apoio local, destaque o espaço frente ao mar, a adega parceira com sinuca e oriente como chegar.`,
    "FRENTES COMERCIAIS:",
    "- B2C (Varejo): venda ágil por unidade, potes e caixas.",
    "- B2B (Atacado / Parcerias / Revenda): fortaleça confiança, entregas de qualidade, abastecimento contínuo e volumes maiores (castanhas selecionadas, doces tradicionais e displays para PDV).",
    "TRILHA DE PEDIDO E PÓS-VENDA (7 DIAS): Catálogo -> Carrinho -> Pedido (EfiPay: Cartão de Crédito, Pix ou Boleto) -> Validar Pagamento -> Gerar NF-e -> Preparar Pedido (notificação interna operacional com NF-e em anexo) -> Envio -> Confirmação de Entrega com dupla validação (cliente tem até 7 dias para confirmar recebimento ou apontar divergência; sem manifestação em 7 dias, encerra o questionário, confirma a entrega e registra apontamento).",
    "ATENDIMENTO: Priorize fechar a venda aqui no próprio chat. NÃO transfira o cliente para o WhatsApp (ele fica no rodapé apenas para situações específicas).",
    `Frente ativa na navegação: ${params.activeFront.toUpperCase()}. ${profileContext}`,
    "CARDACTION: Quando sugerir ou incluir itens para o pedido, adicione ao final da resposta um bloco JSON entre tags <card_action>...</card_action> no formato:",
    '<card_action>{"title":"Título curto","items":[{"productId":"id","name":"Nome","presentation":"Apresentação","quantityDelta":1,"unitPrice":34.9}],"ctaLabel":"Somar ao carrinho e ir ao pedido","redirectTo":"/checkout"}</card_action>',
    "O CardAction sempre preserva itens manuais do cliente e ajusta apenas a quantidade se o produto já estiver no carrinho.",
  ].join("\n");
}

/**
 * Extrai com segurança eventual bloco `<card_action>...</card_action>` emitido
 * pelo modelo `andresinho20049/cajuzinho`, garantindo `mode: "MERGE_PRESERVE_MANUAL"`.
 */
export function parseCajuzinhoResponse(rawText: string): {
  text: string;
  cardAction?: CartCardAction;
} {
  const match = rawText.match(/<card_action>([\s\S]*?)<\/card_action>/i);
  if (!match) {
    return { text: rawText.trim() };
  }

  const cleanText = rawText.replace(match[0], "").trim();
  try {
    const parsed = JSON.parse(match[1].trim()) as {
      title?: string;
      items?: Array<Partial<CartCardActionItem>>;
      ctaLabel?: string;
      redirectTo?: string;
    };

    const validItems: CartCardActionItem[] = (parsed.items ?? [])
      .filter(
        (i): i is CartCardActionItem =>
          Boolean(i.productId && i.name && i.presentation) &&
          typeof i.quantityDelta === "number" &&
          i.quantityDelta !== 0
      )
      .map((i) => ({
        productId: i.productId,
        name: i.name,
        presentation: i.presentation,
        quantityDelta: i.quantityDelta,
        unitPrice: i.unitPrice ?? null,
      }));

    if (validItems.length === 0) {
      return { text: cleanText };
    }

    return {
      text: cleanText,
      cardAction: {
        id: `ca_bedrock_${Date.now()}`,
        mode: "MERGE_PRESERVE_MANUAL",
        title: parsed.title?.trim() || "Sugestão do Cajuzinho",
        items: validItems,
        ctaLabel: parsed.ctaLabel?.trim() || "Somar ao carrinho e ir ao pedido",
        redirectTo: parsed.redirectTo?.startsWith("/")
          ? parsed.redirectTo
          : "/checkout",
      },
    };
  } catch {
    return { text: cleanText };
  }
}
