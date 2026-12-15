import test from "node:test";
import assert from "node:assert/strict";
import {
  createHash,
  generateKeyPairSync,
  sign as cryptoSign,
  type KeyObject,
} from "node:crypto";
import {
  getCognitoConfig,
  sanitizeNextPath,
  type CognitoConfig,
} from "@/lib/auth/cognito-config";
import {
  buildUserSessionFromClaims,
  clearJwksCache,
  normalizeCognitoGroups,
  resolveRoleFromGroups,
  verifyCognitoJwt,
  type CognitoJwk,
  type JwksDocument,
} from "@/lib/auth/cognito-jwt";
import { CognitoAuthError, mapCognitoError } from "@/lib/auth/cognito-errors";
import { generatePkcePair } from "@/lib/auth/cognito-client";

const TEST_CONFIG: CognitoConfig = {
  ...getCognitoConfig(),
  region: "us-east-1",
  userPoolId: "us-east-1_XwSvfu9uz",
  clientId: "test-app-client-id",
  issuer: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_XwSvfu9uz",
  jwksUrl:
    "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_XwSvfu9uz/.well-known/jwks.json",
  idpEndpoint: "https://cognito-idp.us-east-1.amazonaws.com/",
  adminGroup: "Admin",
  staffOpsGroup: "staff_ops",
};

function createTestRsaKey(kid: string): {
  privateKey: KeyObject;
  jwk: CognitoJwk;
} {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const exported = publicKey.export({ format: "jwk" }) as CognitoJwk;
  return {
    privateKey,
    jwk: {
      ...exported,
      kid,
      alg: "RS256",
      use: "sig",
    },
  };
}

function signTestJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKey: KeyObject
): string {
  const h = Buffer.from(JSON.stringify(header), "utf-8").toString("base64url");
  const p = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = cryptoSign(
    "RSA-SHA256",
    Buffer.from(`${h}.${p}`, "utf-8"),
    privateKey
  ).toString("base64url");
  return `${h}.${p}.${sig}`;
}

test("verifyCognitoJwt valida id_token e access_token RS256 contra JWKS e rejeita tokens inválidos", async () => {
  clearJwksCache();
  const { privateKey, jwk } = createTestRsaKey("kid-vfs-1");
  const jwks: JwksDocument = { keys: [jwk] };
  const fetcher = async () => jwks;
  const nowMs = 1_750_000_000_000;
  const exp = Math.floor(nowMs / 1000) + 3600;

  const validIdToken = signTestJwt(
    { alg: "RS256", kid: "kid-vfs-1", typ: "JWT" },
    {
      sub: "user-sub-123",
      iss: TEST_CONFIG.issuer,
      aud: TEST_CONFIG.clientId,
      token_use: "id",
      nonce: "nonce-abc",
      exp,
      email: "gestor@vfscastanhas.com.br",
      name: "Gestor VFS",
      picture: "https://lh3.googleusercontent.com/avatar.png",
      "cognito:groups": ["Admin"],
    },
    privateKey
  );

  const claims = await verifyCognitoJwt(validIdToken, "id", {
    config: TEST_CONFIG,
    expectedNonce: "nonce-abc",
    jwksFetcher: fetcher,
    nowMs,
  });

  assert.equal(claims.sub, "user-sub-123");
  assert.equal(claims.email, "gestor@vfscastanhas.com.br");
  assert.deepEqual(claims["cognito:groups"], ["Admin"]);

  const validAccessToken = signTestJwt(
    { alg: "RS256", kid: "kid-vfs-1", typ: "JWT" },
    {
      sub: "user-sub-123",
      iss: TEST_CONFIG.issuer,
      client_id: TEST_CONFIG.clientId,
      token_use: "access",
      exp,
      "cognito:groups": ["Admin"],
    },
    privateKey
  );

  const accessClaims = await verifyCognitoJwt(validAccessToken, "access", {
    config: TEST_CONFIG,
    jwksFetcher: fetcher,
    nowMs,
  });
  assert.equal(accessClaims.client_id, TEST_CONFIG.clientId);

  // Assinatura adulterada deve falhar
  const tampered = `${validIdToken.slice(0, -4)}AAAA`;
  await assert.rejects(
    () =>
      verifyCognitoJwt(tampered, "id", {
        config: TEST_CONFIG,
        jwksFetcher: fetcher,
        nowMs,
      }),
    (err: unknown) =>
      err instanceof CognitoAuthError && err.code === "INVALID_TOKEN"
  );

  // Token expirado deve falhar com TOKEN_EXPIRED
  await assert.rejects(
    () =>
      verifyCognitoJwt(validIdToken, "id", {
        config: TEST_CONFIG,
        jwksFetcher: fetcher,
        nowMs: (exp + 60) * 1000,
      }),
    (err: unknown) =>
      err instanceof CognitoAuthError && err.code === "TOKEN_EXPIRED"
  );

  // token_use divergente deve falhar
  await assert.rejects(
    () =>
      verifyCognitoJwt(validAccessToken, "id", {
        config: TEST_CONFIG,
        jwksFetcher: fetcher,
        nowMs,
      }),
    (err: unknown) =>
      err instanceof CognitoAuthError && err.code === "INVALID_TOKEN"
  );

  // nonce divergente deve falhar
  await assert.rejects(
    () =>
      verifyCognitoJwt(validIdToken, "id", {
        config: TEST_CONFIG,
        expectedNonce: "outro-nonce",
        jwksFetcher: fetcher,
        nowMs,
      }),
    (err: unknown) =>
      err instanceof CognitoAuthError && err.code === "INVALID_TOKEN"
  );
});

