import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { UserSession } from "@/lib/types";
import type { CommercialFront, UserRole } from "@/lib/brand";

export const VFS_SESSION_COOKIE = "vfs_session";

const ANONYMOUS_SESSION: UserSession = {
  authenticated: false,
  role: "visitor",
};

export function encodeSessionCookie(session: UserSession): string {
  return Buffer.from(JSON.stringify(session), "utf-8").toString("base64url");
}

export function decodeSessionCookie(raw?: string): UserSession {
  if (!raw) return ANONYMOUS_SESSION;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf-8")
    ) as Partial<UserSession>;
    if (!parsed.authenticated || !parsed.userId || !parsed.role) {
      return ANONYMOUS_SESSION;
    }
    return {
      authenticated: true,
      userId: parsed.userId,
      name: parsed.name ?? "Cliente VFS",
      email: parsed.email,
      role: parsed.role as UserRole,
      preferredFront: parsed.preferredFront as CommercialFront | undefined,
    };
  } catch {
    return ANONYMOUS_SESSION;
  }
}

/**
 * Lê a sessão no servidor.
 * Ponto de integração: ao ativar o Amplify Gen 3 Auth em produção, validar o
 * token/sessão emitido pelo `@aws-amplifygen3/auth-js` antes do fallback de cookie.
 */
export async function getServerSession(): Promise<UserSession> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(VFS_SESSION_COOKIE)?.value;
  return decodeSessionCookie(raw);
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
  if (session.role !== "admin" && session.role !== "staff_ops") {
    redirect("/login?error=forbidden&next=" + encodeURIComponent(nextPath));
  }
  return session;
}
