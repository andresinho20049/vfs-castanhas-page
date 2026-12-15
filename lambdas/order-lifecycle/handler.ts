import type { OrderRecord } from "@/lib/types";
import { ordersRepository } from "@/lib/repositories/orders-repository";
import {
  generateAndStoreNfeInS3,
  type IssuedNfeResult,
} from "@/lib/nfe/nfe-generator";
import {
  handler as localNotificationsHandler,
  type NotificationsWorkerEvent,
} from "@/lambdas/notifications-worker/handler";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export type OrderLifecycleEvent =
  | {
      type: "PAYMENT_CONFIRMED";
      orderId: string;
    }
  | {
      type: "ORDER_SHIPPED";
      orderId: string;
    }
  | {
      type: "DELIVERY_FEEDBACK";
      orderId: string;
      userId: string;
      decision: "confirm" | "dispute";
      note?: string;
    }
  | {
      type: "SWEEP_7D_DEADLINE";
      /** Opcional: força encerramento de um pedido específico (admin/teste). */
      orderId?: string;
    };

export interface OrderLifecycleResult {
  ok: boolean;
  type: OrderLifecycleEvent["type"];
  order?: OrderRecord | null;
  expiredCount?: number;
}

export interface OrderLifecycleDeps {
  getOrderById: (orderId: string) => Promise<OrderRecord | null>;
  saveOrder: (
    order: OrderRecord,
    auditEvent?: { type: string; detail: string }
  ) => Promise<OrderRecord>;
  findExpiredShippedOrders: (nowIso: string) => Promise<OrderRecord[]>;
  dispatchNotification: (event: NotificationsWorkerEvent) => Promise<unknown>;
  issueNfe?: (order: OrderRecord) => Promise<IssuedNfeResult>;
  now: () => Date;
}

const defaultDeps: OrderLifecycleDeps = {
  getOrderById: (id) => ordersRepository.getById(id),
  saveOrder: (order, audit) => ordersRepository.save(order, audit),
  findExpiredShippedOrders: (nowIso) =>
    ordersRepository.findExpiredShippedOrders(nowIso),
  dispatchNotification: (event) => localNotificationsHandler(event),
  issueNfe: (order) => generateAndStoreNfeInS3(order),
  now: () => new Date(),
};

