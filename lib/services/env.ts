const DEFAULT_USERNAME = process.env.VFS_USERNAME ?? "andresinho20049";
const DEFAULT_REGION = process.env.AWS_REGION ?? "us-east-1";
const DEFAULT_ENVIRONMENT = process.env.VFS_ENV_NAME ?? "preview";

/**
 * Convenção oficial de nomenclatura VFS Castanhas:
 * `$username.$region.$resource-name.$name.$environment`
 */
export function buildVfsResourceName(
  resourceType: "ddb" | "s3" | "lambda" | "apigw" | "iam",
  name: string,
  options?: { username?: string; region?: string; environment?: string }
): string {
  const username = options?.username ?? DEFAULT_USERNAME;
  const region = options?.region ?? DEFAULT_REGION;
  const environment = options?.environment ?? DEFAULT_ENVIRONMENT;
  return `${username}.${region}.${resourceType}.${name}.${environment}`;
}

/**
 * AWS Lambda `FunctionName` aceita apenas `[a-zA-Z0-9-_]` (máx. 64 caracteres).
 * Mantemos o mapeamento determinístico com hifens, preservando o nome canônico
 * pontuado nas tags e outputs da stack CloudFormation.
 */
export function buildVfsLambdaFunctionName(
  name: string,
  options?: { username?: string; region?: string; environment?: string }
): string {
  const username = options?.username ?? DEFAULT_USERNAME;
  const region = options?.region ?? DEFAULT_REGION;
  const environment = options?.environment ?? DEFAULT_ENVIRONMENT;
  return `${username}-${region}-lambda-${name}-${environment}`;
}

export const VFS_ENV = {
  username: DEFAULT_USERNAME,
  environment: DEFAULT_ENVIRONMENT,
  awsRegion: DEFAULT_REGION,
  persistenceMode:
    (process.env.VFS_PERSISTENCE_MODE as "auto" | "dynamodb" | "memory") ??
    "auto",
  allowLocalFallback: process.env.VFS_ALLOW_LOCAL_FALLBACK !== "false",
  dynamoEndpoint: process.env.VFS_DDB_ENDPOINT ?? "",
  s3: {
    bucket:
      process.env.VFS_S3_BUCKET ??
      buildVfsResourceName("s3", "vfs-castanha"),
    endpoint: process.env.VFS_S3_ENDPOINT ?? "",
    publicBaseUrl: process.env.VFS_S3_PUBLIC_BASE_URL ?? "",
  },
  tables: {
    products:
      process.env.VFS_DDB_TABLE_PRODUCTS ??
      buildVfsResourceName("ddb", "vfs-catalog-products"),
    orders:
      process.env.VFS_DDB_TABLE_ORDERS ??
      buildVfsResourceName("ddb", "vfs-orders-deliveries"),
    notifications:
      process.env.VFS_DDB_TABLE_NOTIFICATIONS ??
      buildVfsResourceName("ddb", "vfs-user-notifications"),
    community:
      process.env.VFS_DDB_TABLE_COMMUNITY ??
      buildVfsResourceName("ddb", "vfs-community-posts"),
    chatbotProfile:
      process.env.VFS_DDB_TABLE_CHATBOT_PROFILE ??
      buildVfsResourceName("ddb", "vfs-users-chatbot-profile"),
  },
  bedrock: {
    region:
      process.env.VFS_BEDROCK_REGION ?? process.env.AWS_REGION ?? DEFAULT_REGION,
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
      buildVfsLambdaFunctionName("vfs-notif-worker"),
    orderLifecycleFunctionName:
      process.env.VFS_LAMBDA_ORDER_LIFECYCLE_FN ??
      buildVfsLambdaFunctionName("vfs-order-lifecycle"),
    chatbotFunctionName:
      process.env.VFS_LAMBDA_CHATBOT_FN ??
      buildVfsLambdaFunctionName("vfs-chatbot-cajuzinho"),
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
