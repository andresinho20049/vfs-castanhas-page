import { createHash, createHmac, randomBytes } from "node:crypto";
import {
  assertCognitoClientConfig,
  assertCognitoOAuthConfig,
  getCognitoConfig,
  type CognitoConfig,
} from "@/lib/auth/cognito-config";
import { CognitoAuthError, mapCognitoError } from "@/lib/auth/cognito-errors";

export interface CognitoTokenSet {
  idToken: string;
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
}

export interface CognitoAuthResult {
  tokens?: CognitoTokenSet;
  challengeName?: string;
  session?: string;
  challengeParameters?: Record<string, string>;
}

interface RawAuthResponse {
  AuthenticationResult?: {
    IdToken?: string;
    AccessToken?: string;
    RefreshToken?: string;
    ExpiresIn?: number;
  };
  ChallengeName?: string;
  Session?: string;
  ChallengeParameters?: Record<string, string>;
}

export function computeSecretHash(
  username: string,
  clientId: string,
  clientSecret: string
): string {
  return createHmac("sha256", clientSecret)
    .update(`${username}${clientId}`)
    .digest("base64");
}

function withOptionalSecretHash(
  username: string,
  config: CognitoConfig
): { SECRET_HASH?: string } {
  if (!config.clientSecret) return {};
  return {
    SECRET_HASH: computeSecretHash(username, config.clientId, config.clientSecret),
  };
}

async function cognitoIdpRequest<TResponse>(
  action: string,
  payload: Record<string, unknown>,
  config: CognitoConfig = assertCognitoClientConfig()
): Promise<TResponse> {
  const res = await fetch(config.idpEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-amz-json-1.1",
      "X-Amz-Target": `AWSCognitoIdentityProviderService.${action}`,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    __type?: string;
    message?: string;
    Message?: string;
  } & TResponse;

  if (!res.ok) {
    throw mapCognitoError(data.__type, data.message || data.Message);
  }

  return data;
}

function parseAuthResponse(raw: RawAuthResponse): CognitoAuthResult {
  if (raw.AuthenticationResult?.IdToken && raw.AuthenticationResult?.AccessToken) {
    return {
      tokens: {
        idToken: raw.AuthenticationResult.IdToken,
        accessToken: raw.AuthenticationResult.AccessToken,
        refreshToken: raw.AuthenticationResult.RefreshToken,
        expiresIn: raw.AuthenticationResult.ExpiresIn ?? 3600,
      },
    };
  }
  return {
    challengeName: raw.ChallengeName,
    session: raw.Session,
    challengeParameters: raw.ChallengeParameters,
  };
}

export async function initiateEmailPasswordAuth(
  email: string,
  password: string
): Promise<CognitoAuthResult> {
  const config = assertCognitoClientConfig();
  const normalizedEmail = email.trim().toLowerCase();

  const raw = await cognitoIdpRequest<RawAuthResponse>(
    "InitiateAuth",
    {
      AuthFlow: "USER_PASSWORD_AUTH",
      ClientId: config.clientId,
      AuthParameters: {
        USERNAME: normalizedEmail,
        PASSWORD: password,
        ...withOptionalSecretHash(normalizedEmail, config),
      },
    },
    config
  );

  return parseAuthResponse(raw);
}

export async function respondToAuthChallenge(params: {
  challengeName: string;
  session: string;
  username: string;
  responses: Record<string, string>;
}): Promise<CognitoAuthResult> {
  const config = assertCognitoClientConfig();
  const username = params.username.trim();

  const raw = await cognitoIdpRequest<RawAuthResponse>(
    "RespondToAuthChallenge",
    {
      ClientId: config.clientId,
      ChallengeName: params.challengeName,
      Session: params.session,
      ChallengeResponses: {
        USERNAME: username,
        ...params.responses,
        ...withOptionalSecretHash(username, config),
      },
    },
    config
  );

  return parseAuthResponse(raw);
}

