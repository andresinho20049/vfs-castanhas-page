import type { NotificationRecord } from "@/lib/types";
import type { NotificationKind } from "@/components/feedback/notification-inbox";
import { notificationsRepository } from "@/lib/repositories/notifications-repository";
import { VFS_ENV } from "@/lib/services/env";

export type NotificationsWorkerEvent =
  | {
      eventType: "USER_NOTIFICATION";
      userId: string;
      kind: NotificationKind;
      title: string;
      message: string;
      href?: string;
    }
  | {
      eventType: "INTERNAL_OPS_NFE";
      orderId: string;
      orderCode: string;
      nfeNumber: string;
      nfeS3Key: string;
      nfeAttachmentUrl: string;
    };

export interface NotificationsWorkerResult {
  ok: boolean;
  eventType: NotificationsWorkerEvent["eventType"];
  notificationId?: string;
  internalChannelDispatched?: boolean;
}

export interface NotificationsWorkerDeps {
  createNotification: (
    record: NotificationRecord,
    sourceLambda: string
  ) => Promise<NotificationRecord>;
  postInternalOpsWebhook: (payload: {
    orderId: string;
    orderCode: string;
    nfeNumber: string;
    nfeS3Key: string;
    nfeAttachmentUrl: string;
  }) => Promise<boolean>;
}

const defaultDeps: NotificationsWorkerDeps = {
  createNotification: (record, source) =>
    notificationsRepository.create(record, source),
  postInternalOpsWebhook: async (payload) => {
    if (!VFS_ENV.lambda.internalOpsChannelWebhook) {
      return true;
    }
    const res = await fetch(VFS_ENV.lambda.internalOpsChannelWebhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "vfs-operacao-pedidos",
        text: `Pedido ${payload.orderCode} pago e pronto para separação. NF-e ${payload.nfeNumber} em anexo.`,
        attachment: {
          nfeNumber: payload.nfeNumber,
          s3Key: payload.nfeS3Key,
          url: payload.nfeAttachmentUrl,
        },
      }),
    });
    return res.ok;
  },
};

export function createNotificationsWorkerHandler(
  deps: NotificationsWorkerDeps = defaultDeps
) {
  return async function notificationsWorkerHandler(
    event: NotificationsWorkerEvent
  ): Promise<NotificationsWorkerResult> {
    if (event.eventType === "INTERNAL_OPS_NFE") {
      const dispatched = await deps.postInternalOpsWebhook({
        orderId: event.orderId,
        orderCode: event.orderCode,
        nfeNumber: event.nfeNumber,
        nfeS3Key: event.nfeS3Key,
        nfeAttachmentUrl: event.nfeAttachmentUrl,
      });
      return {
        ok: dispatched,
        eventType: event.eventType,
        internalChannelDispatched: dispatched,
      };
    }

    const record: NotificationRecord = {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: event.userId,
      kind: event.kind,
      title: event.title,
      message: event.message,
      createdAtLabel: "Agora",
      read: false,
      href: event.href,
    };

    const saved = await deps.createNotification(
      record,
      VFS_ENV.lambda.notificationsFunctionName
    );

    return {
      ok: true,
      eventType: event.eventType,
      notificationId: saved.id,
    };
  };
}

export const handler = createNotificationsWorkerHandler();
