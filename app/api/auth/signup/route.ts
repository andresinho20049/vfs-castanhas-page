import { NextResponse } from "next/server";
import { signUpUser } from "@/lib/auth/cognito-client";
import { toAuthErrorResponseBody } from "@/lib/auth/cognito-errors";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    email?: string;
    password?: string;
    name?: string;
  } | null;

  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const name = body?.name?.trim();

  if (!email || !password) {
    return NextResponse.json(
      {
        error: "Informe e-mail e senha para criar sua conta.",
        code: "INVALID_PARAMETER",
      },
      { status: 400 }
    );
  }

  try {
    const result = await signUpUser({ email, password, name });
    return NextResponse.json(
      {
        created: true,
        userConfirmed: result.userConfirmed,
        email,
        message: result.userConfirmed
          ? "Conta criada e confirmada. Você já pode entrar."
          : "Conta criada! Informe o código de verificação enviado para o seu e-mail.",
      },
      { status: 201 }
    );
  } catch (error) {
    const { status, body: errBody } = toAuthErrorResponseBody(error);
    return NextResponse.json(errBody, { status });
  }
}
