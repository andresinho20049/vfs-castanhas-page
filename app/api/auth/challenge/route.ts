import { NextResponse } from "next/server";
import type { CommercialFront } from "@/lib/brand";
import {
  associateSoftwareToken,
  buildTotpOtpauthUri,
  respondToAuthChallenge,
  verifySoftwareToken,
  type CognitoAuthResult,
} from "@/lib/auth/cognito-client";
import { toAuthErrorResponseBody } from "@/lib/auth/cognito-errors";
import { setAuthCookies } from "@/lib/auth/cookies";
import { verifyTokenSetAndBuildSession } from "@/lib/auth/session";

const SUPPORTED_CHALLENGES = new Set([
  "SOFTWARE_TOKEN_MFA",
  "EMAIL_OTP",
  "MFA_SETUP",
  "NEW_PASSWORD_REQUIRED",
  "SELECT_CHALLENGE",
]);

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    challengeName?: string;
    session?: string;
    username?: string;
    code?: string;
    newPassword?: string;
    name?: string;
    selectedChallenge?: string;
    friendlyDeviceName?: string;
    front?: CommercialFront;
  } | null;

  const challengeName = body?.challengeName?.trim() ?? "";
  const challengeSession = body?.session?.trim() ?? "";
  const username = body?.username?.trim() ?? "";
  const front: CommercialFront = body?.front === "b2b" ? "b2b" : "b2c";

  if (!challengeName || !challengeSession || !username) {
    return NextResponse.json(
      {
        error: "Dados do desafio de autenticação incompletos.",
        code: "INVALID_PARAMETER",
      },
      { status: 400 }
    );
  }

  if (!SUPPORTED_CHALLENGES.has(challengeName)) {
    return NextResponse.json(
      {
        error: `Desafio de autenticação '${challengeName}' não suportado.`,
        code: "INVALID_PARAMETER",
      },
      { status: 400 }
    );
  }

  try {
    let result: CognitoAuthResult;

    if (challengeName === "MFA_SETUP") {
      const code = body?.code?.trim() ?? "";
      if (!code) {
        return NextResponse.json(
          {
            error: "Informe o código de 6 dígitos gerado pelo aplicativo autenticador.",
            code: "INVALID_PARAMETER",
          },
          { status: 400 }
        );
      }

      const verified = await verifySoftwareToken({
        session: challengeSession,
        userCode: code,
        friendlyDeviceName: body?.friendlyDeviceName || "VFS Castanhas Web",
      });

      if (verified.status !== "SUCCESS" || !verified.session) {
        return NextResponse.json(
          {
            error: "Código do aplicativo autenticador (TOTP) inválido.",
            code: "INVALID_TOTP_CODE",
          },
          { status: 400 }
        );
      }

      result = await respondToAuthChallenge({
        challengeName: "MFA_SETUP",
        session: verified.session,
        username,
        responses: {},
      });
    } else if (challengeName === "SOFTWARE_TOKEN_MFA") {
      const code = body?.code?.trim() ?? "";
      if (!code) {
        return NextResponse.json(
          {
            error: "Informe o código 2FA do seu aplicativo autenticador.",
            code: "INVALID_PARAMETER",
          },
          { status: 400 }
        );
      }
      result = await respondToAuthChallenge({
        challengeName,
        session: challengeSession,
        username,
        responses: { SOFTWARE_TOKEN_MFA_CODE: code },
      });
    } else if (challengeName === "EMAIL_OTP") {
      const code = body?.code?.trim() ?? "";
      if (!code) {
        return NextResponse.json(
          {
            error: "Informe o código 2FA enviado para o seu e-mail.",
            code: "INVALID_PARAMETER",
          },
          { status: 400 }
        );
      }
      result = await respondToAuthChallenge({
        challengeName,
        session: challengeSession,
        username,
        responses: { EMAIL_OTP_CODE: code },
      });
    } else if (challengeName === "NEW_PASSWORD_REQUIRED") {
      const newPassword = body?.newPassword ?? "";
      if (!newPassword) {
        return NextResponse.json(
          {
            error: "Informe a nova senha definitiva para concluir o primeiro acesso.",
            code: "INVALID_PARAMETER",
          },
          { status: 400 }
        );
      }
      const responses: Record<string, string> = {
        NEW_PASSWORD: newPassword,
      };
      if (body?.name?.trim()) {
        responses["userAttributes.name"] = body.name.trim();
      }
      result = await respondToAuthChallenge({
        challengeName,
        session: challengeSession,
        username,
        responses,
      });
    } else {
      const answer = body?.selectedChallenge?.trim() || "SOFTWARE_TOKEN_MFA";
      result = await respondToAuthChallenge({
        challengeName: "SELECT_CHALLENGE",
        session: challengeSession,
        username,
        responses: { ANSWER: answer },
      });
    }

    if (result.tokens) {
      const session = await verifyTokenSetAndBuildSession(result.tokens, front);
      const response = NextResponse.json({
        authenticated: true,
        session,
      });
      setAuthCookies(response, result.tokens, front);
      return response;
    }

    // Desafios encadeados (ex.: NEW_PASSWORD_REQUIRED -> SOFTWARE_TOKEN_MFA ou MFA_SETUP)
    if (result.challengeName && result.session) {
      if (result.challengeName === "MFA_SETUP") {
        const assoc = await associateSoftwareToken({ session: result.session });
        return NextResponse.json({
          authenticated: false,
          challenge: {
            name: "MFA_SETUP",
            session: assoc.session ?? result.session,
            username,
            secretCode: assoc.secretCode,
            otpauthUri: buildTotpOtpauthUri(username, assoc.secretCode),
            parameters: result.challengeParameters ?? {},
          },
        });
      }

      return NextResponse.json({
        authenticated: false,
        challenge: {
          name: result.challengeName,
          session: result.session,
          username,
          parameters: result.challengeParameters ?? {},
        },
      });
    }

    return NextResponse.json(
      {
        error: "Não foi possível concluir o desafio de autenticação.",
        code: "COGNITO_ERROR",
      },
      { status: 502 }
    );
  } catch (error) {
    const { status, body: errBody } = toAuthErrorResponseBody(error);
    return NextResponse.json(errBody, { status });
  }
}