export function createOrderLifecycleHandler(
  deps: OrderLifecycleDeps = defaultDeps
) {
  const issueNfe = deps.issueNfe ?? generateAndStoreNfeInS3;

  return async function orderLifecycleHandler(
    event: OrderLifecycleEvent
  ): Promise<OrderLifecycleResult> {
    if (event.type === "PAYMENT_CONFIRMED") {
      const order = await deps.getOrderById(event.orderId);
      if (!order) return { ok: false, type: event.type, order: null };

      const { nfeNumber, nfeS3Key, nfeAttachmentUrl } = await issueNfe(order);

      const updated: OrderRecord = {
        ...order,
        nfeNumber,
        nfeS3Key,
        nfeAttachmentUrl,
        internalChannelNotified: true,
        status: "PREPARING",
      };

      await deps.saveOrder(updated, {
        type: "PAYMENT_VALIDATED_AND_NFE_ISSUED",
        detail: `Pagamento EfiPay validado, ${nfeNumber} emitida e canal interno operacional notificado.`,
      });

      await deps.dispatchNotification({
        eventType: "INTERNAL_OPS_NFE",
        orderId: updated.id,
        orderCode: updated.code,
        nfeNumber,
        nfeS3Key,
        nfeAttachmentUrl,
      });

      await deps.dispatchNotification({
        eventType: "USER_NOTIFICATION",
        userId: updated.userId,
        kind: "nfe",
        title: `Pagamento validado e ${nfeNumber} emitida (${updated.code})`,
        message:
          "Seu pedido entrou em preparação. Nossa equipe operacional recebeu a NF-e em anexo.",
        href: "/pedidos",
      });

      return { ok: true, type: event.type, order: updated };
    }

    if (event.type === "ORDER_SHIPPED") {
      const order = await deps.getOrderById(event.orderId);
      if (!order) return { ok: false, type: event.type, order: null };

      const now = deps.now();
      const deadline = new Date(now.getTime() + SEVEN_DAYS_MS);
      const updated: OrderRecord = {
        ...order,
        status: "SHIPPED",
        shippedAt: now.toISOString(),
        deliveryConfirmDeadlineAt: deadline.toISOString(),
        deliveryDaysRemaining: 7,
      };

      await deps.saveOrder(updated, {
        type: "ORDER_SHIPPED",
        detail: `Envio confirmado pela VFS Castanhas. Janela de 7 dias aberta até ${deadline.toISOString()}.`,
      });

      await deps.dispatchNotification({
        eventType: "USER_NOTIFICATION",
        userId: updated.userId,
        kind: "delivery_window_7d",
        title: `Pedido ${updated.code} enviado — janela de 7 dias aberta`,
        message:
          "A VFS Castanhas confirmou o envio. Você tem até 7 dias para confirmar o recebimento ou apontar divergência.",
        href: "/pedidos",
      });

      return { ok: true, type: event.type, order: updated };
    }

    if (event.type === "DELIVERY_FEEDBACK") {
      const order = await deps.getOrderById(event.orderId);
      if (!order || order.userId !== event.userId) {
        return { ok: false, type: event.type, order: null };
      }

      const nowIso = deps.now().toISOString();
      const updated: OrderRecord =
        event.decision === "confirm"
          ? {
              ...order,
              status: "DELIVERED_CONFIRMED",
              deliveryDaysRemaining: 0,
              deliveryConfirmedAt: nowIso,
              deliveryConfirmationType: "manual",
              deliveryNote:
                event.note?.trim() || "Recebimento confirmado pelo cliente.",
            }
          : {
              ...order,
              status: "DELIVERY_DISPUTED",
              deliveryConfirmationType: "disputed",
              deliveryNote:
                event.note?.trim() ||
                "Divergência apontada pelo cliente dentro da janela de 7 dias.",
            };

      await deps.saveOrder(updated, {
        type:
          event.decision === "confirm"
            ? "DELIVERY_CONFIRMED_MANUAL"
            : "DELIVERY_DISPUTED",
        detail: updated.deliveryNote ?? "",
      });

      if (event.decision === "dispute") {
        await deps.dispatchNotification({
          eventType: "USER_NOTIFICATION",
          userId: updated.userId,
          kind: "delivery_window_7d",
          title: `Divergência registrada no pedido ${updated.code}`,
          message:
            "Recebemos seu apontamento na janela de 7 dias e nossa equipe já iniciou a tratativa.",
          href: "/pedidos",
        });
      }

      return { ok: true, type: event.type, order: updated };
    }

    // SWEEP_7D_DEADLINE (EventBridge agendado ou disparo manual para 1 pedido)
    const nowIso = deps.now().toISOString();
    const targets: OrderRecord[] = event.orderId
      ? ((await deps.getOrderById(event.orderId))
          ? [(await deps.getOrderById(event.orderId)) as OrderRecord]
          : [])
      : await deps.findExpiredShippedOrders(nowIso);

    let expiredCount = 0;
    let lastUpdated: OrderRecord | null = null;

    for (const order of targets) {
      if (order.status !== "SHIPPED") continue;

      const updated: OrderRecord = {
        ...order,
        status: "DELIVERED_AUTO_CONFIRMED",
        deliveryDaysRemaining: 0,
        deliveryConfirmedAt: nowIso,
        deliveryConfirmationType: "auto_7d",
        deliveryNote:
          "Questionário encerrado após 7 dias sem manifestação — entrega confirmada automaticamente com apontamento registrado.",
      };

      await deps.saveOrder(updated, {
        type: "DELIVERY_AUTO_CONFIRMED_7D",
        detail: updated.deliveryNote ?? "",
      });

      await deps.dispatchNotification({
        eventType: "USER_NOTIFICATION",
        userId: updated.userId,
        kind: "delivery_window_7d",
        title: `Entrega do pedido ${updated.code} confirmada após 7 dias`,
        message:
          "O prazo de 7 dias encerrou sem manifestação. A entrega foi confirmada automaticamente e o apontamento foi registrado.",
        href: "/pedidos",
      });

      expiredCount += 1;
      lastUpdated = updated;
    }

    return {
      ok: true,
      type: event.type,
      order: lastUpdated,
      expiredCount,
    };
  };
}

export const handler = createOrderLifecycleHandler();
