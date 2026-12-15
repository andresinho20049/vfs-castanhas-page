import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import {
  confirmOrderShipping,
  submitDeliveryFeedback,
} from "@/lib/services/orders-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session.authenticated || !session.userId) {
    return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    action?: "ship" | "confirm_delivery" | "dispute_delivery" | "expire_7d";
    note?: string;
  } | null;

  if (!body?.action) {
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  }

  if (body.action === "ship" || body.action === "expire_7d") {
    if (session.role !== "admin" && session.role !== "staff_ops") {
      return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
    }
    const order =
      body.action === "ship"
        ? await confirmOrderShipping(id)
        : await submitDeliveryFeedback({
            orderId: id,
            userId: session.userId,
            action: "expire_7d",
          });
    if (!order) {
      return NextResponse.json(
        { error: "Pedido não encontrado." },
        { status: 404 }
      );
    }
    return NextResponse.json({ order });
  }

  const order = await submitDeliveryFeedback({
    orderId: id,
    userId: session.userId,
    action: body.action === "confirm_delivery" ? "confirm" : "dispute",
    note: body.note,
  });

  if (!order) {
    return NextResponse.json(
      { error: "Pedido não encontrado ou não pertence ao usuário." },
      { status: 404 }
    );
  }

  return NextResponse.json({ order });
}
