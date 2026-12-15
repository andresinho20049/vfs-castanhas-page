import { createPublicKey, verify as cryptoVerify, type JsonWebKey } from "node:crypto";
import type { CommercialFront, UserRole } from "@/lib/brand";
import type { UserSession } from "@/lib/types";
import { getCognitoConfig, type CognitoConfig } from "@/lib/auth/cognito-config";
import { CognitoAuthError } from "@/lib/auth/cognito-errors";

export type CognitoTokenUse = "id" | "access";

export interface CognitoJwtHeader {
  alg: string;
  kid: string;
  typ?: string;
}

export interface CognitoJwtClaims {
  sub: string;
  iss: string;
  exp: number;
  iat?: number;
  nbf?: number;
  token_use: CognitoTokenUse;
  aud?: string | string[];
  client_id?: string;
  nonce?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  "cognito:username"?: string;
  "cognito:groups"?: string[];
  username?: string;
  [key: string]: unknown;
}

export interface CognitoJwk extends JsonWebKey {
  kid: string;
  kty: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
}

export interface JwksDocument {
  keys: CognitoJwk[];
}

export type JwksFetcher = (jwksUrl: string) => Promise<JwksDocument>;

const JWKS_CACHE_TTL_MS = 10 * 60 * 1000;
const CLOCK_SKEW_SECONDS = 5;

const jwksCache = new Map<
  string,
  { fetchedAt: number; keys: Map<string, CognitoJwk> }
>();

export function clearJwksCache(): void {
  jwksCache.clear();
}

async function defaultJwksFetcher(jwksUrl: string): Promise<JwksDocument> {
  const res = await fetch(jwksUrl, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      502,
      `Falha ao consultar JWKS do Cognito (HTTP ${res.status}).`
    );
  }
  const doc = (await res.json()) as Partial<JwksDocument>;
  if (!doc || !Array.isArray(doc.keys)) {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      502,
      "Documento JWKS retornado pelo Cognito é inválido."
    );
  }
  return { keys: doc.keys };
}

async function getJwkForKid(
  jwksUrl: string,
  kid: string,
  fetcher: JwksFetcher,
  nowMs: number
): Promise<CognitoJwk | null> {
  const cached = jwksCache.get(jwksUrl);
  if (cached && nowMs - cached.fetchedAt < JWKS_CACHE_TTL_MS) {
    const found = cached.keys.get(kid);
    if (found) return found;
  }

  // Atualiza o cache (também trata rotação de chaves quando `kid` é desconhecido)
  const doc = await fetcher(jwksUrl);
  const keyMap = new Map<string, CognitoJwk>();
  for (const key of doc.keys) {
    if (key.kid && key.kty === "RSA") {
      keyMap.set(key.kid, key);
    }
  }
  jwksCache.set(jwksUrl, { fetchedAt: nowMs, keys: keyMap });
  return keyMap.get(kid) ?? null;
}

function decodeBase64UrlJson<T>(segment: string, label: string): T {
  try {
    const json = Buffer.from(segment, "base64url").toString("utf-8");
    return JSON.parse(json) as T;
  } catch {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      401,
      `Token JWT malformado (${label}).`
    );
  }
}

export interface VerifyJwtOptions {
  config?: CognitoConfig;
  expectedNonce?: string;
  jwksFetcher?: JwksFetcher;
  nowMs?: number;
}

/**
 * Valida estritamente um JWT (`id_token` ou `access_token`) contra o JWKS
 * oficial do User Pool Cognito: assinatura RS256, `exp`, `nbf`, `iss`,
 * `token_use` e `aud` / `client_id`.
 */
