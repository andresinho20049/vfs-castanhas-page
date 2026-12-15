import { NextResponse } from "next/server";
import {
  confirmSignUpUser,
  resendConfirmationCode,
} from "@/lib/auth/cognito-client";
import { toAuthErrorResponseBody } from "@/lib/auth/cognito-errors";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    action?: "confirm" | "resend";
    email?: string;
    code?: string;
  } | null;

  const action = body?.action === "resend" ? "resend" : "confirm";
  const email = body?.email?.trim().toLowerCase() ?? "";
  const code = body?.code?.trim() ?? "";

  if (!email) {
    return NextResponse.json(
      {
        error: "Informe o e-mail da conta.",
        code: "INVALID_PARAMETER",
      },
      { status: 400 }
    );
  }

  try {
    if (action === "resend") {
      await resendConfirmationCode(email);
      return NextResponse.json({
        sent: true,
        message: "Novo código de confirmação enviado para o seu e-mail.",
      });
    }

    if (!code) {
      return NextResponse.json(
        {
          error: "Informe o código de confirmação recebido por e-mail.",
          code: "INVALID_PARAMETER",
        },
        { status: 400 }
      );
    }

    await confirmSignUpUser({ email, code });
    return NextResponse.json({
      confirmed: true,
      message: "E-mail confirmado com sucesso! Agora você já pode entrar.",
    });
  } catch (error) {
    const { status, body: errBody } = toAuthErrorResponseBody(error);
    return NextResponse.json(errBody, { status });
  }
}
