export const VFS_ENV = {
  awsRegion: process.env.AWS_REGION ?? "us-east-1",
  persistenceMode:
    (process.env.VFS_PERSISTENCE_MODE as "auto" | "dynamodb" | "memory") ??
    "auto",
  allowLocalFallback: process.env.VFS_ALLOW_LOCAL_FALLBACK !== "false",
  dynamoEndpoint: process.env.VFS_DDB_ENDPOINT ?? "",
  s3: {
    bucket: process.env.VFS_S3_BUCKET ?? "vfs-castanhas-storage",
    endpoint: process.env.VFS_S3_ENDPOINT ?? "",
    publicBaseUrl: process.env.VFS_S3_PUBLIC_BASE_URL ?? "",
  },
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
    region: process.env.VFS_BEDROCK_REGION ?? process.env.AWS_REGION ?? "us-east-1",
    modelId:
      process.env.VFS_BEDROCK_MODEL_ID ?? "andresinho20049/cajuzinho",
    modelArn: process.env.VFS_BEDROCK_MODEL_ARN ?? "",
    invokeRemote: process.env.VFS_BEDROCK_INVOKE_REMOTE === "true",
    endpointUrl: process.env.VFS_BEDROCK_ENDPOINT_URL ?? "",
  },
  apiGateway: {
    chatUrl: process.env.VFS_CHAT_API_GATEWAY_URL ?? "",
    chatApiKey: process.env.VFS_CHAT_API_GATEWAY_API_KEY ?? "",
  },
  lambda: {
    notificationsFunctionName:
      process.env.VFS_LAMBDA_NOTIFICATIONS_FN ??
      "vfs-castanhas-notifications-worker",
    orderLifecycleFunctionName:
      process.env.VFS_LAMBDA_ORDER_LIFECYCLE_FN ??
      "vfs-castanhas-order-lifecycle",
    internalOpsChannelWebhook:
      process.env.VFS_INTERNAL_OPS_WEBHOOK_URL ?? "",
  },
  efipay: {
    clientId: process.env.EFIPAY_CLIENT_ID ?? "",
    clientSecret: process.env.EFIPAY_CLIENT_SECRET ?? "",
    pixKey: process.env.EFIPAY_PIX_KEY ?? "",
    sandbox: process.env.EFIPAY_SANDBOX !== "false",
    webhookSecret: process.env.EFIPAY_WEBHOOK_SECRET ?? "",
  },
} as const;

export function hasAwsCredentialsOrEndpoint(): boolean {
  return Boolean(
    process.env.VFS_DDB_ENDPOINT ||
      process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_EXECUTION_ENV ||
      process.env.AWS_WEB_IDENTITY_TOKEN_FILE
  );
}

export function isDynamoEnabled(): boolean {
  if (VFS_ENV.persistenceMode === "memory") return false;
  if (VFS_ENV.persistenceMode === "dynamodb") return true;
  return hasAwsCredentialsOrEndpoint();
}

export function isLambdaInvokeEnabled(): boolean {
  return Boolean(
    (process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_EXECUTION_ENV ||
      process.env.AWS_WEB_IDENTITY_TOKEN_FILE) &&
      process.env.VFS_LAMBDA_INVOKE_REMOTE === "true"
  );
}

export function getIntegrationStatus() {
  return {
    dynamodb: isDynamoEnabled(),
    bedrock: Boolean(
      hasAwsCredentialsOrEndpoint() && process.env.VFS_BEDROCK_MODEL_ID
    ),
    lambda: isLambdaInvokeEnabled(),
    efipay: Boolean(
      process.env.EFIPAY_CLIENT_ID && process.env.EFIPAY_CLIENT_SECRET
    ),
  };
}
