import type { NotificationRecord } from "@/lib/types";
import type { NotificationKind } from "@/components/feedback/notification-inbox";
import { notificationsRepository } from "@/lib/repositories/notifications-repository";
import { dispatchNotificationsLambda } from "@/lib/aws/lambda-dispatcher";

/**
 * Serviço da caixa de notificações exclusiva por usuário no DynamoDB
 * (`vfs-user-notifications`), alimentada pela função AWS Lambda `notifications-worker`.
 */
export async function listUserNotifications(
  userId: string
): Promise<NotificationRecord[]> {
  return notificationsRepository.listByUser(userId);
}

export async function enqueueUserNotification(params: {
  userId: string;
  kind: NotificationKind;
  title: string;
  message: string;
  href?: string;
}): Promise<{ ok: boolean; notificationId?: string }> {
  const res = await dispatchNotificationsLambda({
    eventType: "USER_NOTIFICATION",
    userId: params.userId,
    kind: params.kind,
    title: params.title,
    message: params.message,
    href: params.href,
  });
  return { ok: res.ok, notificationId: res.notificationId };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string
): Promise<boolean> {
  return notificationsRepository.markRead(userId, notificationId);
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
  return notificationsRepository.markAllRead(userId);
}

export async function notifyInternalOpsWithNfe(params: {
  orderId: string;
  orderCode: string;
  nfeNumber: string;
  nfeS3Key: string;
  nfeAttachmentUrl: string;
}): Promise<{ dispatched: boolean }> {
  const res = await dispatchNotificationsLambda({
    eventType: "INTERNAL_OPS_NFE",
    ...params,
  });
  return { dispatched: Boolean(res.internalChannelDispatched) };
}
