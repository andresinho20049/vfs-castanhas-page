import {
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";
import type { OrderRecord } from "@/lib/types";
import { getDynamoDocClient } from "@/lib/aws/clients";
import { VfsPersistenceError } from "@/lib/aws/persistence";
import { VFS_ENV } from "@/lib/services/env";

type DynamoOrderItem = OrderRecord & {
  orderId: string;
  recordType: "META";
};

function toDomain(item: DynamoOrderItem): OrderRecord {
  const { orderId, recordType, ...rest } = item;
  void recordType;
  return { ...rest, id: rest.id ?? orderId };
}

function mapDynamoError(operation: string, err: unknown): VfsPersistenceError {
  const code =
    err && typeof err === "object" && "name" in err
      ? String((err as { name: string }).name)
      : "DynamoDBError";
  return new VfsPersistenceError(
    operation,
    code,
    `Falha ao acessar a tabela DynamoDB "${VFS_ENV.tables.orders}" em ${operation} (${code}). Verifique credenciais AWS e provisionamento da tabela.`,
    err
  );
}

/**
 * Repositório real de Pedidos e Entregas sobre a tabela exclusiva DynamoDB
 * `vfs-orders-deliveries` (sem dependência de `getMemoryStore`).
 */
export const ordersRepository = {
  async listByUser(userId: string): Promise<OrderRecord[]> {
    try {
      const client = getDynamoDocClient();
      const res = await client.send(
        new QueryCommand({
          TableName: VFS_ENV.tables.orders,
          IndexName: "GSI_UserOrders",
          KeyConditionExpression: "userId = :uid",
          FilterExpression: "recordType = :meta",
          ExpressionAttributeValues: {
            ":uid": userId,
            ":meta": "META",
          },
          ScanIndexForward: false,
        })
      );
      return ((res.Items ?? []) as DynamoOrderItem[]).map(toDomain);
    } catch (err) {
      throw mapDynamoError("orders.listByUser", err);
    }
  },

  async listAll(): Promise<OrderRecord[]> {
    try {
      const client = getDynamoDocClient();
      const res = await client.send(
        new ScanCommand({
          TableName: VFS_ENV.tables.orders,
          FilterExpression: "recordType = :meta",
          ExpressionAttributeValues: { ":meta": "META" },
        })
      );
      return ((res.Items ?? []) as DynamoOrderItem[])
        .map(toDomain)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (err) {
      throw mapDynamoError("orders.listAll", err);
    }
  },

  async getById(orderId: string): Promise<OrderRecord | null> {
    try {
      const client = getDynamoDocClient();
      const res = await client.send(
        new GetCommand({
          TableName: VFS_ENV.tables.orders,
          Key: { orderId, recordType: "META" },
        })
      );
      return res.Item ? toDomain(res.Item as DynamoOrderItem) : null;
    } catch (err) {
      throw mapDynamoError("orders.getById", err);
    }
  },

  async getByChargeId(efipayChargeId: string): Promise<OrderRecord | null> {
    try {
      const client = getDynamoDocClient();
      const res = await client.send(
        new ScanCommand({
          TableName: VFS_ENV.tables.orders,
          FilterExpression: "recordType = :meta AND efipayChargeId = :cid",
          ExpressionAttributeValues: {
            ":meta": "META",
            ":cid": efipayChargeId,
          },
        })
      );
      const match = res.Items?.[0] as DynamoOrderItem | undefined;
      return match ? toDomain(match) : null;
    } catch (err) {
      throw mapDynamoError("orders.getByChargeId", err);
    }
  },

  async save(
    order: OrderRecord,
    auditEvent?: { type: string; detail: string }
  ): Promise<OrderRecord> {
    try {
      const client = getDynamoDocClient();
      const metaItem: DynamoOrderItem = {
        ...order,
        orderId: order.id,
        recordType: "META",
      };
      await client.send(
        new PutCommand({
          TableName: VFS_ENV.tables.orders,
          Item: metaItem,
        })
      );

      if (auditEvent) {
        const nowIso = new Date().toISOString();
        await client.send(
          new PutCommand({
            TableName: VFS_ENV.tables.orders,
            Item: {
              orderId: order.id,
              recordType: `EVENT#${nowIso}`,
              eventType: auditEvent.type,
              detail: auditEvent.detail,
              createdAt: nowIso,
            },
          })
        );
      }
      return order;
    } catch (err) {
      throw mapDynamoError("orders.save", err);
    }
  },

  async findExpiredShippedOrders(nowIso: string): Promise<OrderRecord[]> {
    try {
      const client = getDynamoDocClient();
      const res = await client.send(
        new QueryCommand({
          TableName: VFS_ENV.tables.orders,
          IndexName: "GSI_StatusDeadline",
          KeyConditionExpression:
            "#st = :shipped AND deliveryConfirmDeadlineAt <= :now",
          ExpressionAttributeNames: { "#st": "status" },
          ExpressionAttributeValues: {
            ":shipped": "SHIPPED",
            ":now": nowIso,
          },
        })
      );
      return ((res.Items ?? []) as DynamoOrderItem[]).map(toDomain);
    } catch (err) {
      throw mapDynamoError("orders.findExpiredShippedOrders", err);
    }
  },
};
