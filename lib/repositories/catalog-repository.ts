import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type { CatalogProduct } from "@/lib/types";
import { getDynamoDocClient } from "@/lib/aws/clients";
import { VfsPersistenceError } from "@/lib/aws/persistence";
import { VFS_ENV } from "@/lib/services/env";

type DynamoProductItem = CatalogProduct & {
  productId: string;
  entityType: "META";
};

function toDomain(item: DynamoProductItem): CatalogProduct {
  const { productId, entityType, ...rest } = item;
  void entityType;
  return { ...rest, id: rest.id ?? productId };
}

function mapDynamoError(operation: string, err: unknown): VfsPersistenceError {
  const code =
    err && typeof err === "object" && "name" in err
      ? String((err as { name: string }).name)
      : "DynamoDBError";
  return new VfsPersistenceError(
    operation,
    code,
    `Falha ao acessar a tabela DynamoDB "${VFS_ENV.tables.products}" em ${operation} (${code}). Verifique credenciais AWS e provisionamento da tabela.`,
    err
  );
}

/**
 * Repositório real de Catálogo/Produtos sobre a tabela exclusiva DynamoDB
 * `vfs-catalog-products` (sem dependência de `getMemoryStore`).
 */
export const catalogRepository = {
  async listAll(options: { includeArchived?: boolean } = {}): Promise<CatalogProduct[]> {
    try {
      const client = getDynamoDocClient();
      const res = await client.send(
        new ScanCommand({
          TableName: VFS_ENV.tables.products,
          FilterExpression: "entityType = :meta",
          ExpressionAttributeValues: { ":meta": "META" },
        })
      );

      const items = ((res.Items ?? []) as DynamoProductItem[])
        .map(toDomain)
        .filter((p) => (options.includeArchived ? true : !p.archived))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

      return items;
    } catch (err) {
      throw mapDynamoError("catalog.listAll", err);
    }
  },

  async getById(productId: string): Promise<CatalogProduct | null> {
    try {
      const client = getDynamoDocClient();
      const res = await client.send(
        new GetCommand({
          TableName: VFS_ENV.tables.products,
          Key: { productId, entityType: "META" },
        })
      );
      return res.Item ? toDomain(res.Item as DynamoProductItem) : null;
    } catch (err) {
      throw mapDynamoError("catalog.getById", err);
    }
  },

  async save(product: CatalogProduct): Promise<CatalogProduct> {
    try {
      const client = getDynamoDocClient();
      const item: DynamoProductItem = {
        ...product,
        productId: product.id,
        entityType: "META",
      };
      await client.send(
        new PutCommand({
          TableName: VFS_ENV.tables.products,
          Item: item,
        })
      );
      return product;
    } catch (err) {
      throw mapDynamoError("catalog.save", err);
    }
  },

  async archive(productId: string): Promise<CatalogProduct | null> {
    try {
      const client = getDynamoDocClient();
      const updatedAt = new Date().toISOString();
      const res = await client.send(
        new UpdateCommand({
          TableName: VFS_ENV.tables.products,
          Key: { productId, entityType: "META" },
          ConditionExpression: "attribute_exists(productId)",
          UpdateExpression:
            "SET active = :false, archived = :true, updatedAt = :updatedAt",
          ExpressionAttributeValues: {
            ":false": false,
            ":true": true,
            ":updatedAt": updatedAt,
          },
          ReturnValues: "ALL_NEW",
        })
      );
      return res.Attributes
        ? toDomain(res.Attributes as DynamoProductItem)
        : null;
    } catch (err) {
      if (
        err &&
        typeof err === "object" &&
        "name" in err &&
        (err as { name: string }).name === "ConditionalCheckFailedException"
      ) {
        return null;
      }
      throw mapDynamoError("catalog.archive", err);
    }
  },

  async remove(productId: string): Promise<boolean> {
    try {
      const client = getDynamoDocClient();
      await client.send(
        new DeleteCommand({
          TableName: VFS_ENV.tables.products,
          Key: { productId, entityType: "META" },
        })
      );
      return true;
    } catch (err) {
      throw mapDynamoError("catalog.remove", err);
    }
  },
};
