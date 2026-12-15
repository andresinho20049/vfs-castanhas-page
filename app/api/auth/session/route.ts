import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { CommercialFront } from "@/lib/brand";
import {
  globalSignOut,
  refreshCognitoTokens,
  revokeRefreshToken,
} from "@/lib/auth/cognito-client";
import {
  AUTH_COOKIE_NAMES,
  clearAuthCookies,
  setAuthCookies,
} from "@/lib/auth/cookies";
import {
  ANONYMOUS_SESSION,
  getServerSession,
  verifyTokenSetAndBuildSession,
} from "@/lib/auth/session";

/**
 * GET /api/auth/session
 * Retorna apenas dados não sensíveis do usuário autenticado e seus grupos Cognito
 * (`Admin`, `staff_ops`). Nunca expõe `id_token`, `access_token` ou `refresh_token`.
 * Caso o `id_token` tenha expirado mas exista `refresh_token`, tenta renovação
 * transparente no servidor.
 */
export async function GET() {
  const session = await getServerSession();
  if (session.authenticated) {
    return NextResponse.json({ session });
  }

  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(AUTH_COOKIE_NAMES.refreshToken)?.value;
  if (!refreshToken) {
    return NextResponse.json({ session: ANONYMOUS_SESSION });
  }

  const rawFront = cookieStore.get(AUTH_COOKIE_NAMES.preferredFront)?.value;
  const preferredFront: CommercialFront = rawFront === "b2b" ? "b2b" : "b2c";

  try {
    const refreshedTokens = await refreshCognitoTokens(refreshToken);
    const refreshedSession = await verifyTokenSetAndBuildSession(
      refreshedTokens,
      preferredFront
    );
    const response = NextResponse.json({ session: refreshedSession });
    setAuthCookies(response, refreshedTokens, preferredFront);
    return response;
  } catch {
    const response = NextResponse.json({ session: ANONYMOUS_SESSION });
    clearAuthCookies(response);
    return response;
  }
}

/**
 * DELETE /api/auth/session
 * Alias compatível para encerrar sessão (preferir POST /api/auth/logout).
 */
export async function DELETE() {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(AUTH_COOKIE_NAMES.accessToken)?.value;
  const refreshToken = cookieStore.get(AUTH_COOKIE_NAMES.refreshToken)?.value;

  await Promise.all([
    accessToken ? globalSignOut(accessToken) : Promise.resolve(),
    refreshToken ? revokeRefreshToken(refreshToken) : Promise.resolve(),
  ]);

  const response = NextResponse.json({ session: ANONYMOUS_SESSION });
  clearAuthCookies(response);
  return response;
}
