import test from "node:test";
import assert from "node:assert/strict";
import type { NotificationRecord, OrderRecord } from "@/lib/types";
import { createOrderLifecycleHandler } from "@/lambdas/order-lifecycle/handler";
import {
  createNotificationsWorkerHandler,
  type NotificationsWorkerEvent,
} from "@/lambdas/notifications-worker/handler";

function buildBaseOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  return {
    id: "ord_test_1",
    code: "#VFS-9001",
    userId: "user_b2b_1",
    customerName: "Empório Praia",
    customerDocument: "11.222.333/0001-44",
    front: "b2b",
    items: [],
    totalAmount: 500,
    paymentMethod: "pix",
    efipayChargeId: "efi_pix_1",
    internalChannelNotified: false,
    status: "AWAITING_PAYMENT",
    createdAt: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

test("PAYMENT_CONFIRMED emite NF-e, move para PREPARING e notifica canal interno + cliente", async () => {
  const savedOrders = new Map<string, OrderRecord>();
  savedOrders.set("ord_test_1", buildBaseOrder());
  const dispatched: NotificationsWorkerEvent[] = [];

  const handler = createOrderLifecycleHandler({
    getOrderById: async (id) => savedOrders.get(id) ?? null,
    saveOrder: async (order) => {
      savedOrders.set(order.id, order);
      return order;
    },
    findExpiredShippedOrders: async () => [],
    dispatchNotification: async (ev) => {
      dispatched.push(ev);
    },
    issueNfe: async (order) => ({
      nfeNumber: "NF-e 000.413.001",
      nfeS3Key: `pedidos/nfe/${order.id}/nfe-000413001.xml`,
      nfeAttachmentUrl: `/api/storage/file?key=pedidos%2Fnfe%2F${order.id}%2Fnfe-000413001.xml`,
      uploadedToS3: true,
    }),
    now: () => new Date("2026-12-01T12:00:00.000Z"),
  });

  const res = await handler({ type: "PAYMENT_CONFIRMED", orderId: "ord_test_1" });
  assert.equal(res.ok, true);
  assert.equal(res.order?.status, "PREPARING");
  assert.equal(res.order?.internalChannelNotified, true);
  assert.equal(res.order?.nfeNumber, "NF-e 000.413.001");
  assert.match(res.order?.nfeS3Key ?? "", /^pedidos\/nfe\/ord_test_1\//);
  assert.equal(dispatched.length, 2);
  assert.equal(dispatched[0]?.eventType, "INTERNAL_OPS_NFE");
  assert.equal(dispatched[1]?.eventType, "USER_NOTIFICATION");
});

test("ORDER_SHIPPED abre janela de 7 dias e SWEEP_7D_DEADLINE encerra com apontamento", async () => {
  const savedOrders = new Map<string, OrderRecord>();
  savedOrders.set("ord_test_1", buildBaseOrder({ status: "PREPARING" }));
  const dispatched: NotificationsWorkerEvent[] = [];
  let currentNow = new Date("2026-12-02T10:00:00.000Z");

  const handler = createOrderLifecycleHandler({
    getOrderById: async (id) => savedOrders.get(id) ?? null,
    saveOrder: async (order) => {
      savedOrders.set(order.id, order);
      return order;
    },
    findExpiredShippedOrders: async (nowIso) =>
      Array.from(savedOrders.values()).filter(
        (o) =>
          o.status === "SHIPPED" &&
          Boolean(o.deliveryConfirmDeadlineAt) &&
          (o.deliveryConfirmDeadlineAt as string) <= nowIso
      ),
    dispatchNotification: async (ev) => {
      dispatched.push(ev);
    },
    now: () => currentNow,
  });

  const shipRes = await handler({ type: "ORDER_SHIPPED", orderId: "ord_test_1" });
  assert.equal(shipRes.order?.status, "SHIPPED");
  assert.equal(
    shipRes.order?.deliveryConfirmDeadlineAt,
    "2026-12-09T10:00:00.000Z"
  );

  // Avança 8 dias (após expirar a janela de 7 dias)
  currentNow = new Date("2026-12-10T10:00:00.000Z");
  const sweepRes = await handler({ type: "SWEEP_7D_DEADLINE" });
  assert.equal(sweepRes.expiredCount, 1);
  assert.equal(sweepRes.order?.status, "DELIVERED_AUTO_CONFIRMED");
  assert.equal(sweepRes.order?.deliveryConfirmationType, "auto_7d");
  assert.match(sweepRes.order?.deliveryNote ?? "", /apontamento/i);
  assert.equal(dispatched.length, 2);
});

test("notifications-worker grava na tabela exclusiva do usuário e dispara canal interno NF-e", async () => {
  const created: NotificationRecord[] = [];
  let opsDispatched = false;

  const worker = createNotificationsWorkerHandler({
    createNotification: async (record) => {
      created.push(record);
      return record;
    },
    postInternalOpsWebhook: async () => {
      opsDispatched = true;
      return true;
    },
  });

  const userRes = await worker({
    eventType: "USER_NOTIFICATION",
    userId: "user_b2b_1",
    kind: "nfe",
    title: "NF-e emitida",
    message: "Sua nota fiscal está pronta.",
  });
  assert.equal(userRes.ok, true);
  assert.equal(created.length, 1);
  assert.equal(created[0]?.userId, "user_b2b_1");

  const opsRes = await worker({
    eventType: "INTERNAL_OPS_NFE",
    orderId: "ord_test_1",
    orderCode: "#VFS-9001",
    nfeNumber: "NF-e 000.413.001",
    nfeS3Key: "nfe/ord_test_1/000413001.pdf",
    nfeAttachmentUrl: "/api/orders/ord_test_1?nfe=pdf",
  });
  assert.equal(opsRes.ok, true);
  assert.equal(opsDispatched, true);
});
