import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import {
  createOrderWithEfipay,
  listAllOrders,
  listUserOrders,
} from "@/lib/services/orders-service";
import { VfsPersistenceError } from "@/lib/aws/persistence";
import { EfipayError } from "@/lib/payments/efipay-client";
import type { CommercialFront } from "@/lib/brand";
import type { OrderItem, PaymentMethod } from "@/lib/types";

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session.authenticated || !session.userId) {
    return NextResponse.json(
      { error: "Autenticação necessária." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");

  try {
    if (scope === "all") {
      if (session.role !== "admin" && session.role !== "staff_ops") {
        return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
      }
      const orders = await listAllOrders();
      return NextResponse.json({ orders });
    }

    const orders = await listUserOrders(session.userId);
    return NextResponse.json({ orders });
  } catch (err) {
    if (err instanceof VfsPersistenceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Erro ao consultar pedidos no DynamoDB." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session.authenticated || !session.userId) {
    return NextResponse.json(
      { error: "Autenticação necessária." },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    customerName?: string;
    customerDocument?: string;
    front?: CommercialFront;
    paymentMethod?: PaymentMethod;
    paymentToken?: string;
    cardLast4?: string;
    items?: OrderItem[];
  } | null;

  if (!body?.items?.length || !body.paymentMethod) {
    return NextResponse.json(
      { error: "Informe os itens do carrinho e o método de pagamento EfiPay." },
      { status: 400 }
    );
  }

  try {
    const order = await createOrderWithEfipay({
      userId: session.userId,
      customerName: body.customerName?.trim() || session.name || "Cliente VFS",
      customerDocument: body.customerDocument?.trim() || "Não informado",
      customerEmail: session.email,
      front: body.front ?? session.preferredFront ?? "b2c",
      paymentMethod: body.paymentMethod,
      paymentToken: body.paymentToken,
      cardLast4: body.cardLast4,
      items: body.items,
    });

    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    if (err instanceof EfipayError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    if (err instanceof VfsPersistenceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Erro ao registrar pedido com EfiPay." },
      { status: 500 }
    );
  }
}
