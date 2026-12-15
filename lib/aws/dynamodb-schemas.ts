import type { CreateTableCommandInput } from "@aws-sdk/client-dynamodb";
import { VFS_ENV } from "@/lib/services/env";

/**
 * Schemas declarativos das 5 tabelas exclusivas e independentes do Amazon DynamoDB.
 * Podem ser usados diretamente com `CreateTableCommand` (DynamoDB Local / scripts de
 * provisionamento) ou traduzidos para CDK/Terraform/Amplify Gen 3.
 */
export const VFS_DYNAMODB_TABLE_SCHEMAS: Record<
  keyof typeof VFS_ENV.tables,
  CreateTableCommandInput
> = {
  products: {
    TableName: VFS_ENV.tables.products,
    BillingMode: "PAY_PER_REQUEST",
    KeySchema: [
      { AttributeName: "productId", KeyType: "HASH" },
      { AttributeName: "entityType", KeyType: "RANGE" },
    ],
    AttributeDefinitions: [
      { AttributeName: "productId", AttributeType: "S" },
      { AttributeName: "entityType", AttributeType: "S" },
      { AttributeName: "slug", AttributeType: "S" },
      { AttributeName: "front", AttributeType: "S" },
      { AttributeName: "category", AttributeType: "S" },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "GSI_Slug",
        KeySchema: [{ AttributeName: "slug", KeyType: "HASH" }],
        Projection: { ProjectionType: "ALL" },
      },
      {
        IndexName: "GSI_ChannelCategory",
        KeySchema: [
          { AttributeName: "front", KeyType: "HASH" },
          { AttributeName: "category", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
    ],
  },

  orders: {
    TableName: VFS_ENV.tables.orders,
    BillingMode: "PAY_PER_REQUEST",
    KeySchema: [
      { AttributeName: "orderId", KeyType: "HASH" },
      { AttributeName: "recordType", KeyType: "RANGE" },
    ],
    AttributeDefinitions: [
      { AttributeName: "orderId", AttributeType: "S" },
      { AttributeName: "recordType", AttributeType: "S" },
      { AttributeName: "userId", AttributeType: "S" },
      { AttributeName: "createdAt", AttributeType: "S" },
      { AttributeName: "status", AttributeType: "S" },
      { AttributeName: "deliveryConfirmDeadlineAt", AttributeType: "S" },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "GSI_UserOrders",
        KeySchema: [
          { AttributeName: "userId", KeyType: "HASH" },
          { AttributeName: "createdAt", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
      {
        IndexName: "GSI_StatusDeadline",
        KeySchema: [
          { AttributeName: "status", KeyType: "HASH" },
          { AttributeName: "deliveryConfirmDeadlineAt", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
    ],
  },

  community: {
    TableName: VFS_ENV.tables.community,
    BillingMode: "PAY_PER_REQUEST",
    KeySchema: [
      { AttributeName: "postId", KeyType: "HASH" },
      { AttributeName: "itemType", KeyType: "RANGE" },
    ],
    AttributeDefinitions: [
      { AttributeName: "postId", AttributeType: "S" },
      { AttributeName: "itemType", AttributeType: "S" },
      { AttributeName: "publishStatus", AttributeType: "S" },
      { AttributeName: "createdAt", AttributeType: "S" },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "GSI_PublishedFeed",
        KeySchema: [
          { AttributeName: "publishStatus", KeyType: "HASH" },
          { AttributeName: "createdAt", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
    ],
  },

  chatbotProfile: {
    TableName: VFS_ENV.tables.chatbotProfile,
    BillingMode: "PAY_PER_REQUEST",
    KeySchema: [
      { AttributeName: "userId", KeyType: "HASH" },
      { AttributeName: "recordKey", KeyType: "RANGE" },
    ],
    AttributeDefinitions: [
      { AttributeName: "userId", AttributeType: "S" },
      { AttributeName: "recordKey", AttributeType: "S" },
      { AttributeName: "preferredFront", AttributeType: "S" },
      { AttributeName: "lastInteractionAt", AttributeType: "S" },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "GSI_PreferredFront",
        KeySchema: [
          { AttributeName: "preferredFront", KeyType: "HASH" },
          { AttributeName: "lastInteractionAt", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
    ],
  },

  notifications: {
    TableName: VFS_ENV.tables.notifications,
    BillingMode: "PAY_PER_REQUEST",
    KeySchema: [
      { AttributeName: "userId", KeyType: "HASH" },
      { AttributeName: "notificationKey", KeyType: "RANGE" },
    ],
    AttributeDefinitions: [
      { AttributeName: "userId", AttributeType: "S" },
      { AttributeName: "notificationKey", AttributeType: "S" },
      { AttributeName: "readStatusCreatedAt", AttributeType: "S" },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "GSI_UnreadByUser",
        KeySchema: [
          { AttributeName: "userId", KeyType: "HASH" },
          { AttributeName: "readStatusCreatedAt", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
    ],
  },
};
