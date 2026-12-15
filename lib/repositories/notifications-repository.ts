import {
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type { NotificationRecord } from "@/lib/types";
import { getDynamoDocClient } from "@/lib/aws/clients";
import { VfsPersistenceError } from "@/lib/aws/persistence";
import { VFS_ENV } from "@/lib/services/env";

type DynamoNotificationItem = NotificationRecord & {
  notificationKey: string;
  createdAt: string;
  readStatusCreatedAt: string;
  sourceLambda?: string;
};

function toDomain(item: DynamoNotificationItem): NotificationRecord {
  return {
    id: item.id,
    userId: item.userId,
    kind: item.kind,
    title: item.title,
    message: item.message,
    createdAtLabel: item.createdAtLabel,
    read: item.read,
    href: item.href,
  };
}

function mapDynamoError(operation: string, err: unknown): VfsPersistenceError {
  const code =
    err && typeof err === "object" && "name" in err
      ? String((err as { name: string }).name)
      : "DynamoDBError";
  return new VfsPersistenceError(
    operation,
    code,
    `Falha ao acessar a tabela DynamoDB "${VFS_ENV.tables.notifications}" em ${operation} (${code}). Verifique credenciais AWS e provisionamento da tabela.`,
    err
  );
}

/**
 * Repositório real da caixa de notificações exclusiva por usuário no DynamoDB
 * `vfs-user-notifications` (sem dependência de `getMemoryStore`).
 */
export const notificationsRepository = {
  async listByUser(userId: string): Promise<NotificationRecord[]> {
    try {
      const client = getDynamoDocClient();
      const res = await client.send(
        new QueryCommand({
          TableName: VFS_ENV.tables.notifications,
          KeyConditionExpression: "userId = :uid",
          ExpressionAttributeValues: { ":uid": userId },
          ScanIndexForward: false,
        })
      );
      return ((res.Items ?? []) as DynamoNotificationItem[]).map(toDomain);
    } catch (err) {
      throw mapDynamoError("notifications.listByUser", err);
    }
  },

  async create(
    record: NotificationRecord,
    sourceLambda = VFS_ENV.lambda.notificationsFunctionName
  ): Promise<NotificationRecord> {
    const createdAt = new Date().toISOString();
    try {
      const client = getDynamoDocClient();
      const item: DynamoNotificationItem = {
        ...record,
        notificationKey: `NOTIF#${createdAt}#${record.id}`,
        createdAt,
        readStatusCreatedAt: `${record.read ? "READ" : "UNREAD"}#${createdAt}`,
        sourceLambda,
      };
      await client.send(
        new PutCommand({
          TableName: VFS_ENV.tables.notifications,
          Item: item,
        })
      );
      return record;
    } catch (err) {
      throw mapDynamoError("notifications.create", err);
    }
  },

  async markRead(userId: string, notificationId: string): Promise<boolean> {
    try {
      const client = getDynamoDocClient();
      const query = await client.send(
        new QueryCommand({
          TableName: VFS_ENV.tables.notifications,
          KeyConditionExpression: "userId = :uid",
          FilterExpression: "id = :nid",
          ExpressionAttributeValues: {
            ":uid": userId,
            ":nid": notificationId,
          },
        })
      );
      const match = query.Items?.[0] as DynamoNotificationItem | undefined;
      if (!match) return false;

      await client.send(
        new UpdateCommand({
          TableName: VFS_ENV.tables.notifications,
          Key: {
            userId: match.userId,
            notificationKey: match.notificationKey,
          },
          UpdateExpression:
            "SET #r = :true, readStatusCreatedAt = :readStatus",
          ExpressionAttributeNames: { "#r": "read" },
          ExpressionAttributeValues: {
            ":true": true,
            ":readStatus": `READ#${match.createdAt}`,
          },
        })
      );
      return true;
    } catch (err) {
      throw mapDynamoError("notifications.markRead", err);
    }
  },

  async markAllRead(userId: string): Promise<number> {
    try {
      const client = getDynamoDocClient();
      const query = await client.send(
        new QueryCommand({
          TableName: VFS_ENV.tables.notifications,
          IndexName: "GSI_UnreadByUser",
          KeyConditionExpression:
            "userId = :uid AND begins_with(readStatusCreatedAt, :unread)",
          ExpressionAttributeValues: {
            ":uid": userId,
            ":unread": "UNREAD#",
          },
        })
      );
      const unreadItems = (query.Items ?? []) as DynamoNotificationItem[];
      for (const item of unreadItems) {
        await client.send(
          new UpdateCommand({
            TableName: VFS_ENV.tables.notifications,
            Key: {
              userId: item.userId,
              notificationKey: item.notificationKey,
            },
            UpdateExpression:
              "SET #r = :true, readStatusCreatedAt = :readStatus",
            ExpressionAttributeNames: { "#r": "read" },
            ExpressionAttributeValues: {
              ":true": true,
              ":readStatus": `READ#${item.createdAt}`,
            },
          })
        );
      }
      return unreadItems.length;
    } catch (err) {
      throw mapDynamoError("notifications.markAllRead", err);
    }
  },
};
