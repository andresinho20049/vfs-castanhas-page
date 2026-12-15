import { NextResponse } from "next/server";
import { VFS_ENV } from "@/lib/services/env";
import { validateEfipayPaymentAndIssueNfe } from "@/lib/services/orders-service";

/**
 * Webhook EfiPay (Cartão de Crédito, Pix e Boleto).
 * Ao validar o pagamento: gera NF-e, move o pedido para PREPARING e dispara
 * notificação ao canal interno operacional com NF-e em anexo + caixa do cliente.
 */
export async function POST(request: Request) {
  const webhookHeader = request.headers.get("x-efipay-signature");
  if (
    VFS_ENV.efipay.webhookSecret &&
    webhookHeader !== VFS_ENV.efipay.webhookSecret
  ) {
    return NextResponse.json({ error: "Assinatura inválida." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    orderId?: string;
    status?: string;
  } | null;

  if (!body?.orderId) {
    return NextResponse.json({ error: "orderId obrigatório." }, { status: 400 });
  }

  if (body.status === "PAID" || body.status === "CONCLUIDA") {
    const order = await validateEfipayPaymentAndIssueNfe(body.orderId);
    if (!order) {
      return NextResponse.json(
        { error: "Pedido não encontrado." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, order });
  }

  return NextResponse.json({ ok: true, ignored: true });
}
