import { NextResponse } from "next/server";
import { verifyEfipayWebhookSignature } from "@/lib/payments/efipay-client";
import {
  validateEfipayPaymentAndIssueNfe,
  validateEfipayPaymentByChargeId,
} from "@/lib/services/orders-service";
import { VfsPersistenceError } from "@/lib/aws/persistence";

/**
 * Webhook EfiPay (Cartão de Crédito, Pix e Boleto).
 * Suporta tanto payload padrão Pix (`{ pix: [{ txid }] }`) quanto notificações
 * de cobrança (`{ orderId, chargeId, status }`).
 * Ao validar o pagamento: gera NF-e no bucket S3 único (`pedidos/nfe/...`),
 * move o pedido para PREPARING e dispara AWS Lambda de notificações (canal interno + cliente).
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signatureHeader = request.headers.get("x-efipay-signature");

  if (!verifyEfipayWebhookSignature(rawBody, signatureHeader)) {
    return NextResponse.json({ error: "Assinatura inválida." }, { status: 401 });
  }

  let body: {
    orderId?: string;
    chargeId?: string;
    status?: string;
    pix?: Array<{ txid?: string }>;
  };

  try {
    body = JSON.parse(rawBody) as typeof body;
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  try {
    // 1) Formato oficial Webhook Pix EfiPay (`{ pix: [{ txid }] }`)
    if (Array.isArray(body.pix) && body.pix.length > 0) {
      const processed = [];
      for (const entry of body.pix) {
        if (entry.txid) {
          const order = await validateEfipayPaymentByChargeId(entry.txid);
          if (order) processed.push(order.id);
        }
      }
      return NextResponse.json({ ok: true, processed });
    }

    // 2) Formato Cobrança (Cartão / Boleto / custom_id)
    const isPaid =
      body.status === "PAID" ||
      body.status === "paid" ||
      body.status === "CONCLUIDA";

    if (!isPaid) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const order = body.orderId
      ? await validateEfipayPaymentAndIssueNfe(body.orderId)
      : body.chargeId
        ? await validateEfipayPaymentByChargeId(body.chargeId)
        : null;

    if (!order) {
      return NextResponse.json(
        { error: "Pedido não encontrado para a cobrança informada." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, order });
  } catch (err) {
    if (err instanceof VfsPersistenceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Erro ao processar webhook EfiPay." },
      { status: 500 }
    );
  }
}
