import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import {
  confirmOrderShipping,
  submitDeliveryFeedback,
  validateEfipayPaymentAndIssueNfe,
} from "@/lib/services/orders-service";
import { VfsPersistenceError } from "@/lib/aws/persistence";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session.authenticated || !session.userId) {
    return NextResponse.json(
      { error: "Autenticação necessária." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    action?:
      | "validate_payment"
      | "ship"
      | "confirm_delivery"
      | "dispute_delivery"
      | "expire_7d";
    note?: string;
  } | null;

  if (!body?.action) {
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  }

  try {
    if (
      body.action === "validate_payment" ||
      body.action === "ship" ||
      body.action === "expire_7d"
    ) {
      if (session.role !== "admin" && session.role !== "staff_ops") {
        return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
      }
      const order =
        body.action === "validate_payment"
          ? await validateEfipayPaymentAndIssueNfe(id)
          : body.action === "ship"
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
  } catch (err) {
    if (err instanceof VfsPersistenceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Erro ao atualizar pedido no DynamoDB." },
      { status: 500 }
    );
  }
}
