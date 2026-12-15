import test from "node:test";
import assert from "node:assert/strict";
import type {
  ChatbotMessageRecord,
  ChatbotProfileRecord,
} from "@/lib/types";
import { createApiGatewayChatbotHandler } from "@/lambdas/chatbot-cajuzinho/handler";

test("API Gateway -> Bedrock (cajuzinho) extrai CardAction e persiste perfil + histórico no DynamoDB", async () => {
  const state: { profile: ChatbotProfileRecord | null } = { profile: null };
  const savedMessages: ChatbotMessageRecord[] = [];

  const apiHandler = createApiGatewayChatbotHandler({
    getProfile: async () => state.profile,
    upsertProfile: async (p) => {
      state.profile = p;
      return p;
    },
    appendMessage: async (m) => {
      savedMessages.push(m);
      return m;
    },
    listRecentMessages: async () => savedMessages,
    shouldUseBedrock: () => true,
    invokeBedrock: async ({ systemPrompt }) => {
      assert.match(systemPrompt, /Itanhaém/);
      assert.match(systemPrompt, /adega parceira com sinuca/i);
      return `Perfeito! Preparei sua reposição B2B com NF-e e dupla validação em 7 dias.<card_action>{"title":"Reposição B2B","items":[{"productId":"prod_caju_w1_caixa_5kg","name":"Castanha W1 5kg","presentation":"Caixa 5kg","quantityDelta":3,"unitPrice":445}],"ctaLabel":"Ir ao pedido","redirectTo":"/checkout"}</card_action>`;
    },
  });

  const res = await apiHandler({
    body: JSON.stringify({
      userId: "user_b2b_99",
      message: "Sou lojista e quero abastecimento B2B de castanha",
      activeFront: "b2c",
    }),
  });

  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body) as {
    text: string;
    provider: string;
    cardAction?: {
      mode: string;
      items: Array<{ productId: string; quantityDelta: number }>;
    };
  };

  assert.equal(body.provider, "bedrock");
  assert.doesNotMatch(body.text, /<card_action>/);
  assert.equal(body.cardAction?.mode, "MERGE_PRESERVE_MANUAL");
  assert.equal(body.cardAction?.items[0]?.productId, "prod_caju_w1_caixa_5kg");
  assert.equal(body.cardAction?.items[0]?.quantityDelta, 3);

  assert.equal(state.profile?.preferredFront, "b2b");
  assert.equal(state.profile?.totalInteractions, 1);
  assert.equal(savedMessages.length, 2);
});

test("Visitante anônimo responde normalmente sem tentar gravar perfil no DynamoDB", async () => {
  let profileWriteCalls = 0;

  const apiHandler = createApiGatewayChatbotHandler({
    getProfile: async () => null,
    upsertProfile: async (p) => {
      profileWriteCalls += 1;
      return p;
    },
    appendMessage: async (m) => m,
    listRecentMessages: async () => [],
    shouldUseBedrock: () => false,
    invokeBedrock: async () => "",
  });

  const res = await apiHandler({
    body: JSON.stringify({
      message: "Como chegar em Itanhaém?",
      activeFront: "b2c",
    }),
  });

  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body) as { text: string };
  assert.match(body.text, /Itanhaém/);
  assert.match(body.text, /sinuca/i);
  assert.equal(profileWriteCalls, 0);
});
