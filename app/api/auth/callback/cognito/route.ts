import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { exchangeAuthorizationCode } from "@/lib/auth/cognito-client";
import {
  resolveRedirectSignIn,
  sanitizeNextPath,
} from "@/lib/auth/cognito-config";
import {
  AUTH_COOKIE_NAMES,
  clearOAuthPkceCookie,
  decodeOAuthPkceCookie,
  setAuthCookies,
} from "@/lib/auth/cookies";
import { verifyTokenSetAndBuildSession } from "@/lib/auth/session";

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function redirectToLoginError(
  origin: string,
  errorCode: string,
  nextPath?: string
): NextResponse {
  const target = new URL("/login", origin);
  target.searchParams.set("error", errorCode);
  if (nextPath) {
    target.searchParams.set("next", sanitizeNextPath(nextPath));
  }
  const response = NextResponse.redirect(target, 302);
  clearOAuthPkceCookie(response);
  return response;
}

/**
 * GET /api/auth/callback/cognito
 * Callback OAuth 2.0 + PKCE do Amazon Cognito (login social Google).
 * Valida `state`, troca `code` por tokens em `/oauth2/token`, verifica
 * assinatura JWKS + `nonce`, grava cookies HttpOnly e redireciona para `next`
 * validado contra open redirect.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const oauthError = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const cookieStore = await cookies();
  const pkce = decodeOAuthPkceCookie(
    cookieStore.get(AUTH_COOKIE_NAMES.oauthPkce)?.value
  );

  if (oauthError) {
    return redirectToLoginError(url.origin, "oauth_denied", pkce?.next);
  }

  if (!code || !state || !pkce || !safeCompare(state, pkce.state)) {
    return redirectToLoginError(url.origin, "oauth_state_invalid", pkce?.next);
  }

  try {
    const redirectUri = resolveRedirectSignIn(request.url);
    const tokens = await exchangeAuthorizationCode({
      code,
      codeVerifier: pkce.codeVerifier,
      redirectUri,
    });

    await verifyTokenSetAndBuildSession(tokens, pkce.front, pkce.nonce);

    const safeNext = sanitizeNextPath(pkce.next, "/pedidos");
    const response = NextResponse.redirect(new URL(safeNext, url.origin), 302);
    setAuthCookies(response, tokens, pkce.front);
    clearOAuthPkceCookie(response);
    return response;
  } catch {
    return redirectToLoginError(url.origin, "oauth_exchange_failed", pkce.next);
  }
}
