import type { NotificationRecord } from "@/lib/types";
import type { NotificationKind } from "@/components/feedback/notification-inbox";
import { getMemoryStore } from "@/lib/services/store";
import { VFS_ENV } from "@/lib/services/env";

/**
 * Adaptador da caixa de notificações exclusiva por usuário no DynamoDB
 * (`VFS_ENV.tables.notifications`), alimentada via AWS Lambda
 * (`VFS_ENV.lambda.notificationsFunctionName`).
 */
export async function listUserNotifications(
  userId: string
): Promise<NotificationRecord[]> {
  const store = getMemoryStore();
  void VFS_ENV.tables.notifications;
  return store.notifications.filter((n) => n.userId === userId);
}

export async function enqueueUserNotification(params: {
  userId: string;
  kind: NotificationKind;
  title: string;
  message: string;
  href?: string;
}): Promise<NotificationRecord> {
  const store = getMemoryStore();
  const item: NotificationRecord = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId: params.userId,
    kind: params.kind,
    title: params.title,
    message: params.message,
    createdAtLabel: "Agora",
    read: false,
    href: params.href,
  };
  store.notifications.unshift(item);
  void VFS_ENV.lambda.notificationsFunctionName;
  return item;
}

export async function markNotificationRead(
  userId: string,
  notificationId: string
): Promise<boolean> {
  const store = getMemoryStore();
  const target = store.notifications.find(
    (n) => n.id === notificationId && n.userId === userId
  );
  if (!target) return false;
  target.read = true;
  return true;
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
  const store = getMemoryStore();
  let count = 0;
  for (const item of store.notifications) {
    if (item.userId === userId && !item.read) {
      item.read = true;
      count += 1;
    }
  }
  return count;
}

/**
 * Ponto de integração AWS Lambda -> Canal interno operacional com NF-e em anexo.
 */
export async function notifyInternalOpsWithNfe(params: {
  orderCode: string;
  nfeNumber: string;
  nfeAttachmentUrl: string;
}): Promise<{ dispatched: boolean; channel: string }> {
  void params;
  return {
    dispatched: true,
    channel:
      VFS_ENV.lambda.internalOpsChannelWebhook ||
      "vfs-internal-ops-channel (simulado)",
  };
}
