import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { CommercialFront } from "@/lib/brand";
import type { UserSession } from "@/lib/types";
import type { CognitoTokenSet } from "@/lib/auth/cognito-client";
import { CognitoAuthError } from "@/lib/auth/cognito-errors";
import {
  buildUserSessionFromClaims,
  verifyCognitoJwt,
} from "@/lib/auth/cognito-jwt";
import { AUTH_COOKIE_NAMES } from "@/lib/auth/cookies";

export const ANONYMOUS_SESSION: UserSession = {
  authenticated: false,
  role: "visitor",
};

/**
 * Valida `id_token` e `access_token` contra o JWKS oficial do User Pool Cognito
 * (`us-east-1_XwSvfu9uz`), confirma que pertencem ao mesmo `sub` e constrói a
 * sessão sem expor nenhum token.
 */
export async function verifyTokenSetAndBuildSession(
  tokens: Pick<CognitoTokenSet, "idToken" | "accessToken">,
  preferredFront?: CommercialFront,
  expectedNonce?: string
): Promise<UserSession> {
  const [idClaims, accessClaims] = await Promise.all([
    verifyCognitoJwt(tokens.idToken, "id", { expectedNonce }),
    verifyCognitoJwt(tokens.accessToken, "access"),
  ]);

  if (idClaims.sub !== accessClaims.sub) {
    throw new CognitoAuthError(
      "INVALID_TOKEN",
      401,
      "Tokens de autenticação inconsistentes (sub divergente)."
    );
  }

  return buildUserSessionFromClaims(idClaims, accessClaims, preferredFront);
}

/**
 * Lê e valida a sessão no servidor a partir dos cookies HttpOnly do Cognito.
 * Qualquer token ausente, expirado ou com assinatura inválida resulta em sessão anônima.
 */
export async function getServerSession(): Promise<UserSession> {
  const cookieStore = await cookies();
  const idToken = cookieStore.get(AUTH_COOKIE_NAMES.idToken)?.value;
  const accessToken = cookieStore.get(AUTH_COOKIE_NAMES.accessToken)?.value;
  const rawFront = cookieStore.get(AUTH_COOKIE_NAMES.preferredFront)?.value;
  const preferredFront: CommercialFront = rawFront === "b2b" ? "b2b" : "b2c";

  if (!idToken) {
    return ANONYMOUS_SESSION;
  }

  try {
    const idClaims = await verifyCognitoJwt(idToken, "id");
    let accessClaims = null;

    if (accessToken) {
      accessClaims = await verifyCognitoJwt(accessToken, "access");
      if (accessClaims.sub !== idClaims.sub) {
        return ANONYMOUS_SESSION;
      }
    }

    return buildUserSessionFromClaims(idClaims, accessClaims, preferredFront);
  } catch {
    return ANONYMOUS_SESSION;
  }
}

export function isAdminSession(session: UserSession): boolean {
  if (!session.authenticated) return false;
  if (session.role === "admin") return true;
  return (session.groups ?? []).some((g) => g.toLowerCase() === "admin");
}

export function isStaffSession(session: UserSession): boolean {
  if (!session.authenticated) return false;
  if (isAdminSession(session) || session.role === "staff_ops") return true;
  return (session.groups ?? []).some((g) => g.toLowerCase() === "staff_ops");
}

export async function requireAuth(nextPath: string): Promise<UserSession> {
  const session = await getServerSession();
  if (!session.authenticated) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return session;
}

export async function requireAdmin(nextPath = "/console"): Promise<UserSession> {
  const session = await requireAuth(nextPath);
  if (!isStaffSession(session)) {
    redirect("/login?error=forbidden&next=" + encodeURIComponent(nextPath));
  }
  return session;
}
