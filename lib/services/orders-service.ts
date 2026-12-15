import type { CommercialFront } from "@/lib/brand";
import type { OrderItem, OrderRecord, PaymentMethod } from "@/lib/types";
import { getMemoryStore } from "@/lib/services/store";
import { VFS_ENV } from "@/lib/services/env";
import {
  enqueueUserNotification,
  notifyInternalOpsWithNfe,
} from "@/lib/services/notifications-service";

export interface CreateOrderInput {
  userId: string;
  customerName: string;
  customerDocument: string;
  front: CommercialFront;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
}

/**
 * Adaptador de Pedidos e Entregas (`vfs-orders-deliveries`) + API EfiPay.
 * Trilha completa: Pedido -> EfiPay (Cartão/Pix/Boleto) -> Validar Pagamento ->
 * Gerar NF-e -> Preparar Pedido (notifica canal interno com NF-e anexa) ->
 * Envio -> Dupla validação de entrega (janela de 7 dias).
 */
export async function listUserOrders(userId: string): Promise<OrderRecord[]> {
  const store = getMemoryStore();
  return store.orders.filter((o) => o.userId === userId);
}

export async function listAllOrders(): Promise<OrderRecord[]> {
  const store = getMemoryStore();
  return [...store.orders];
}

export async function createOrderWithEfipay(
  input: CreateOrderInput
): Promise<OrderRecord> {
  const store = getMemoryStore();
  const totalAmount = input.items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const seq = 1043 + store.orders.length;
  const orderId = `ord_vfs_${seq}`;
  const orderCode = `#VFS-${seq}`;
  const efipayChargeId = `efi_${input.paymentMethod}_${Date.now().toString().slice(-6)}`;
  const nfeNumber = `NF-e 000.413.${seq.toString().slice(-3)}`;
  const nfeAttachmentUrl = `/api/orders/${orderId}?nfe=pdf`;

  // Em produção com EfiPay real, inicia como AWAITING_PAYMENT e o webhook
  // `/api/payments/efipay/webhook` valida pagamento, emite NF-e e aciona o canal interno.
  const autoValidateDemo = !VFS_ENV.efipay.clientId;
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
    efipayChargeId,
    nfeNumber: autoValidateDemo ? nfeNumber : undefined,
    nfeAttachmentUrl: autoValidateDemo ? nfeAttachmentUrl : undefined,
    internalChannelNotified: autoValidateDemo,
    status: autoValidateDemo ? "PREPARING" : "AWAITING_PAYMENT",
    createdAt: new Date().toISOString(),
  };

  store.orders.unshift(order);

  if (autoValidateDemo) {
    await notifyInternalOpsWithNfe({
      orderCode,
      nfeNumber,
      nfeAttachmentUrl,
    });
    await enqueueUserNotification({
      userId: input.userId,
      kind: "nfe",
      title: `Pedido ${orderCode} em preparação — ${nfeNumber}`,
      message: `Pagamento (${input.paymentMethod}) validado via EfiPay. NF-e emitida e encaminhada em anexo para nossa equipe operacional.`,
      href: "/pedidos",
    });
  }

  return order;
}

export async function validateEfipayPaymentAndIssueNfe(
  orderId: string
): Promise<OrderRecord | null> {
  const store = getMemoryStore();
  const order = store.orders.find((o) => o.id === orderId);
  if (!order) return null;

  const nfeNumber =
    order.nfeNumber ?? `NF-e 000.413.${Date.now().toString().slice(-3)}`;
  const nfeAttachmentUrl = `/api/orders/${order.id}?nfe=pdf`;

  order.nfeNumber = nfeNumber;
  order.nfeAttachmentUrl = nfeAttachmentUrl;
  order.status = "PREPARING";
  order.internalChannelNotified = true;

  await notifyInternalOpsWithNfe({
    orderCode: order.code,
    nfeNumber,
    nfeAttachmentUrl,
  });

  await enqueueUserNotification({
    userId: order.userId,
    kind: "payment",
    title: `Pagamento validado e ${nfeNumber} emitida (${order.code})`,
    message:
      "Seu pedido entrou em preparação. Nossa equipe operacional recebeu a NF-e em anexo.",
    href: "/pedidos",
  });

  return order;
}

export async function confirmOrderShipping(
  orderId: string
): Promise<OrderRecord | null> {
  const store = getMemoryStore();
  const order = store.orders.find((o) => o.id === orderId);
  if (!order) return null;

  const now = new Date();
  const deadline = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  order.status = "SHIPPED";
  order.shippedAt = now.toISOString();
  order.deliveryConfirmDeadlineAt = deadline.toISOString();
  order.deliveryDaysRemaining = 7;

  await enqueueUserNotification({
    userId: order.userId,
    kind: "delivery_window_7d",
    title: `Pedido ${order.code} enviado — janela de 7 dias aberta`,
    message:
      "A VFS Castanhas confirmou o envio. Você tem até 7 dias para confirmar o recebimento ou apontar divergência.",
    href: "/pedidos",
  });

  return order;
}

export async function submitDeliveryFeedback(params: {
  orderId: string;
  userId: string;
  action: "confirm" | "dispute" | "expire_7d";
  note?: string;
}): Promise<OrderRecord | null> {
  const store = getMemoryStore();
  const order = store.orders.find((o) => o.id === params.orderId);
  if (!order) return null;
  if (params.action !== "expire_7d" && order.userId !== params.userId) {
    return null;
  }

  if (params.action === "confirm") {
    order.status = "DELIVERED_CONFIRMED";
    order.deliveryDaysRemaining = 0;
    order.deliveryNote =
      params.note?.trim() || "Recebimento confirmado pelo cliente.";
  } else if (params.action === "dispute") {
    order.status = "DELIVERY_DISPUTED";
    order.deliveryNote =
      params.note?.trim() ||
      "Divergência apontada pelo cliente dentro da janela de 7 dias.";
    await enqueueUserNotification({
      userId: order.userId,
      kind: "delivery_window_7d",
      title: `Divergência registrada no pedido ${order.code}`,
      message:
        "Nossa equipe recebeu seu apontamento e já iniciou a tratativa.",
      href: "/pedidos",
    });
  } else {
    order.status = "DELIVERED_AUTO_CONFIRMED";
    order.deliveryDaysRemaining = 0;
    order.deliveryNote =
      "Questionário encerrado após 7 dias sem manifestação — entrega confirmada automaticamente com apontamento registrado.";
  }

  return order;
}
