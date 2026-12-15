import type { CommercialFront } from "@/lib/brand";
import type { ChatbotMessageRecord, ChatbotProfileRecord } from "@/lib/types";
import type { CartCardAction } from "@/components/chatbot/chatbot-shell";
import { chatbotProfileRepository } from "@/lib/repositories/chatbot-profile-repository";
import { VFS_ENV } from "@/lib/services/env";
import {
  processChatbotTurn,
  type ChatbotLambdaResponse,
} from "@/lambdas/chatbot-cajuzinho/handler";

export interface ChatbotReply {
  text: string;
  model: string;
  provider: "api_gateway" | "bedrock" | "local_fallback";
  cardAction?: CartCardAction;
}

/**
 * Roteador server-side do assistente de vendas Cajuzinho:
 * 1) Quando `VFS_CHAT_API_GATEWAY_URL` está configurado, encaminha via
 *    Amazon API Gateway -> Lambda -> Amazon Bedrock (`andresinho20049/cajuzinho`).
 * 2) Em ambiente local ou se o gateway estiver indisponível (com fallback ativo),
 *    executa a mesma Lambda `lambdas/chatbot-cajuzinho/handler.ts` em processo.
 */
export async function generateCajuzinhoReply(params: {
  userId?: string;
  message: string;
  activeFront: CommercialFront;
}): Promise<ChatbotReply> {
  if (VFS_ENV.apiGateway.chatUrl) {
    try {
      const headers: Record<string, string> = {
        "content-type": "application/json",
      };
      if (VFS_ENV.apiGateway.chatApiKey) {
        headers["x-api-key"] = VFS_ENV.apiGateway.chatApiKey;
      }

      const res = await fetch(VFS_ENV.apiGateway.chatUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          userId: params.userId,
          message: params.message,
          activeFront: params.activeFront,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as ChatbotLambdaResponse;
        return {
          text: data.text,
          model: data.model ?? VFS_ENV.bedrock.modelId,
          provider: "api_gateway",
          cardAction: data.cardAction,
        };
      }
      console.warn(
        `[VFS Chatbot] API Gateway retornou HTTP ${res.status}; acionando fallback local.`
      );
    } catch (err) {
      console.warn(
        "[VFS Chatbot] Erro ao contatar API Gateway; acionando fallback local:",
        err instanceof Error ? err.message : err
      );
    }
  }

  return processChatbotTurn({
    userId: params.userId,
    message: params.message,
    activeFront: params.activeFront,
  });
}

export async function getChatbotHistory(userId: string): Promise<{
  profile: ChatbotProfileRecord | null;
  messages: ChatbotMessageRecord[];
}> {
  const [profile, recent] = await Promise.all([
    chatbotProfileRepository.getProfile(userId),
    chatbotProfileRepository.listRecentMessages(userId, 20),
  ]);

  return {
    profile,
    messages: [...recent].reverse(),
  };
}
