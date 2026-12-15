export type CognitoErrorCode =
  | "CONFIG_MISSING"
  | "INVALID_CREDENTIALS"
  | "USER_NOT_CONFIRMED"
  | "INVALID_CODE"
  | "EXPIRED_CODE"
  | "USER_EXISTS"
  | "INVALID_PASSWORD"
  | "PASSWORD_RESET_REQUIRED"
  | "RATE_LIMITED"
  | "MFA_NOT_CONFIGURED"
  | "INVALID_TOTP_CODE"
  | "INVALID_PARAMETER"
  | "INVALID_TOKEN"
  | "TOKEN_EXPIRED"
  | "OAUTH_STATE_MISMATCH"
  | "OAUTH_EXCHANGE_FAILED"
  | "COGNITO_ERROR";

export class CognitoAuthError extends Error {
  readonly code: CognitoErrorCode;
  readonly status: number;
  readonly awsType?: string;

  constructor(
    code: CognitoErrorCode,
    status: number,
    message: string,
    awsType?: string
  ) {
    super(message);
    this.name = "CognitoAuthError";
    this.code = code;
    this.status = status;
    this.awsType = awsType;
  }
}

function normalizeAwsErrorType(rawType?: string): string {
  if (!rawType) return "";
  const afterHash = rawType.includes("#") ? rawType.split("#").pop() ?? "" : rawType;
  return afterHash.split(":")[0].trim();
}

export function mapCognitoError(
  rawType?: string,
  rawMessage?: string
): CognitoAuthError {
  const type = normalizeAwsErrorType(rawType);

  switch (type) {
    case "NotAuthorizedException":
    case "UserNotFoundException":
      return new CognitoAuthError(
        "INVALID_CREDENTIALS",
        401,
        "E-mail ou senha incorretos, ou sessão de autenticação expirada.",
        type
      );

    case "UserNotConfirmedException":
      return new CognitoAuthError(
        "USER_NOT_CONFIRMED",
        403,
        "Sua conta ainda não foi confirmada. Informe o código enviado para o seu e-mail.",
        type
      );

    case "CodeMismatchException":
      return new CognitoAuthError(
        "INVALID_CODE",
        400,
        "Código de verificação incorreto. Confira o código e tente novamente.",
        type
      );

    case "ExpiredCodeException":
      return new CognitoAuthError(
        "EXPIRED_CODE",
        400,
        "O código de verificação expirou. Solicite um novo código.",
        type
      );

    case "UsernameExistsException":
      return new CognitoAuthError(
        "USER_EXISTS",
        409,
        "Já existe uma conta cadastrada com este e-mail.",
        type
      );

    case "InvalidPasswordException":
      return new CognitoAuthError(
        "INVALID_PASSWORD",
        400,
        "A senha não atende aos requisitos mínimos de segurança (mínimo de caracteres, maiúsculas, minúsculas, números ou símbolos).",
        type
      );

    case "PasswordResetRequiredException":
      return new CognitoAuthError(
        "PASSWORD_RESET_REQUIRED",
        403,
        "É necessário redefinir sua senha antes de entrar.",
        type
      );

    case "TooManyRequestsException":
    case "LimitExceededException":
    case "TooManyFailedAttemptsException":
      return new CognitoAuthError(
        "RATE_LIMITED",
        429,
        "Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.",
        type
      );

    case "SoftwareTokenMFANotFoundException":
      return new CognitoAuthError(
        "MFA_NOT_CONFIGURED",
        400,
        "Aplicativo autenticador (TOTP) ainda não configurado para esta conta.",
        type
      );

    case "EnableSoftwareTokenMFAException":
      return new CognitoAuthError(
        "INVALID_TOTP_CODE",
        400,
        "Código do aplicativo autenticador (TOTP) inválido. Tente o código atual.",
        type
      );

    case "InvalidParameterException":
    case "InvalidLambdaResponseException":
      return new CognitoAuthError(
        "INVALID_PARAMETER",
        400,
        rawMessage || "Parâmetros de autenticação inválidos.",
        type
      );

    default:
      return new CognitoAuthError(
        "COGNITO_ERROR",
        502,
        rawMessage || "Não foi possível concluir a autenticação no Amazon Cognito.",
        type || undefined
      );
  }
}

export function toAuthErrorResponseBody(error: unknown): {
  status: number;
  body: { error: string; code: CognitoErrorCode };
} {
  if (error instanceof CognitoAuthError) {
    return {
      status: error.status,
      body: { error: error.message, code: error.code },
    };
  }
  return {
    status: 500,
    body: {
      error: "Erro interno ao processar autenticação.",
      code: "COGNITO_ERROR",
    },
  };
}
