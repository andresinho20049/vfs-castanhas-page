export const VFS_ENV = {
  awsRegion: process.env.AWS_REGION ?? "sa-east-1",
  tables: {
    products:
      process.env.VFS_DDB_TABLE_PRODUCTS ?? "vfs-catalog-products",
    orders:
      process.env.VFS_DDB_TABLE_ORDERS ?? "vfs-orders-deliveries",
    notifications:
      process.env.VFS_DDB_TABLE_NOTIFICATIONS ?? "vfs-user-notifications",
    community:
      process.env.VFS_DDB_TABLE_COMMUNITY ?? "vfs-community-posts",
    chatbotProfile:
      process.env.VFS_DDB_TABLE_CHATBOT_PROFILE ??
      "vfs-users-chatbot-profile",
  },
  bedrock: {
    modelId:
      process.env.VFS_BEDROCK_MODEL_ID ?? "andresinho20049/cajuzinho",
    endpointUrl: process.env.VFS_BEDROCK_ENDPOINT_URL ?? "",
  },
  lambda: {
    notificationsFunctionName:
      process.env.VFS_LAMBDA_NOTIFICATIONS_FN ??
      "vfs-castanhas-notifications-worker",
    internalOpsChannelWebhook:
      process.env.VFS_INTERNAL_OPS_WEBHOOK_URL ?? "",
  },
  efipay: {
    clientId: process.env.EFIPAY_CLIENT_ID ?? "",
    clientSecret: process.env.EFIPAY_CLIENT_SECRET ?? "",
    sandbox: process.env.EFIPAY_SANDBOX !== "false",
    webhookSecret: process.env.EFIPAY_WEBHOOK_SECRET ?? "",
  },
} as const;

export function getIntegrationStatus() {
  return {
    dynamodb: Boolean(
      process.env.AWS_ACCESS_KEY_ID && process.env.VFS_DDB_TABLE_PRODUCTS
    ),
    bedrock: Boolean(
      process.env.AWS_ACCESS_KEY_ID && process.env.VFS_BEDROCK_MODEL_ID
    ),
    lambda: Boolean(
      process.env.AWS_ACCESS_KEY_ID && process.env.VFS_LAMBDA_NOTIFICATIONS_FN
    ),
    efipay: Boolean(
      process.env.EFIPAY_CLIENT_ID && process.env.EFIPAY_CLIENT_SECRET
    ),
  };
}
