"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { StatusBadge, type SemanticStatus } from "@/components/ui/front-mode";
import { EmptyState, Skeleton } from "@/components/feedback/states";
import {
  AlertTriangleIcon,
  BellIcon,
  CheckCircleIcon,
  InfoIcon,
  PackageIcon,
} from "@/components/ui/icons";

export type NotificationKind =
  | "payment"
  | "nfe"
  | "shipping"
  | "delivery_window_7d"
  | "community";

export interface UserNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  createdAtLabel: string;
  read: boolean;
  href?: string;
}

export interface NotificationInboxProps {
  notifications: UserNotification[];
  loading?: boolean;
  onMarkAsRead?: (id: string) => void;
  onMarkAllAsRead?: () => void;
  className?: string;
}

const kindMeta: Record<
  NotificationKind,
  { label: string; status: SemanticStatus }
> = {
  payment: { label: "Pagamento EfiPay", status: "success" },
  nfe: { label: "NF-e emitida", status: "info" },
  shipping: { label: "Envio confirmado", status: "info" },
  delivery_window_7d: { label: "Prazo de 7 dias", status: "warning" },
  community: { label: "Comunidade", status: "neutral" },
};

function NotificationIcon({ kind }: { kind: NotificationKind }) {
  switch (kind) {
    case "payment":
      return <CheckCircleIcon className="h-4.5 w-4.5 text-status-success" />;
    case "delivery_window_7d":
      return <AlertTriangleIcon className="h-4.5 w-4.5 text-status-warning" />;
    case "shipping":
      return <PackageIcon className="h-4.5 w-4.5 text-coastal" />;
    default:
      return <InfoIcon className="h-4.5 w-4.5 text-status-info" />;
  }
}

export function NotificationInbox({
  notifications,
  loading = false,
  onMarkAsRead,
  onMarkAllAsRead,
  className,
}: NotificationInboxProps) {
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible =
    filter === "unread" ? notifications.filter((n) => !n.read) : notifications;

  return (
    <section
      aria-label="Caixa de notificações do usuário"
      className={cn(
        "overflow-hidden rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface shadow-vfs-card",
        className
      )}
    >
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand-border bg-surface-alt/65 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-sand-border bg-surface text-brand">
            <BellIcon className="h-4.5 w-4.5" />
          </span>
          <div>
            <h2 className="font-display text-base font-semibold text-ink">
              Caixa de Notificações
            </h2>
            <p className="text-xs text-ink-muted">
              {unreadCount > 0
                ? `${unreadCount} ${unreadCount === 1 ? "não lida" : "não lidas"}`
                : "Tudo em dia por aqui"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full border border-sand-border bg-surface p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={cn(
                "rounded-full px-2.5 py-1 transition-colors cursor-pointer",
                filter === "all"
                  ? "bg-brand text-ink-inverse"
                  : "text-ink-secondary hover:text-ink"
              )}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={cn(
                "rounded-full px-2.5 py-1 transition-colors cursor-pointer",
                filter === "unread"
                  ? "bg-brand text-ink-inverse"
                  : "text-ink-secondary hover:text-ink"
              )}
            >
              Não lidas ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && onMarkAllAsRead && (
            <button
              type="button"
              onClick={onMarkAllAsRead}
              className="text-xs font-semibold text-brand hover:text-brand-hover cursor-pointer"
            >
              Marcar todas
            </button>
          )}
        </div>
      </div>

      {/* Lista */}
      <div className="divide-y divide-sand-border">
        {loading ? (
          <div className="space-y-4 p-5">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : visible.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Nenhuma notificação para exibir"
              description="Avisos de pagamento EfiPay, emissão de NF-e, envio e prazo de confirmação de 7 dias aparecem aqui."
              icon={<BellIcon className="h-5 w-5" />}
            />
          </div>
        ) : (
          visible.map((item) => {
            const meta = kindMeta[item.kind];
            return (
              <div
                key={item.id}
                className={cn(
                  "flex items-start gap-3.5 px-5 py-4 transition-colors",
                  !item.read ? "bg-brand-soft/35" : "bg-surface hover:bg-surface-alt/40"
                )}
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-sand-border bg-surface">
                  <NotificationIcon kind={item.kind} />
                </span>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge
                      status={meta.status}
                      pulse={!item.read && item.kind === "delivery_window_7d"}
                    >
                      {meta.label}
                    </StatusBadge>
                    <span className="text-xs text-ink-muted">
                      {item.createdAtLabel}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-ink">{item.title}</p>
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    {item.message}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {item.href && (
                      <Link
                        href={item.href}
                        className="text-xs font-semibold text-brand hover:text-brand-hover"
                      >
                        Abrir detalhe →
                      </Link>
                    )}
                    {!item.read && onMarkAsRead && (
                      <button
                        type="button"
                        onClick={() => onMarkAsRead(item.id)}
                        className="text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                      >
                        Marcar como lida
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
