import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { CommercialFront } from "@/lib/brand";
import { refreshCognitoTokens } from "@/lib/auth/cognito-client";
import { toAuthErrorResponseBody } from "@/lib/auth/cognito-errors";
import {
  AUTH_COOKIE_NAMES,
  clearAuthCookies,
  setAuthCookies,
} from "@/lib/auth/cookies";
import {
  ANONYMOUS_SESSION,
  verifyTokenSetAndBuildSession,
} from "@/lib/auth/session";

/**
 * POST /api/auth/refresh
 * Renova `id_token` e `access_token` usando o `refresh_token` armazenado em
 * cookie HttpOnly e valida os novos tokens contra o JWKS do Cognito.
 */
export async function POST() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(AUTH_COOKIE_NAMES.refreshToken)?.value;
  const rawFront = cookieStore.get(AUTH_COOKIE_NAMES.preferredFront)?.value;
  const preferredFront: CommercialFront = rawFront === "b2b" ? "b2b" : "b2c";

  if (!refreshToken) {
    const response = NextResponse.json(
      {
        authenticated: false,
        session: ANONYMOUS_SESSION,
        error: "Sessão sem refresh token válido. Faça login novamente.",
        code: "TOKEN_EXPIRED",
      },
      { status: 401 }
    );
    clearAuthCookies(response);
    return response;
  }

  try {
    const tokens = await refreshCognitoTokens(refreshToken);
    const session = await verifyTokenSetAndBuildSession(tokens, preferredFront);
    const response = NextResponse.json({
      authenticated: true,
      session,
    });
    setAuthCookies(response, tokens, preferredFront);
    return response;
  } catch (error) {
    const { status, body } = toAuthErrorResponseBody(error);
    const response = NextResponse.json(
      { authenticated: false, session: ANONYMOUS_SESSION, ...body },
      { status: status >= 500 ? status : 401 }
    );
    clearAuthCookies(response);
    return response;
  }
}
