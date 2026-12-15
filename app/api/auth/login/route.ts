import { NextResponse } from "next/server";
import type { CommercialFront } from "@/lib/brand";
import {
  associateSoftwareToken,
  buildTotpOtpauthUri,
  initiateEmailPasswordAuth,
} from "@/lib/auth/cognito-client";
import { toAuthErrorResponseBody } from "@/lib/auth/cognito-errors";
import { setAuthCookies } from "@/lib/auth/cookies";
import { verifyTokenSetAndBuildSession } from "@/lib/auth/session";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    email?: string;
    password?: string;
    front?: CommercialFront;
  } | null;

  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const front: CommercialFront = body?.front === "b2b" ? "b2b" : "b2c";

  if (!email || !password) {
    return NextResponse.json(
      {
        error: "Informe e-mail e senha para entrar.",
        code: "INVALID_PARAMETER",
      },
      { status: 400 }
    );
  }

  try {
    const authResult = await initiateEmailPasswordAuth(email, password);

    if (authResult.tokens) {
      const session = await verifyTokenSetAndBuildSession(
        authResult.tokens,
        front
      );
      const response = NextResponse.json({
        authenticated: true,
        session,
      });
      setAuthCookies(response, authResult.tokens, front);
      return response;
    }

    if (authResult.challengeName && authResult.session) {
      const username =
        authResult.challengeParameters?.USER_ID_FOR_SRP || email;

      if (authResult.challengeName === "MFA_SETUP") {
        const assoc = await associateSoftwareToken({
          session: authResult.session,
        });
        return NextResponse.json({
          authenticated: false,
          challenge: {
            name: "MFA_SETUP",
            session: assoc.session ?? authResult.session,
            username,
            secretCode: assoc.secretCode,
            otpauthUri: buildTotpOtpauthUri(email, assoc.secretCode),
            parameters: authResult.challengeParameters ?? {},
          },
        });
      }

      return NextResponse.json({
        authenticated: false,
        challenge: {
          name: authResult.challengeName,
          session: authResult.session,
          username,
          parameters: authResult.challengeParameters ?? {},
        },
      });
    }

    return NextResponse.json(
      {
        error: "Resposta de autenticação inesperada do Amazon Cognito.",
        code: "COGNITO_ERROR",
      },
      { status: 502 }
    );
  } catch (error) {
    const { status, body: errBody } = toAuthErrorResponseBody(error);
    return NextResponse.json(errBody, { status });
  }
}