export async function verifyCognitoJwt(
  token: string,
  expectedTokenUse: CognitoTokenUse,
  options: VerifyJwtOptions = {}
): Promise<CognitoJwtClaims> {
  if (!token || typeof token !== "string") {
    throw new CognitoAuthError("INVALID_TOKEN", 401, "Token JWT ausente.");
  }

  const config = options.config ?? getCognitoConfig();
  if (!config.clientId) {
    throw new CognitoAuthError(
      "CONFIG_MISSING",
      503,
      "NEXT_PUBLIC_COGNITO_CLIENT_ID não configurado para validação de tokens."
    );
  }

  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) {
    throw new CognitoAuthError("INVALID_TOKEN", 401, "Formato de JWT inválido.");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<CognitoJwtHeader>(headerB64, "header");

  if (header.alg !== "RS256" || !header.kid) {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      401,
      "Algoritmo ou identificador de chave (kid) do JWT não suportado."
    );
  }

  const nowMs = options.nowMs ?? Date.now();
  const fetcher = options.jwksFetcher ?? defaultJwksFetcher;
  const jwk = await getJwkForKid(config.jwksUrl, header.kid, fetcher, nowMs);

  if (!jwk || (jwk.use && jwk.use !== "sig")) {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      401,
      "Chave pública (JWKS) correspondente ao token não encontrada."
    );
  }

  const publicKey = createPublicKey({ key: jwk, format: "jwk" });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf-8");
  const signature = Buffer.from(signatureB64, "base64url");

  const signatureValid = cryptoVerify(
    "RSA-SHA256",
    signingInput,
    publicKey,
    signature
  );
  if (!signatureValid) {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      401,
      "Assinatura criptográfica do token JWT inválida."
    );
  }

  const claims = decodeBase64UrlJson<CognitoJwtClaims>(payloadB64, "payload");
  const nowSeconds = Math.floor(nowMs / 1000);

  if (!claims.sub || typeof claims.sub !== "string") {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      401,
      "Claim 'sub' ausente no token JWT."
    );
  }

  if (claims.iss !== config.issuer) {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      401,
      "Emissor (iss) do token não corresponde ao User Pool configurado."
    );
  }

  if (typeof claims.exp !== "number" || nowSeconds >= claims.exp + CLOCK_SKEW_SECONDS) {
    throw new CognitoAuthError("TOKEN_EXPIRED", 401, "Token de sessão expirado.");
  }

  if (
    typeof claims.nbf === "number" &&
    nowSeconds + CLOCK_SKEW_SECONDS < claims.nbf
  ) {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      401,
      "Token JWT ainda não é válido (nbf)."
    );
  }

  if (claims.token_use !== expectedTokenUse) {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      401,
      `Tipo de token inválido (esperado '${expectedTokenUse}').`
    );
  }

  if (expectedTokenUse === "id") {
    const audMatches = Array.isArray(claims.aud)
      ? claims.aud.includes(config.clientId)
      : claims.aud === config.clientId;
    if (!audMatches) {
      throw new CognitoAuthError(
        "INVALID_TOKEN",
        401,
        "Audiência (aud) do id_token não corresponde ao App Client."
      );
    }
    if (options.expectedNonce && claims.nonce !== options.expectedNonce) {
      throw new CognitoAuthError(
        "INVALID_TOKEN",
        401,
        "Nonce do id_token não corresponde à solicitação OAuth."
      );
    }
  } else {
    if (claims.client_id !== config.clientId) {
      throw new CognitoAuthError(
        "INVALID_TOKEN",
        401,
        "client_id do access_token não corresponde ao App Client."
      );
    }
  }

  return claims;
}

/**
 * Normaliza grupos de `cognito:groups` de forma case-insensitive para garantir
 * compatibilidade com `Admin` (já existente no User Pool) e `staff_ops`.
 */
export function normalizeCognitoGroups(
  rawGroups: unknown,
  config: Pick<CognitoConfig, "adminGroup" | "staffOpsGroup"> = getCognitoConfig()
): string[] {
  if (!Array.isArray(rawGroups)) return [];

  const adminLower = config.adminGroup.toLowerCase();
  const staffLower = config.staffOpsGroup.toLowerCase();
  const normalized = new Set<string>();

  for (const entry of rawGroups) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (lower === adminLower || lower === "admin") {
      normalized.add(config.adminGroup);
    } else if (lower === staffLower || lower === "staff_ops") {
      normalized.add(config.staffOpsGroup);
    } else {
      normalized.add(trimmed);
    }
  }

  return Array.from(normalized);
}

export function resolveRoleFromGroups(
  groups: string[],
  preferredFront: CommercialFront = "b2c",
  config: Pick<CognitoConfig, "adminGroup" | "staffOpsGroup"> = getCognitoConfig()
): UserRole {
  const lowerSet = new Set(groups.map((g) => g.toLowerCase()));
  if (lowerSet.has(config.adminGroup.toLowerCase()) || lowerSet.has("admin")) {
    return "admin";
  }
  if (
    lowerSet.has(config.staffOpsGroup.toLowerCase()) ||
    lowerSet.has("staff_ops")
  ) {
    return "staff_ops";
  }
  return preferredFront === "b2b" ? "customer_b2b" : "customer_b2c";
}

export function buildUserSessionFromClaims(
  idClaims: CognitoJwtClaims,
  accessClaims?: CognitoJwtClaims | null,
  preferredFront?: CommercialFront,
  config: Pick<CognitoConfig, "adminGroup" | "staffOpsGroup"> = getCognitoConfig()
): UserSession {
  const mergedRawGroups = [
    ...(Array.isArray(idClaims["cognito:groups"])
      ? idClaims["cognito:groups"]
      : []),
    ...(Array.isArray(accessClaims?.["cognito:groups"])
      ? accessClaims["cognito:groups"]
      : []),
  ];
  const groups = normalizeCognitoGroups(mergedRawGroups, config);
  const front: CommercialFront = preferredFront === "b2b" ? "b2b" : "b2c";
  const role = resolveRoleFromGroups(groups, front, config);

  const displayName =
    idClaims.name?.trim() ||
    [idClaims.given_name, idClaims.family_name]
      .filter((part): part is string => Boolean(part?.trim()))
      .join(" ") ||
    idClaims.email?.split("@")[0] ||
    "Cliente VFS";

  return {
    authenticated: true,
    userId: idClaims.sub,
    name: displayName,
    email: idClaims.email,
    picture: idClaims.picture,
    groups,
    role,
    preferredFront: front,
  };
}
