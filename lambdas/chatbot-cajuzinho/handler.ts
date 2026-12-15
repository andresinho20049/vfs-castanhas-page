import { ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { VFS_BRAND, type CommercialFront } from "@/lib/brand";
import type {
  ChatbotMessageRecord,
  ChatbotProfileRecord,
} from "@/lib/types";
import type { CartCardAction } from "@/components/chatbot/chatbot-shell";
import { getBedrockRuntimeClient } from "@/lib/aws/clients";
import { VFS_ENV } from "@/lib/services/env";
import { chatbotProfileRepository } from "@/lib/repositories/chatbot-profile-repository";
import {
  buildCajuzinhoSystemPrompt,
  parseCajuzinhoResponse,
} from "@/lib/ai/cajuzinho-prompt";

export interface ChatbotLambdaPayload {
  userId?: string;
  message: string;
  activeFront: CommercialFront;
}

export interface ChatbotLambdaResponse {
  text: string;
  model: string;
  provider: "bedrock" | "local_fallback";
  cardAction?: CartCardAction;
}

export interface ApiGatewayHttpEvent {
  body?: string | null;
  headers?: Record<string, string | undefined>;
}

export interface ApiGatewayHttpResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

export interface ChatbotLambdaDeps {
  getProfile: (userId: string) => Promise<ChatbotProfileRecord | null>;
  upsertProfile: (
    profile: ChatbotProfileRecord
  ) => Promise<ChatbotProfileRecord>;
  appendMessage: (
    msg: ChatbotMessageRecord
  ) => Promise<ChatbotMessageRecord>;
  listRecentMessages: (
    userId: string,
    limit?: number
  ) => Promise<ChatbotMessageRecord[]>;
  invokeBedrock: (params: {
    systemPrompt: string;
    history: Array<{ role: "user" | "assistant"; text: string }>;
    userMessage: string;
  }) => Promise<string>;
  shouldUseBedrock: () => boolean;
}

const defaultDeps: ChatbotLambdaDeps = {
  getProfile: (uid) => chatbotProfileRepository.getProfile(uid),
  upsertProfile: (p) => chatbotProfileRepository.upsertProfile(p),
  appendMessage: (m) => chatbotProfileRepository.appendMessage(m),
  listRecentMessages: (uid, limit) =>
    chatbotProfileRepository.listRecentMessages(uid, limit),
  shouldUseBedrock: () => VFS_ENV.bedrock.invokeRemote,
  invokeBedrock: async ({ systemPrompt, history, userMessage }) => {
    const client = getBedrockRuntimeClient();
    const modelId = VFS_ENV.bedrock.modelArn || VFS_ENV.bedrock.modelId;

    const converseMessages = [
      ...history.map((h) => ({
        role: h.role,
        content: [{ text: h.text }],
      })),
      {
        role: "user" as const,
        content: [{ text: userMessage }],
      },
    ];

    const res = await client.send(
      new ConverseCommand({
        modelId,
        system: [{ text: systemPrompt }],
        messages: converseMessages,
        inferenceConfig: {
          temperature: 0.4,
          maxTokens: 600,
        },
      })
    );

    const blocks = res.output?.message?.content ?? [];
    const joined = blocks
      .map((b) => ("text" in b && b.text ? b.text : ""))
      .join("\n")
      .trim();

    if (!joined) {
      throw new Error("Resposta vazia do Amazon Bedrock (cajuzinho).");
    }
    return joined;
  },
};

function buildLocalFallbackReply(
  message: string,
  inferredFront: CommercialFront
): { text: string; cardAction?: CartCardAction } {
  const lower = message.toLowerCase();

  if (
    lower.includes("itanha") ||
    lower.includes("onde") ||
    lower.includes("chegar") ||
    lower.includes("endere") ||
    lower.includes("lugar") ||
    lower.includes("adega") ||
    lower.includes("hor")
  ) {
    return {
      text: `Nossa fábrica e espaço presencial ficam em Itanhaém - SP, de frente para o mar e ao lado de uma adega parceira com sinuca! Endereço: ${VFS_BRAND.location.fullAddress}. Funcionamos de Seg a Sex das 9h às 17h e Sábado das 9h às 13h (Dom fechado). Posso também já montar seu pedido aqui mesmo no chat!`,
    };
  }

  if (inferredFront === "b2b") {
    return {
      text: "No Atacado B2B da VFS Castanhas garantimos abastecimento contínuo, qualidade padronizada, pagamento via EfiPay (Cartão, Pix ou Boleto), emissão automática de NF-e (com envio à nossa operação) e dupla validação de entrega em até 7 dias. Montei uma sugestão de entrada que soma ao seu carrinho sem apagar itens manuais:",
      cardAction: {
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
      },
    };
  }

  return {
    text: "Podemos fechar seu pedido aqui mesmo! No varejo (B2C), nossas mais pedidas são a Castanha de Caju W1 Torrada (Pote 250g) e a Castanha Caramelizada Artesanal. Clique abaixo para somar ao seu carrinho preservando qualquer item que você já adicionou manualmente:",
    cardAction: {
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
    },
  };
}

export function createChatbotCoreHandler(
  deps: ChatbotLambdaDeps = defaultDeps
) {
  return async function processChatbotTurn(
    payload: ChatbotLambdaPayload
  ): Promise<ChatbotLambdaResponse> {
    const lower = payload.message.toLowerCase();
    const inferredFront: CommercialFront =
      lower.includes("atacado") ||
      lower.includes("b2b") ||
      lower.includes("lojista") ||
      lower.includes("display") ||
      lower.includes("revend") ||
      lower.includes("pdv")
        ? "b2b"
        : payload.activeFront;

    const existingProfile = payload.userId
      ? await deps.getProfile(payload.userId)
      : null;

    const recentMessages = payload.userId
      ? await deps.listRecentMessages(payload.userId, 10)
      : [];

    const chronologicalHistory = [...recentMessages]
      .reverse()
      .map((m) => ({ role: m.sender, text: m.text }));

    let text = "";
    let cardAction: CartCardAction | undefined;
    let provider: "bedrock" | "local_fallback" = "local_fallback";

    if (deps.shouldUseBedrock()) {
      try {
        const systemPrompt = buildCajuzinhoSystemPrompt({
          activeFront: inferredFront,
          profile: existingProfile,
        });
        const rawBedrockText = await deps.invokeBedrock({
          systemPrompt,
          history: chronologicalHistory,
          userMessage: payload.message,
        });
        const parsed = parseCajuzinhoResponse(rawBedrockText);
        text = parsed.text;
        cardAction = parsed.cardAction;
        provider = "bedrock";
      } catch (err) {
        console.warn(
          "[VFS Chatbot] Falha ao invocar Amazon Bedrock (cajuzinho), usando fallback seguro:",
          err instanceof Error ? err.message : err
        );
        const fb = buildLocalFallbackReply(payload.message, inferredFront);
        text = fb.text;
        cardAction = fb.cardAction;
      }
    } else {
      const fb = buildLocalFallbackReply(payload.message, inferredFront);
      text = fb.text;
      cardAction = fb.cardAction;
    }

    // Persiste histórico e perfil na tabela exclusiva `vfs-users-chatbot-profile`
    if (payload.userId) {
      const nowIso = new Date().toISOString();
      const suggestedIds = (cardAction?.items ?? []).map((i) => i.productId);
      const mergedRecent = Array.from(
        new Set([...suggestedIds, ...(existingProfile?.recentProductIds ?? [])])
      ).slice(0, 12);

      const interests = Array.from(
        new Set([...(existingProfile?.interests ?? []), inferredFront])
      );

      await deps.upsertProfile({
        userId: payload.userId,
        name: existingProfile?.name,
        email: existingProfile?.email,
        preferredFront: inferredFront,
        interests,
        recentProductIds: mergedRecent,
        totalInteractions: (existingProfile?.totalInteractions ?? 0) + 1,
        lastInteractionAt: nowIso,
      });

      await deps.appendMessage({
        userId: payload.userId,
        messageId: `u_${Date.now()}`,
        sender: "user",
        text: payload.message,
        createdAt: nowIso,
      });

      await deps.appendMessage({
        userId: payload.userId,
        messageId: `a_${Date.now() + 1}`,
        sender: "assistant",
        text,
        cardActionId: cardAction?.id,
        createdAt: new Date().toISOString(),
      });
    }

    return {
      text,
      model: VFS_ENV.bedrock.modelArn || VFS_ENV.bedrock.modelId,
      provider,
      cardAction,
    };
  };
}

export const processChatbotTurn = createChatbotCoreHandler();

/**
 * Handler compatível com **Amazon API Gateway** (HTTP API v2 / REST API v1).
 */
export function createApiGatewayChatbotHandler(
  deps: ChatbotLambdaDeps = defaultDeps
) {
  const core = createChatbotCoreHandler(deps);

  return async function apiGatewayHandler(
    event: ApiGatewayHttpEvent
  ): Promise<ApiGatewayHttpResponse> {
    try {
      const parsed = event.body
        ? (JSON.parse(event.body) as Partial<ChatbotLambdaPayload>)
        : {};

      if (!parsed.message?.trim()) {
        return {
          statusCode: 400,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            error: "Campo 'message' é obrigatório.",
          }),
        };
      }

      const reply = await core({
        userId: parsed.userId,
        message: parsed.message.trim(),
        activeFront: parsed.activeFront === "b2b" ? "b2b" : "b2c",
      });

      return {
        statusCode: 200,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(reply),
      };
    } catch (err) {
      return {
        statusCode: 500,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          error:
            err instanceof Error
              ? err.message
              : "Erro interno no assistente Cajuzinho.",
        }),
      };
    }
  };
}

export const handler = createApiGatewayChatbotHandler();
