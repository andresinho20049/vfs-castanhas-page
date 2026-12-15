import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/services/notifications-service";
import { VfsPersistenceError } from "@/lib/aws/persistence";

export async function GET() {
  const session = await getServerSession();
  if (!session.authenticated || !session.userId) {
    return NextResponse.json(
      { error: "Autenticação necessária." },
      { status: 401 }
    );
  }

  try {
    const notifications = await listUserNotifications(session.userId);
    return NextResponse.json({ notifications });
  } catch (err) {
    if (err instanceof VfsPersistenceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Erro ao consultar caixa de notificações no DynamoDB." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getServerSession();
  if (!session.authenticated || !session.userId) {
    return NextResponse.json(
      { error: "Autenticação necessária." },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    all?: boolean;
  };

  try {
    if (body.all) {
      const updated = await markAllNotificationsRead(session.userId);
      return NextResponse.json({ updated });
    }

    if (body.id) {
      const ok = await markNotificationRead(session.userId, body.id);
      if (!ok) {
        return NextResponse.json(
          { error: "Notificação não encontrada." },
          { status: 404 }
        );
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  } catch (err) {
    if (err instanceof VfsPersistenceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Erro ao atualizar notificações no DynamoDB." },
      { status: 500 }
    );
  }
}