export async function associateSoftwareToken(params: {
  session?: string;
  accessToken?: string;
}): Promise<{ secretCode: string; session?: string }> {
  const config = assertCognitoClientConfig();
  const payload: Record<string, string> = {};
  if (params.session) payload.Session = params.session;
  if (params.accessToken) payload.AccessToken = params.accessToken;

  const data = await cognitoIdpRequest<{
    SecretCode?: string;
    Session?: string;
  }>("AssociateSoftwareToken", payload, config);

  if (!data.SecretCode) {
    throw new CognitoAuthError(
      "COGNITO_ERROR",
      502,
      "Cognito não retornou o segredo TOTP para configuração do autenticador."
    );
  }

  return { secretCode: data.SecretCode, session: data.Session };
}

export function buildTotpOtpauthUri(
  email: string,
  secretCode: string,
  issuer = "VFS Castanhas"
): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const encodedIssuer = encodeURIComponent(issuer);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secretCode)}&issuer=${encodedIssuer}`;
}

export async function verifySoftwareToken(params: {
  session?: string;
  accessToken?: string;
  userCode: string;
  friendlyDeviceName?: string;
}): Promise<{ status: string; session?: string }> {
  const config = assertCognitoClientConfig();
  const payload: Record<string, string> = {
    UserCode: params.userCode.trim(),
  };
  if (params.session) payload.Session = params.session;
  if (params.accessToken) payload.AccessToken = params.accessToken;
  if (params.friendlyDeviceName) {
    payload.FriendlyDeviceName = params.friendlyDeviceName.trim();
  }

  const data = await cognitoIdpRequest<{
    Status?: string;
    Session?: string;
  }>("VerifySoftwareToken", payload, config);

  return {
    status: data.Status ?? "ERROR",
    session: data.Session,
  };
}

export async function refreshCognitoTokens(
  refreshToken: string,
  usernameForSecretHash?: string
): Promise<CognitoTokenSet> {
  const config = assertCognitoClientConfig();
  const authParameters: Record<string, string> = {
    REFRESH_TOKEN: refreshToken,
  };
  if (config.clientSecret && usernameForSecretHash) {
    authParameters.SECRET_HASH = computeSecretHash(
      usernameForSecretHash,
      config.clientId,
      config.clientSecret
    );
  }

  const raw = await cognitoIdpRequest<RawAuthResponse>(
    "InitiateAuth",
    {
      AuthFlow: "REFRESH_TOKEN_AUTH",
      ClientId: config.clientId,
      AuthParameters: authParameters,
    },
    config
  );

  const parsed = parseAuthResponse(raw);
  if (!parsed.tokens) {
    throw new CognitoAuthError(
      "TOKEN_EXPIRED",
      401,
      "Não foi possível renovar a sessão. Faça login novamente."
    );
  }

  return {
    ...parsed.tokens,
    refreshToken: parsed.tokens.refreshToken ?? refreshToken,
  };
}

export async function signUpUser(params: {
  email: string;
  password: string;
  name?: string;
}): Promise<{ userSub?: string; userConfirmed: boolean }> {
  const config = assertCognitoClientConfig();
  const email = params.email.trim().toLowerCase();

  const userAttributes: Array<{ Name: string; Value: string }> = [
    { Name: "email", Value: email },
  ];
  if (params.name?.trim()) {
    userAttributes.push({ Name: "name", Value: params.name.trim() });
  }

  const data = await cognitoIdpRequest<{
    UserSub?: string;
    UserConfirmed?: boolean;
  }>(
    "SignUp",
    {
      ClientId: config.clientId,
      Username: email,
      Password: params.password,
      UserAttributes: userAttributes,
      ...(config.clientSecret
        ? {
            SecretHash: computeSecretHash(
              email,
              config.clientId,
              config.clientSecret
            ),
          }
        : {}),
    },
    config
  );

  return {
    userSub: data.UserSub,
    userConfirmed: Boolean(data.UserConfirmed),
  };
}

export async function confirmSignUpUser(params: {
  email: string;
  code: string;
}): Promise<void> {
  const config = assertCognitoClientConfig();
  const email = params.email.trim().toLowerCase();

  await cognitoIdpRequest<Record<string, never>>(
    "ConfirmSignUp",
    {
      ClientId: config.clientId,
      Username: email,
      ConfirmationCode: params.code.trim(),
      ...(config.clientSecret
        ? {
            SecretHash: computeSecretHash(
              email,
              config.clientId,
              config.clientSecret
            ),
          }
        : {}),
    },
    config
  );
}

export async function resendConfirmationCode(email: string): Promise<void> {
  const config = assertCognitoClientConfig();
  const normalized = email.trim().toLowerCase();

  await cognitoIdpRequest<Record<string, never>>(
    "ResendConfirmationCode",
    {
      ClientId: config.clientId,
      Username: normalized,
      ...(config.clientSecret
        ? {
            SecretHash: computeSecretHash(
              normalized,
              config.clientId,
              config.clientSecret
            ),
          }
        : {}),
    },
    config
  );
}

export async function startForgotPassword(email: string): Promise<void> {
  const config = assertCognitoClientConfig();
  const normalized = email.trim().toLowerCase();

  await cognitoIdpRequest<Record<string, never>>(
    "ForgotPassword",
    {
      ClientId: config.clientId,
      Username: normalized,
      ...(config.clientSecret
        ? {
            SecretHash: computeSecretHash(
              normalized,
              config.clientId,
              config.clientSecret
            ),
          }
        : {}),
    },
    config
  );
}

export async function confirmForgotPassword(params: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<void> {
  const config = assertCognitoClientConfig();
  const normalized = params.email.trim().toLowerCase();

  await cognitoIdpRequest<Record<string, never>>(
    "ConfirmForgotPassword",
    {
      ClientId: config.clientId,
      Username: normalized,
      ConfirmationCode: params.code.trim(),
      Password: params.newPassword,
      ...(config.clientSecret
        ? {
            SecretHash: computeSecretHash(
              normalized,
              config.clientId,
              config.clientSecret
            ),
          }
        : {}),
    },
    config
  );
}

export async function globalSignOut(accessToken: string): Promise<void> {
  const config = getCognitoConfig();
  if (!config.clientId || !accessToken) return;
  try {
    await cognitoIdpRequest<Record<string, never>>(
      "GlobalSignOut",
      { AccessToken: accessToken },
      config
    );
  } catch {
    // Logout local deve sempre limpar cookies mesmo se o token já expirou
  }
}

export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  const config = getCognitoConfig();
  if (!config.clientId || !refreshToken) return;
  try {
    await cognitoIdpRequest<Record<string, never>>(
      "RevokeToken",
      {
        Token: refreshToken,
        ClientId: config.clientId,
        ...(config.clientSecret ? { ClientSecret: config.clientSecret } : {}),
      },
      config
    );
  } catch {
    // Best-effort
  }
}

// =============================================================================
// OAuth 2.0 + PKCE (Login com Conta Google via Hosted UI do Cognito)
// =============================================================================

export function generateRandomToken(byteLength = 24): string {
  return randomBytes(byteLength).toString("base64url");
}

export function generatePkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
} {
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function buildGoogleAuthorizeUrl(params: {
  state: string;
  codeChallenge: string;
  nonce: string;
  redirectUri: string;
}): string {
  const config = assertCognitoOAuthConfig();
  const url = new URL(`https://${config.domain}/oauth2/authorize`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("identity_provider", "Google");
  url.searchParams.set("state", params.state);
  url.searchParams.set("nonce", params.nonce);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export function buildCognitoLogoutUrl(logoutRedirectUri: string): string | null {
  const config = getCognitoConfig();
  if (!config.domain || !config.clientId) return null;
  const url = new URL(`https://${config.domain}/logout`);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("logout_uri", logoutRedirectUri);
  return url.toString();
}

export async function exchangeAuthorizationCode(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<CognitoTokenSet> {
  const config = assertCognitoOAuthConfig();
  const tokenEndpoint = `https://${config.domain}/oauth2/token`;

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: config.clientId,
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  if (config.clientSecret) {
    const basic = Buffer.from(
      `${config.clientId}:${config.clientSecret}`,
      "utf-8"
    ).toString("base64");
    headers.Authorization = `Basic ${basic}`;
  }

  const res = await fetch(tokenEndpoint, {
    method: "POST",
    headers,
    body: body.toString(),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    id_token?: string;
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.id_token || !data.access_token) {
    throw new CognitoAuthError(
      "OAUTH_EXCHANGE_FAILED",
      401,
      data.error_description ||
        data.error ||
        "Não foi possível concluir o login com Google no Cognito."
    );
  }

  return {
    idToken: data.id_token,
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in ?? 3600,
  };
}
