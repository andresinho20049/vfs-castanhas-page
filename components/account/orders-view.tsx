"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { OrderRecord, OrderStatus } from "@/lib/types";
import { useVfs } from "@/components/providers/vfs-provider";
import {
  Button,
  DeliveryWindowBanner,
  EmptyState,
  ErrorState,
  FrontBadge,
  Skeleton,
  StatusBadge,
  type SemanticStatus,
} from "@/components";
import { RefreshCwIcon } from "@/components/ui/icons";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const STATUS_META: Record<
  OrderStatus,
  { label: string; tone: SemanticStatus }
> = {
  AWAITING_PAYMENT: { label: "Aguardando pagamento (EfiPay)", tone: "neutral" },
  PAYMENT_VALIDATED: { label: "Pagamento validado", tone: "info" },
  NFE_ISSUED: { label: "NF-e gerada", tone: "info" },
  PREPARING: { label: "Em preparação (NF-e na operação)", tone: "info" },
  SHIPPED: { label: "Enviado • Janela de 7 dias", tone: "warning" },
  DELIVERED_CONFIRMED: { label: "Entrega confirmada", tone: "success" },
  DELIVERED_AUTO_CONFIRMED: {
    label: "Confirmado após 7 dias (c/ apontamento)",
    tone: "success",
  },
  DELIVERY_DISPUTED: { label: "Divergência apontada", tone: "error" },
};

export function OrdersView() {
  const router = useRouter();
  const { reorderFromOrder, session, logout, refreshNotificationsCount } =
    useVfs();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", { cache: "no-store" });
      const data = (await res.json()) as {
        orders?: OrderRecord[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Falha ao buscar pedidos no DynamoDB.");
      }
      setOrders(data.orders ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar seu histórico de pedidos."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const res = await fetch("/api/orders", { cache: "no-store" });
        const data = (await res.json()) as {
          orders?: OrderRecord[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error ?? "Falha ao buscar pedidos no DynamoDB.");
        }
        if (!cancelled) setOrders(data.orders ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar seu histórico de pedidos."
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

  async function handleDeliveryAction(
    orderId: string,
    action: "confirm_delivery" | "dispute_delivery"
  ) {
    const note =
      action === "dispute_delivery"
        ? window.prompt(
            "Descreva brevemente a divergência encontrada na entrega:"
          ) ?? undefined
        : undefined;

    const res = await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, note }),
    });
    if (res.ok) {
      await loadOrders();
      await refreshNotificationsCount();
    }
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <StatusBadge status="info">
            Logado como {session.name ?? "Cliente VFS"}
          </StatusBadge>
          <h1 className="font-display text-3xl font-semibold text-ink">
            Meus Pedidos
          </h1>
          <p className="text-sm text-ink-secondary">
            Acompanhe NF-e, envio, confirmação de entrega em 7 dias ou clique em{" "}
            <strong className="text-ink">Refazer Pedido</strong> para somar os
            itens ao seu carrinho atual sem apagar itens já selecionados.
          </p>
        </div>

        <Button variant="ghost" size="sm" onClick={() => void logout()}>
          Sair da conta
        </Button>
      </header>

      {error ? (
        <ErrorState description={error} onRetry={() => void loadOrders()} />
      ) : loading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          title="Você ainda não tem pedidos"
          description="Explore o catálogo de varejo (B2C) ou atacado (B2B) para fazer seu primeiro pedido."
          actionLabel="Ir para o catálogo"
          onAction={() => router.push("/catalogo")}
        />
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const meta = STATUS_META[order.status];
            return (
              <article
                key={order.id}
                className="space-y-4 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-6 shadow-vfs-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sand-border pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-bold text-ink">
                        {order.code}
                      </span>
                      <FrontBadge front={order.front} compact />
                      <StatusBadge
                        status={meta.tone}
                        pulse={order.status === "SHIPPED"}
                      >
                        {meta.label}
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-ink-muted">
                      EfiPay ({order.paymentMethod.toUpperCase()} •{" "}
                      <span className="font-mono">{order.efipayChargeId}</span>)
                      {" • "}
                      {order.nfeNumber ? (
                        order.nfeAttachmentUrl ? (
                          <a
                            href={order.nfeAttachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-brand underline underline-offset-4 hover:text-brand-hover"
                          >
                            {order.nfeNumber} (Baixar NF-e)
                          </a>
                        ) : (
                          order.nfeNumber
                        )
                      ) : (
                        "NF-e pendente"
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-display text-xl font-bold text-ink">
                      {brl.format(order.totalAmount)}
                    </span>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<RefreshCwIcon className="h-3.5 w-3.5" />}
                      onClick={() => reorderFromOrder(order.items)}
                    >
                      Refazer Pedido
                    </Button>
                  </div>
                </div>

                {/* Itens */}
                <ul className="space-y-1.5 text-sm">
                  {order.items.map((item) => (
                    <li
                      key={`${order.id}_${item.productId}`}
                      className="flex items-center justify-between gap-2 text-ink-secondary"
                    >
                      <span>
                        <strong className="text-ink">{item.quantity}x</strong>{" "}
                        {item.name} ({item.presentation})
                      </span>
                      <span className="font-semibold text-ink">
                        {brl.format(item.unitPrice * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Janela de 7 dias para dupla validação de entrega */}
                {order.status === "SHIPPED" && (
                  <DeliveryWindowBanner
                    orderCode={order.code}
                    daysRemaining={order.deliveryDaysRemaining ?? 7}
                    onConfirmDelivery={() =>
                      void handleDeliveryAction(order.id, "confirm_delivery")
                    }
                    onReportIssue={() =>
                      void handleDeliveryAction(order.id, "dispute_delivery")
                    }
                  />
                )}

                {order.deliveryNote && (
                  <p className="rounded-[var(--radius-vfs-sm)] border border-sand-border bg-surface-alt/70 px-3.5 py-2 text-xs text-ink-secondary">
                    <strong className="text-ink">Registro de entrega:</strong>{" "}
                    {order.deliveryNote}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
