import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import {
  createOrderWithEfipay,
  listAllOrders,
  listUserOrders,
} from "@/lib/services/orders-service";
import type { CommercialFront } from "@/lib/brand";
import type { OrderItem, PaymentMethod } from "@/lib/types";

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session.authenticated || !session.userId) {
    return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");

  if (scope === "all") {
    if (session.role !== "admin" && session.role !== "staff_ops") {
      return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
    }
    const orders = await listAllOrders();
    return NextResponse.json({ orders });
  }

  const orders = await listUserOrders(session.userId);
  return NextResponse.json({ orders });
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session.authenticated || !session.userId) {
    return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    customerName?: string;
    customerDocument?: string;
    front?: CommercialFront;
    paymentMethod?: PaymentMethod;
    items?: OrderItem[];
  } | null;

  if (!body?.items?.length || !body.paymentMethod) {
    return NextResponse.json(
      { error: "Informe os itens do carrinho e o método de pagamento EfiPay." },
      { status: 400 }
    );
  }

  const order = await createOrderWithEfipay({
    userId: session.userId,
    customerName: body.customerName?.trim() || session.name || "Cliente VFS",
    customerDocument: body.customerDocument?.trim() || "Não informado",
    front: body.front ?? session.preferredFront ?? "b2c",
    paymentMethod: body.paymentMethod,
    items: body.items,
  });

  return NextResponse.json({ order }, { status: 201 });
}
