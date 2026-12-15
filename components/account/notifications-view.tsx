"use client";

import { useCallback, useEffect, useState } from "react";
import type { NotificationRecord } from "@/lib/types";
import { useVfs } from "@/components/providers/vfs-provider";
import { ErrorState, NotificationInbox, StatusBadge } from "@/components";

export function NotificationsView() {
  const { refreshNotificationsCount } = useVfs();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      const data = (await res.json()) as {
        notifications?: NotificationRecord[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(
          data.error ?? "Falha ao buscar notificações no DynamoDB."
        );
      }
      setNotifications(data.notifications ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar sua caixa de notificações."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        const data = (await res.json()) as {
          notifications?: NotificationRecord[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            data.error ?? "Falha ao buscar notificações no DynamoDB."
          );
        }
        if (!cancelled) setNotifications(data.notifications ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar sua caixa de notificações."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleMarkAsRead(id: string) {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    await refreshNotificationsCount();
  }

  async function handleMarkAllAsRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await refreshNotificationsCount();
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      <header className="space-y-1">
        <StatusBadge status="info">
          DynamoDB `vfs-user-notifications` • AWS Lambda
        </StatusBadge>
        <h1 className="font-display text-3xl font-semibold text-ink">
          Notificações
        </h1>
        <p className="text-sm text-ink-secondary">
          Atualizações de pagamento EfiPay, emissão de NF-e, envio e lembretes
          da janela de 7 dias para confirmação de entrega.
        </p>
      </header>

      {error ? (
        <ErrorState
          description={error}
          onRetry={() => void loadNotifications()}
        />
      ) : (
        <NotificationInbox
          notifications={notifications}
          loading={loading}
          onMarkAsRead={(id) => void handleMarkAsRead(id)}
          onMarkAllAsRead={() => void handleMarkAllAsRead()}
        />
      )}
    </div>
  );
}
