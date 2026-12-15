import type { NextResponse } from "next/server";
import type { CommercialFront } from "@/lib/brand";
import type { CognitoTokenSet } from "@/lib/auth/cognito-client";

export const AUTH_COOKIE_NAMES = {
  idToken: "vfs_id_token",
  accessToken: "vfs_access_token",
  refreshToken: "vfs_refresh_token",
  preferredFront: "vfs_front",
  oauthPkce: "vfs_oauth_pkce",
  legacySession: "vfs_session",
} as const;

const REFRESH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const OAUTH_PKCE_MAX_AGE_SECONDS = 60 * 10;

export interface OAuthPkceCookiePayload {
  state: string;
  codeVerifier: string;
  nonce: string;
  next: string;
  front: CommercialFront;
}

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

function baseCookieOptions(maxAge: number, path = "/") {
  return {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax" as const,
    path,
    maxAge,
  };
}

export function setAuthCookies(
  response: NextResponse,
  tokens: CognitoTokenSet,
  preferredFront?: CommercialFront
): void {
  const tokenMaxAge = Math.max(60, Math.min(tokens.expiresIn || 3600, 86400));

  response.cookies.set(
    AUTH_COOKIE_NAMES.idToken,
    tokens.idToken,
    baseCookieOptions(tokenMaxAge)
  );
  response.cookies.set(
    AUTH_COOKIE_NAMES.accessToken,
    tokens.accessToken,
    baseCookieOptions(tokenMaxAge)
  );

  if (tokens.refreshToken) {
    response.cookies.set(
      AUTH_COOKIE_NAMES.refreshToken,
      tokens.refreshToken,
      baseCookieOptions(REFRESH_COOKIE_MAX_AGE_SECONDS)
    );
  }

  if (preferredFront) {
    response.cookies.set(
      AUTH_COOKIE_NAMES.preferredFront,
      preferredFront,
      baseCookieOptions(REFRESH_COOKIE_MAX_AGE_SECONDS)
    );
  }

  // Remove eventual cookie legado de sessão mockada
  response.cookies.delete(AUTH_COOKIE_NAMES.legacySession);
}

export function clearAuthCookies(response: NextResponse): void {
  const expired = baseCookieOptions(0);
  response.cookies.set(AUTH_COOKIE_NAMES.idToken, "", expired);
  response.cookies.set(AUTH_COOKIE_NAMES.accessToken, "", expired);
  response.cookies.set(AUTH_COOKIE_NAMES.refreshToken, "", expired);
  response.cookies.set(AUTH_COOKIE_NAMES.preferredFront, "", expired);
  response.cookies.set(AUTH_COOKIE_NAMES.legacySession, "", expired);
  response.cookies.set(
    AUTH_COOKIE_NAMES.oauthPkce,
    "",
    baseCookieOptions(0, "/api/auth/callback/cognito")
  );
}

export function setOAuthPkceCookie(
  response: NextResponse,
  payload: OAuthPkceCookiePayload
): void {
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString(
    "base64url"
  );
  response.cookies.set(
    AUTH_COOKIE_NAMES.oauthPkce,
    encoded,
    baseCookieOptions(OAUTH_PKCE_MAX_AGE_SECONDS, "/api/auth/callback/cognito")
  );
}

export function decodeOAuthPkceCookie(
  raw?: string
): OAuthPkceCookiePayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf-8")
    ) as Partial<OAuthPkceCookiePayload>;
    if (
      !parsed.state ||
      !parsed.codeVerifier ||
      !parsed.nonce ||
      !parsed.next
    ) {
      return null;
    }
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      nonce: parsed.nonce,
      next: parsed.next,
      front: parsed.front === "b2b" ? "b2b" : "b2c",
    };
  } catch {
    return null;
  }
}

export function clearOAuthPkceCookie(response: NextResponse): void {
  response.cookies.set(
    AUTH_COOKIE_NAMES.oauthPkce,
    "",
    baseCookieOptions(0, "/api/auth/callback/cognito")
  );
}
