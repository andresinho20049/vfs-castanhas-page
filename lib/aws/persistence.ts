import { isDynamoEnabled, VFS_ENV } from "@/lib/services/env";

export class VfsPersistenceError extends Error {
  readonly code: string;
  readonly operation: string;
  readonly causeError?: unknown;

  constructor(operation: string, code: string, message: string, cause?: unknown) {
    super(message);
    this.name = "VfsPersistenceError";
    this.operation = operation;
    this.code = code;
    this.causeError = cause;
  }
}

const RECOVERABLE_LOCAL_AWS_ERRORS = new Set([
  "ResourceNotFoundException",
  "CredentialsProviderError",
  "UnrecognizedClientException",
  "AccessDeniedException",
  "ECONNREFUSED",
  "NetworkingError",
]);

function extractAwsErrorName(err: unknown): string {
  if (!err || typeof err !== "object") return "UnknownError";
  const maybe = err as { name?: string; code?: string; Code?: string };
  return maybe.name ?? maybe.code ?? maybe.Code ?? "UnknownError";
}

/**
 * Executa a operação real no Amazon DynamoDB (`@aws-sdk/lib-dynamodb`).
 * Quando o ambiente local ainda não possui credenciais ou tabelas provisionadas
 * (e `VFS_ALLOW_LOCAL_FALLBACK !== "false"`), faz fallback controlado com log
 * explícito para não travar o desenvolvimento local.
 */
export async function withDynamoFallback<T>(
  operation: string,
  dynamoFn: () => Promise<T>,
  fallbackFn: () => Promise<T> | T
): Promise<T> {
  if (!isDynamoEnabled()) {
    return await fallbackFn();
  }

  try {
    return await dynamoFn();
  } catch (err) {
    const errorName = extractAwsErrorName(err);
    const isRecoverable = RECOVERABLE_LOCAL_AWS_ERRORS.has(errorName);

    if (VFS_ENV.allowLocalFallback && isRecoverable) {
      console.warn(
        `[VFS DynamoDB] ${operation} falhou (${errorName}). Usando fallback local até provisionamento das tabelas.`
      );
      return await fallbackFn();
    }

    throw new VfsPersistenceError(
      operation,
      errorName,
      `Falha na persistência DynamoDB em "${operation}" (${errorName}). Verifique credenciais AWS e se a tabela foi provisionada.`,
      err
    );
  }
}
