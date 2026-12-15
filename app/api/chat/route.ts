import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import {
  generateCajuzinhoReply,
  getChatbotHistory,
} from "@/lib/services/chatbot-service";
import type { CommercialFront } from "@/lib/brand";

export async function GET() {
  const session = await getServerSession();
  if (!session.authenticated || !session.userId) {
    return NextResponse.json({ profile: null, messages: [] });
  }

  const history = await getChatbotHistory(session.userId);
  return NextResponse.json(history);
}

export async function POST(request: Request) {
  const session = await getServerSession();
  const body = (await request.json().catch(() => null)) as {
    message?: string;
    activeFront?: CommercialFront;
  } | null;

  if (!body?.message?.trim()) {
    return NextResponse.json(
      { error: "Envie uma mensagem para o assistente Cajuzinho." },
      { status: 400 }
    );
  }

  const reply = await generateCajuzinhoReply({
    userId: session.userId,
    message: body.message.trim(),
    activeFront: body.activeFront ?? session.preferredFront ?? "b2c",
  });

  return NextResponse.json(reply);
}
