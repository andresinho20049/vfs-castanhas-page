import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  buildCognitoLogoutUrl,
  globalSignOut,
  revokeRefreshToken,
} from "@/lib/auth/cognito-client";
import { resolveRedirectSignOut } from "@/lib/auth/cognito-config";
import { AUTH_COOKIE_NAMES, clearAuthCookies } from "@/lib/auth/cookies";
import { ANONYMOUS_SESSION } from "@/lib/auth/session";

/**
 * POST /api/auth/logout
 * Revoga tokens no Cognito (best-effort), limpa todos os cookies de sessão
 * HttpOnly e retorna `logoutUrl` do Hosted UI (quando configurado).
 */
export async function POST(request: Request) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(AUTH_COOKIE_NAMES.accessToken)?.value;
  const refreshToken = cookieStore.get(AUTH_COOKIE_NAMES.refreshToken)?.value;

  await Promise.all([
    accessToken ? globalSignOut(accessToken) : Promise.resolve(),
    refreshToken ? revokeRefreshToken(refreshToken) : Promise.resolve(),
  ]);

  const logoutRedirectUri = resolveRedirectSignOut(request.url);
  const logoutUrl = buildCognitoLogoutUrl(logoutRedirectUri);

  const response = NextResponse.json({
    authenticated: false,
    session: ANONYMOUS_SESSION,
    logoutUrl,
  });
  clearAuthCookies(response);
  return response;
}