test("normalizeCognitoGroups e resolveRoleFromGroups tratam Admin e staff_ops de forma case-insensitive", () => {
  const adminGroups = normalizeCognitoGroups(["admin", "STAFF_OPS"], TEST_CONFIG);
  assert.deepEqual(adminGroups, ["Admin", "staff_ops"]);
  assert.equal(resolveRoleFromGroups(adminGroups, "b2c", TEST_CONFIG), "admin");

  const staffGroups = normalizeCognitoGroups(["Staff_Ops"], TEST_CONFIG);
  assert.deepEqual(staffGroups, ["staff_ops"]);
  assert.equal(
    resolveRoleFromGroups(staffGroups, "b2c", TEST_CONFIG),
    "staff_ops"
  );

  assert.equal(resolveRoleFromGroups([], "b2b", TEST_CONFIG), "customer_b2b");
  assert.equal(resolveRoleFromGroups([], "b2c", TEST_CONFIG), "customer_b2c");

  const session = buildUserSessionFromClaims(
    {
      sub: "sub-ops-1",
      iss: TEST_CONFIG.issuer,
      exp: 9999999999,
      token_use: "id",
      email: "ops@vfscastanhas.com.br",
      name: "Operação VFS",
      "cognito:groups": ["STAFF_OPS"],
    },
    null,
    "b2b",
    TEST_CONFIG
  );
  assert.equal(session.authenticated, true);
  assert.equal(session.role, "staff_ops");
  assert.deepEqual(session.groups, ["staff_ops"]);
});

test("sanitizeNextPath bloqueia open redirects e aceita apenas rotas internas", () => {
  assert.equal(sanitizeNextPath("/console"), "/console");
  assert.equal(sanitizeNextPath("/pedidos?tab=abertos#top"), "/pedidos?tab=abertos#top");
  assert.equal(sanitizeNextPath("https://evil.example/phish"), "/pedidos");
  assert.equal(sanitizeNextPath("//evil.example/phish"), "/pedidos");
  assert.equal(sanitizeNextPath("/\\evil.example"), "/pedidos");
  assert.equal(sanitizeNextPath("javascript:alert(1)"), "/pedidos");
  assert.equal(sanitizeNextPath(""), "/pedidos");
});

test("generatePkcePair gera code_challenge S256 válido e mapCognitoError traduz erros conhecidos", () => {
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const expected = createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  assert.equal(codeChallenge, expected);

  const notConfirmed = mapCognitoError(
    "com.amazonaws.cognito.identity.idp.model#UserNotConfirmedException"
  );
  assert.equal(notConfirmed.code, "USER_NOT_CONFIRMED");
  assert.equal(notConfirmed.status, 403);

  const badCode = mapCognitoError("CodeMismatchException");
  assert.equal(badCode.code, "INVALID_CODE");
  assert.equal(badCode.status, 400);
});

test("getCognitoConfig aceita NEXT_PUBLIC_COGNITO_APP_CLIENT_ID e prioriza NEXT_PUBLIC_COGNITO_CLIENT_ID", () => {
  const prevClientId = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID;
  const prevAppClientId = process.env.NEXT_PUBLIC_COGNITO_APP_CLIENT_ID;
  const prevServerClientId = process.env.COGNITO_CLIENT_ID;
  const prevServerAppClientId = process.env.COGNITO_APP_CLIENT_ID;

  try {
    delete process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID;
    delete process.env.COGNITO_CLIENT_ID;
    delete process.env.COGNITO_APP_CLIENT_ID;
    process.env.NEXT_PUBLIC_COGNITO_APP_CLIENT_ID = "preview-app-client-123";

    assert.equal(getCognitoConfig().clientId, "preview-app-client-123");

    process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID = "primary-client-456";
    assert.equal(getCognitoConfig().clientId, "primary-client-456");
  } finally {
    if (prevClientId === undefined) delete process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID;
    else process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID = prevClientId;
    if (prevAppClientId === undefined) delete process.env.NEXT_PUBLIC_COGNITO_APP_CLIENT_ID;
    else process.env.NEXT_PUBLIC_COGNITO_APP_CLIENT_ID = prevAppClientId;
    if (prevServerClientId === undefined) delete process.env.COGNITO_CLIENT_ID;
    else process.env.COGNITO_CLIENT_ID = prevServerClientId;
    if (prevServerAppClientId === undefined) delete process.env.COGNITO_APP_CLIENT_ID;
    else process.env.COGNITO_APP_CLIENT_ID = prevServerAppClientId;
  }
});
