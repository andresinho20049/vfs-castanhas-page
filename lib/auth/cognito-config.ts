import { CognitoAuthError } from "@/lib/auth/cognito-errors";

export const DEFAULT_COGNITO_REGION = "us-east-1";
export const DEFAULT_COGNITO_USER_POOL_ID = "us-east-1_XwSvfu9uz";

export interface CognitoConfig {
  region: string;
  userPoolId: string;
  clientId: string;
  clientSecret: string;
  domain: string;
  redirectSignIn: string;
  redirectSignOut: string;
  adminGroup: string;
  staffOpsGroup: string;
  issuer: string;
  jwksUrl: string;
  idpEndpoint: string;
}

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
}

export function getCognitoConfig(): CognitoConfig {
  const region = (
    process.env.NEXT_PUBLIC_COGNITO_REGION ||
    process.env.COGNITO_REGION ||
    DEFAULT_COGNITO_REGION
  ).trim();

  const userPoolId = (
    process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID ||
    process.env.COGNITO_USER_POOL_ID ||
    DEFAULT_COGNITO_USER_POOL_ID
  ).trim();

  const clientId = (
    process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID ||
    process.env.NEXT_PUBLIC_COGNITO_APP_CLIENT_ID ||
    process.env.COGNITO_CLIENT_ID ||
    process.env.COGNITO_APP_CLIENT_ID ||
    ""
  ).trim();

  const clientSecret = (process.env.COGNITO_CLIENT_SECRET || "").trim();

  const domain = normalizeDomain(
    process.env.NEXT_PUBLIC_COGNITO_DOMAIN || process.env.COGNITO_DOMAIN || ""
  );

  const redirectSignIn = (
    process.env.NEXT_PUBLIC_COGNITO_REDIRECT_SIGN_IN ||
    process.env.COGNITO_REDIRECT_SIGN_IN ||
    ""
  ).trim();

  const redirectSignOut = (
    process.env.NEXT_PUBLIC_COGNITO_REDIRECT_SIGN_OUT ||
    process.env.COGNITO_REDIRECT_SIGN_OUT ||
    ""
  ).trim();

  const adminGroup = (process.env.COGNITO_ADMIN_GROUP || "Admin").trim();
  const staffOpsGroup = (
    process.env.COGNITO_STAFF_OPS_GROUP || "staff_ops"
  ).trim();

  const issuer = `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`;
  const jwksUrl = `${issuer}/.well-known/jwks.json`;
  const idpEndpoint = `https://cognito-idp.${region}.amazonaws.com/`;

  return {
    region,
    userPoolId,
    clientId,
    clientSecret,
    domain,
    redirectSignIn,
    redirectSignOut,
    adminGroup,
    staffOpsGroup,
    issuer,
    jwksUrl,
    idpEndpoint,
  };
}

export function assertCognitoClientConfig(
  config: CognitoConfig = getCognitoConfig()
): CognitoConfig {
  const missing: string[] = [];
  if (!config.region) missing.push("NEXT_PUBLIC_COGNITO_REGION");
  if (!config.userPoolId) missing.push("NEXT_PUBLIC_COGNITO_USER_POOL_ID");
  if (!config.clientId) {
    missing.push(
      "NEXT_PUBLIC_COGNITO_CLIENT_ID (ou NEXT_PUBLIC_COGNITO_APP_CLIENT_ID)"
    );
  }

  if (missing.length > 0) {
    throw new CognitoAuthError(
      "CONFIG_MISSING",
      503,
      `Configuração do Amazon Cognito pendente. Defina as variáveis de ambiente: ${missing.join(", ")}.`
    );
  }
  return config;
}

export function assertCognitoOAuthConfig(
  config: CognitoConfig = getCognitoConfig()
): CognitoConfig {
  assertCognitoClientConfig(config);
  if (!config.domain) {
    throw new CognitoAuthError(
      "CONFIG_MISSING",
      503,
      "Configuração OAuth do Cognito pendente. Defina NEXT_PUBLIC_COGNITO_DOMAIN (ex.: <prefixo>.auth.us-east-1.amazoncognito.com)."
    );
  }
  return config;
}

export function resolveRedirectSignIn(
  requestUrl: string,
  config: CognitoConfig = getCognitoConfig()
): string {
  if (config.redirectSignIn) {
    return config.redirectSignIn;
  }
  const origin = new URL(requestUrl).origin;
  return `${origin}/api/auth/callback/cognito`;
}

export function resolveRedirectSignOut(
  requestUrl: string,
  config: CognitoConfig = getCognitoConfig()
): string {
  if (config.redirectSignOut) {
    return config.redirectSignOut;
  }
  return new URL(requestUrl).origin;
}

/**
 * Valida o parâmetro `next` contra open redirect.
 * Aceita apenas caminhos relativos internos iniciados por uma única `/`.
 */
export function sanitizeNextPath(
  rawNext?: string | null,
  fallback = "/pedidos"
): string {
  if (!rawNext) return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\r\n\t]/.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed, "https://vfscastanhas.local");
    if (parsed.origin !== "https://vfscastanhas.local") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
