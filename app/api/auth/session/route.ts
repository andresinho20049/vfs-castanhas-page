import { NextResponse } from "next/server";
import {
  encodeSessionCookie,
  getServerSession,
  VFS_SESSION_COOKIE,
} from "@/lib/auth/session";
import type { UserSession } from "@/lib/types";
import type { CommercialFront, UserRole } from "@/lib/brand";

const PRESET_USERS: Record<
  string,
  { userId: string; name: string; email: string; role: UserRole; preferredFront: CommercialFront }
> = {
  b2c: {
    userId: "user_demo_b2c",
    name: "Mariana Costa",
    email: "mariana@cliente.com.br",
    role: "customer_b2c",
    preferredFront: "b2c",
  },
  b2b: {
    userId: "user_demo_b2b",
    name: "Empório Litoral Sul",
    email: "compras@emporiolitoralsul.com.br",
    role: "customer_b2b",
    preferredFront: "b2b",
  },
  admin: {
    userId: "user_admin_vfs",
    name: "Gestor VFS Castanhas",
    email: "admin@vfscastanhas.com.br",
    role: "admin",
    preferredFront: "b2b",
  },
};

export async function GET() {
  const session = await getServerSession();
  return NextResponse.json({ session });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    preset?: string;
    email?: string;
    name?: string;
    front?: CommercialFront;
  };

  let session: UserSession;

  if (body.preset && PRESET_USERS[body.preset]) {
    const preset = PRESET_USERS[body.preset];
    session = {
      authenticated: true,
      ...preset,
    };
  } else if (body.email?.trim()) {
    const isAdminEmail = body.email.toLowerCase().includes("admin@vfscastanhas");
    const front: CommercialFront = body.front === "b2b" ? "b2b" : "b2c";
    session = {
      authenticated: true,
      userId: isAdminEmail
        ? "user_admin_vfs"
        : front === "b2b"
          ? "user_demo_b2b"
          : "user_demo_b2c",
      name: body.name?.trim() || body.email.split("@")[0],
      email: body.email.trim().toLowerCase(),
      role: isAdminEmail
        ? "admin"
        : front === "b2b"
          ? "customer_b2b"
          : "customer_b2c",
      preferredFront: front,
    };
  } else {
    return NextResponse.json(
      { error: "Informe um e-mail ou selecione um perfil de acesso." },
      { status: 400 }
    );
  }

  const response = NextResponse.json({ session });
  response.cookies.set(VFS_SESSION_COOKIE, encodeSessionCookie(session), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({
    session: { authenticated: false, role: "visitor" },
  });
  response.cookies.delete(VFS_SESSION_COOKIE);
  return response;
}
