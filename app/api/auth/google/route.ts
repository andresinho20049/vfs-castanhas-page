import { NextResponse } from "next/server";
import type { CommercialFront } from "@/lib/brand";
import {
  buildGoogleAuthorizeUrl,
  generatePkcePair,
  generateRandomToken,
} from "@/lib/auth/cognito-client";
import {
  resolveRedirectSignIn,
  sanitizeNextPath,
} from "@/lib/auth/cognito-config";
import { toAuthErrorResponseBody } from "@/lib/auth/cognito-errors";
import { setOAuthPkceCookie } from "@/lib/auth/cookies";

/**
 * GET /api/auth/google?next=/pedidos&front=b2c
 * Inicia o fluxo OAuth 2.0 / OIDC com PKCE (S256) redirecionando para o
 * Hosted UI do Cognito com `identity_provider=Google`.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = sanitizeNextPath(url.searchParams.get("next"), "/pedidos");
  const front: CommercialFront =
    url.searchParams.get("front") === "b2b" ? "b2b" : "b2c";

  try {
    const { codeVerifier, codeChallenge } = generatePkcePair();
    const state = generateRandomToken(24);
    const nonce = generateRandomToken(24);
    const redirectUri = resolveRedirectSignIn(request.url);

    const authorizeUrl = buildGoogleAuthorizeUrl({
      state,
      codeChallenge,
      nonce,
      redirectUri,
    });

    const response = NextResponse.redirect(authorizeUrl, 302);
    setOAuthPkceCookie(response, {
      state,
      codeVerifier,
      nonce,
      next,
      front,
    });
    return response;
  } catch (error) {
    const acceptsJson = (request.headers.get("accept") || "").includes(
      "application/json"
    );
    if (acceptsJson) {
      const { status, body } = toAuthErrorResponseBody(error);
      return NextResponse.json(body, { status });
    }
    const loginUrl = new URL("/login", url.origin);
    loginUrl.searchParams.set("error", "cognito_not_configured");
    loginUrl.searchParams.set("next", next);
    return NextResponse.redirect(loginUrl, 302);
  }
}
