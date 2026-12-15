import type { CommercialFront } from "@/lib/brand";
import type { OrderItem, OrderRecord, PaymentMethod } from "@/lib/types";
import { ordersRepository } from "@/lib/repositories/orders-repository";
import { dispatchOrderLifecycleLambda } from "@/lib/aws/lambda-dispatcher";
import { createEfipayCharge } from "@/lib/payments/efipay-client";

export interface CreateOrderInput {
  userId: string;
  customerName: string;
  customerDocument: string;
  customerEmail?: string;
  front: CommercialFront;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
  paymentToken?: string;
  cardLast4?: string;
}

/**
 * Serviço de Pedidos e Entregas sobre DynamoDB (`vfs-orders-deliveries`) +
 * API EfiPay (`lib/payments/efipay-client.ts`) + AWS Lambda (`order-lifecycle`).
 */
export async function listUserOrders(userId: string): Promise<OrderRecord[]> {
  return ordersRepository.listByUser(userId);
}

export async function listAllOrders(): Promise<OrderRecord[]> {
  return ordersRepository.listAll();
}

export async function createOrderWithEfipay(
  input: CreateOrderInput
): Promise<OrderRecord> {
  const totalAmount = input.items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const seq = Date.now().toString().slice(-4);
  const orderId = `ord_vfs_${seq}`;
  const orderCode = `#VFS-${seq}`;

  const charge = await createEfipayCharge({
    orderId,
    orderCode,
    customerName: input.customerName,
    customerDocument: input.customerDocument,
    customerEmail: input.customerEmail,
    paymentMethod: input.paymentMethod,
    totalAmount,
    items: input.items,
    paymentToken: input.paymentToken,
    cardLast4: input.cardLast4,
  });

  const order: OrderRecord = {
    id: orderId,
    code: orderCode,
    userId: input.userId,
    customerName: input.customerName,
    customerDocument: input.customerDocument,
    front: input.front,
    items: input.items,
    totalAmount,
    paymentMethod: input.paymentMethod,
    efipayChargeId: charge.chargeId,
    paymentDetails: charge.paymentDetails,
    internalChannelNotified: false,
    status: charge.initialStatus,
    createdAt: new Date().toISOString(),
  };

  await ordersRepository.save(order, {
    type: "ORDER_CREATED",
    detail: `Pedido ${orderCode} criado com cobrança EfiPay ${charge.chargeId} (${input.paymentMethod}).`,
  });

  // Se o pagamento foi validado de imediato (ex.: Cartão aprovado na hora),
  // dispara imediatamente NF-e no S3 + canal interno + notificação do cliente.
  if (charge.initialStatus === "PAYMENT_VALIDATED") {
    const lifecycle = await dispatchOrderLifecycleLambda({
      type: "PAYMENT_CONFIRMED",
      orderId: order.id,
    });
    if (lifecycle.order) return lifecycle.order;
  }

  return order;
}

export async function validateEfipayPaymentAndIssueNfe(
  orderId: string
): Promise<OrderRecord | null> {
  const res = await dispatchOrderLifecycleLambda({
    type: "PAYMENT_CONFIRMED",
    orderId,
  });
  return res.order ?? null;
}

export async function validateEfipayPaymentByChargeId(
  efipayChargeId: string
): Promise<OrderRecord | null> {
  const order = await ordersRepository.getByChargeId(efipayChargeId);
  if (!order) return null;
  return validateEfipayPaymentAndIssueNfe(order.id);
}

export async function confirmOrderShipping(
  orderId: string
): Promise<OrderRecord | null> {
  const res = await dispatchOrderLifecycleLambda({
    type: "ORDER_SHIPPED",
    orderId,
  });
  return res.order ?? null;
}

export async function submitDeliveryFeedback(params: {
  orderId: string;
  userId: string;
  action: "confirm" | "dispute" | "expire_7d";
  note?: string;
}): Promise<OrderRecord | null> {
  if (params.action === "expire_7d") {
    const res = await dispatchOrderLifecycleLambda({
      type: "SWEEP_7D_DEADLINE",
      orderId: params.orderId,
    });
    return res.order ?? null;
  }

  const res = await dispatchOrderLifecycleLambda({
    type: "DELIVERY_FEEDBACK",
    orderId: params.orderId,
    userId: params.userId,
    decision: params.action,
    note: params.note,
  });
  return res.order ?? null;
}
