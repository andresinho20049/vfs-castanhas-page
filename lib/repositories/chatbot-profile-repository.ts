import {
  GetCommand,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import type {
  ChatbotMessageRecord,
  ChatbotProfileRecord,
} from "@/lib/types";
import { getDynamoDocClient } from "@/lib/aws/clients";
import { withDynamoFallback } from "@/lib/aws/persistence";
import { VFS_ENV } from "@/lib/services/env";
import { getMemoryStore } from "@/lib/services/store";

export const chatbotProfileRepository = {
  async getProfile(userId: string): Promise<ChatbotProfileRecord | null> {
    return withDynamoFallback(
      "chatbotProfile.getProfile",
      async () => {
        const client = getDynamoDocClient();
        const res = await client.send(
          new GetCommand({
            TableName: VFS_ENV.tables.chatbotProfile,
            Key: { userId, recordKey: "PROFILE" },
          })
        );
        if (!res.Item) return null;
        const { recordKey, ...rest } = res.Item as ChatbotProfileRecord & {
          recordKey: string;
        };
        void recordKey;
        return rest;
      },
      () => {
        const existing = getMemoryStore().chatbotProfiles.get(userId);
        if (!existing) return null;
        return {
          userId: existing.userId,
          preferredFront: existing.preferredFront,
          interests: [],
          recentProductIds: [],
          totalInteractions: existing.history.length,
          lastInteractionAt:
            existing.history[existing.history.length - 1]?.at ??
            new Date().toISOString(),
        };
      }
    );
  },

  async upsertProfile(
    profile: ChatbotProfileRecord
  ): Promise<ChatbotProfileRecord> {
    return withDynamoFallback(
      "chatbotProfile.upsertProfile",
      async () => {
        const client = getDynamoDocClient();
        await client.send(
          new PutCommand({
            TableName: VFS_ENV.tables.chatbotProfile,
            Item: {
              ...profile,
              recordKey: "PROFILE",
            },
          })
        );
        return profile;
      },
      () => {
        const store = getMemoryStore();
        const existing = store.chatbotProfiles.get(profile.userId) ?? {
          userId: profile.userId,
          preferredFront: profile.preferredFront,
          history: [],
        };
        existing.preferredFront = profile.preferredFront;
        store.chatbotProfiles.set(profile.userId, existing);
        return profile;
      }
    );
  },

  async appendMessage(
    msg: ChatbotMessageRecord
  ): Promise<ChatbotMessageRecord> {
    return withDynamoFallback(
      "chatbotProfile.appendMessage",
      async () => {
        const client = getDynamoDocClient();
        await client.send(
          new PutCommand({
            TableName: VFS_ENV.tables.chatbotProfile,
            Item: {
              ...msg,
              recordKey: `MSG#${msg.createdAt}#${msg.messageId}`,
            },
          })
        );
        return msg;
      },
      () => {
        const store = getMemoryStore();
        const existing = store.chatbotProfiles.get(msg.userId) ?? {
          userId: msg.userId,
          preferredFront: "b2c" as const,
          history: [],
        };
        existing.history.push({
          sender: msg.sender,
          text: msg.text,
          at: msg.createdAt,
        });
        store.chatbotProfiles.set(msg.userId, existing);
        return msg;
      }
    );
  },

  async listRecentMessages(
    userId: string,
    limit = 20
  ): Promise<ChatbotMessageRecord[]> {
    return withDynamoFallback(
      "chatbotProfile.listRecentMessages",
      async () => {
        const client = getDynamoDocClient();
        const res = await client.send(
          new QueryCommand({
            TableName: VFS_ENV.tables.chatbotProfile,
            KeyConditionExpression:
              "userId = :uid AND begins_with(recordKey, :prefix)",
            ExpressionAttributeValues: {
              ":uid": userId,
              ":prefix": "MSG#",
            },
            ScanIndexForward: false,
            Limit: limit,
          })
        );
        return (res.Items ?? []) as ChatbotMessageRecord[];
      },
      () => {
        const existing = getMemoryStore().chatbotProfiles.get(userId);
        return (existing?.history ?? []).slice(-limit).map((h, i) => ({
          userId,
          messageId: `mem_${i}`,
          sender: h.sender,
          text: h.text,
          createdAt: h.at,
        }));
      }
    );
  },
};
