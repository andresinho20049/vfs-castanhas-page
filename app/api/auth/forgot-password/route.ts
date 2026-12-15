import { NextResponse } from "next/server";
import {
  confirmForgotPassword,
  startForgotPassword,
} from "@/lib/auth/cognito-client";
import { toAuthErrorResponseBody } from "@/lib/auth/cognito-errors";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    action?: "start" | "confirm";
    email?: string;
    code?: string;
    newPassword?: string;
  } | null;

  const action = body?.action === "confirm" ? "confirm" : "start";
  const email = body?.email?.trim().toLowerCase() ?? "";

  if (!email) {
    return NextResponse.json(
      {
        error: "Informe o e-mail para recuperação de senha.",
        code: "INVALID_PARAMETER",
      },
      { status: 400 }
    );
  }

  try {
    if (action === "start") {
      await startForgotPassword(email);
      return NextResponse.json({
        sent: true,
        message:
          "Se o e-mail estiver cadastrado, enviaremos um código de recuperação.",
      });
    }

    const code = body?.code?.trim() ?? "";
    const newPassword = body?.newPassword ?? "";
    if (!code || !newPassword) {
      return NextResponse.json(
        {
          error: "Informe o código recebido por e-mail e a nova senha.",
          code: "INVALID_PARAMETER",
        },
        { status: 400 }
      );
    }

    await confirmForgotPassword({ email, code, newPassword });
    return NextResponse.json({
      reset: true,
      message: "Senha redefinida com sucesso! Você já pode entrar com a nova senha.",
    });
  } catch (error) {
    const { status, body: errBody } = toAuthErrorResponseBody(error);
    return NextResponse.json(errBody, { status });
  }
}
