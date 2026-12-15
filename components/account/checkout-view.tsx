"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { OrderRecord, PaymentMethod } from "@/lib/types";
import { useVfs } from "@/components/providers/vfs-provider";
import { Button, EmptyState, FrontBadge, StatusBadge } from "@/components";
import { CheckCircleIcon, ShoppingCartIcon } from "@/components/ui/icons";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const PAYMENT_OPTIONS: Array<{
  id: PaymentMethod;
  title: string;
  desc: string;
}> = [
  {
    id: "pix",
    title: "Pix (EfiPay)",
    desc: "Validação instantânea e liberação imediata da NF-e.",
  },
  {
    id: "credit_card",
    title: "Cartão de Crédito (EfiPay)",
    desc: "Aprovação rápida para varejo e reposição B2B.",
  },
  {
    id: "boleto",
    title: "Boleto Bancário (EfiPay)",
    desc: "Ideal para faturamento corporativo com compensação automática.",
  },
];

const POST_ORDER_STEPS = [
  "Pagamento validado (EfiPay)",
  "NF-e gerada automaticamente",
  "Preparação (notificação ao canal interno c/ NF-e anexa)",
  "Envio confirmado pela VFS Castanhas",
  "Dupla validação de entrega (janela de 7 dias)",
];

export function CheckoutView() {
  const router = useRouter();
  const {
    cart,
    clearCart,
    activeFront,
    session,
    refreshNotificationsCount,
  } = useVfs();

  const [customerName, setCustomerName] = useState(session.name ?? "");
  const [customerDocument, setCustomerDocument] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("pix");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);

  const payableItems = cart.filter((i) => i.unitPrice != null);
  const total = payableItems.reduce(
    (sum, i) => sum + (i.unitPrice ?? 0) * i.quantity,
    0
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (payableItems.length === 0) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customerName || session.name || "Cliente VFS",
          customerDocument: customerDocument || "000.000.000-00",
          front: activeFront,
          paymentMethod,
          items: payableItems.map((i) => ({
            productId: i.productId,
            name: i.name,
            presentation: i.presentation,
            unitPrice: i.unitPrice ?? 0,
            unitLabel: i.unitLabel,
            quantity: i.quantity,
            front: i.front,
          })),
        }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Erro ao criar pedido.");
      }
      const data = (await res.json()) as { order: OrderRecord };
      setCreatedOrder(data.order);
      clearCart();
      await refreshNotificationsCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao processar pedido.");
    } finally {
      setSubmitting(false);
    }
  }

  if (createdOrder) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 py-4 animate-vfs-fade-up">
        <div className="rounded-[var(--radius-vfs-xl)] border border-status-success-border bg-surface p-7 shadow-vfs-card">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-status-success-soft text-status-success">
              <CheckCircleIcon className="h-6 w-6" />
            </span>
            <div>
              <StatusBadge status="success">Pedido registrado</StatusBadge>
              <h1 className="mt-1 font-display text-2xl font-semibold text-ink">
                Pedido {createdOrder.code} enviado para a operação!
              </h1>
            </div>
          </div>

          <dl className="mt-5 grid gap-3 rounded-[var(--radius-vfs-md)] border border-sand-border bg-surface-alt/60 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-ink-muted">Cobrança EfiPay</dt>
              <dd className="font-mono font-semibold text-ink">
                {createdOrder.efipayChargeId}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">NF-e (Bucket S3)</dt>
              <dd className="font-mono font-semibold text-ink">
                {createdOrder.nfeNumber ? (
                  createdOrder.nfeAttachmentUrl ? (
                    <a
                      href={createdOrder.nfeAttachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand underline underline-offset-4 hover:text-brand-hover"
                    >
                      {createdOrder.nfeNumber} (baixar)
                    </a>
                  ) : (
                    createdOrder.nfeNumber
                  )
                ) : (
                  "Aguardando validação do pagamento"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Canal interno operacional</dt>
              <dd className="font-semibold text-status-success">
                {createdOrder.internalChannelNotified
                  ? "Notificado com NF-e em anexo"
                  : "Aguardando pagamento"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Total</dt>
              <dd className="font-display text-base font-bold text-ink">
                {brl.format(createdOrder.totalAmount)}
              </dd>
            </div>
          </dl>

          {createdOrder.paymentDetails?.pixCopyPaste && (
            <div className="mt-4 space-y-1.5 rounded-[var(--radius-vfs-md)] border border-coastal-border bg-coastal-soft/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-coastal">
                Pix Copia e Cola (EfiPay)
              </p>
              <p className="break-all font-mono text-xs text-ink">
                {createdOrder.paymentDetails.pixCopyPaste}
              </p>
            </div>
          )}

          {createdOrder.paymentDetails?.boletoBarcode && (
            <div className="mt-4 space-y-1.5 rounded-[var(--radius-vfs-md)] border border-brand-border bg-brand-soft/45 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand">
                Linha Digitável do Boleto (EfiPay)
              </p>
              <p className="break-all font-mono text-xs text-ink">
                {createdOrder.paymentDetails.boletoBarcode}
              </p>
              {createdOrder.paymentDetails.boletoPdfUrl && (
                <a
                  href={createdOrder.paymentDetails.boletoPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex text-xs font-semibold text-brand underline underline-offset-4"
                >
                  Abrir PDF do boleto →
                </a>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/pedidos"
              className="inline-flex h-10 items-center rounded-[var(--radius-vfs-md)] bg-brand px-4 text-sm font-semibold text-ink-inverse hover:bg-brand-hover"
            >
              Acompanhar em Meus Pedidos
            </Link>
            <Link
              href="/notificacoes"
              className="inline-flex h-10 items-center rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-alt"
            >
              Ver Caixa de Notificações
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <EmptyState
        title="Nenhum item pronto para checkout"
        description="Adicione produtos ao carrinho ou clique em Refazer Pedido no seu histórico para fechar uma nova compra."
        icon={<ShoppingCartIcon className="h-6 w-6" />}
        actionLabel="Ir para o catálogo"
        onAction={() => router.push("/catalogo")}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <FrontBadge front={activeFront} />
          <StatusBadge status="info">Checkout EfiPay + NF-e</StatusBadge>
        </div>
        <h1 className="font-display text-3xl font-semibold text-ink">
          Fechar Pedido
        </h1>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-[var(--radius-vfs-md)] border border-status-error-border bg-status-error-soft px-4 py-3 text-sm font-medium text-status-error"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Dados Fiscais para NF-e */}
          <section className="space-y-4 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-6 shadow-vfs-card">
            <h2 className="font-display text-lg font-semibold text-ink">
              1. Dados Fiscais (NF-e)
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="chk-name"
                  className="text-xs font-semibold uppercase tracking-wide text-ink-muted"
                >
                  Nome / Razão Social
                </label>
                <input
                  id="chk-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="h-10 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="chk-doc"
                  className="text-xs font-semibold uppercase tracking-wide text-ink-muted"
                >
                  CPF ou CNPJ
                </label>
                <input
                  id="chk-doc"
                  type="text"
                  required
                  value={customerDocument}
                  onChange={(e) => setCustomerDocument(e.target.value)}
                  placeholder="00.000.000/0001-00"
                  className="h-10 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Pagamento EfiPay */}
          <section className="space-y-4 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-6 shadow-vfs-card">
            <h2 className="font-display text-lg font-semibold text-ink">
              2. Pagamento via EfiPay
            </h2>
            <div className="space-y-2.5">
              {PAYMENT_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-[var(--radius-vfs-md)] border p-4 transition-colors ${
                    paymentMethod === opt.id
                      ? "border-brand bg-brand-soft/45"
                      : "border-sand-border bg-canvas hover:bg-surface-alt"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={opt.id}
                    checked={paymentMethod === opt.id}
                    onChange={() => setPaymentMethod(opt.id)}
                    className="mt-1 accent-brand"
                  />
                  <div>
                    <p className="text-sm font-semibold text-ink">{opt.title}</p>
                    <p className="text-xs text-ink-secondary">{opt.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </section>
        </div>

        {/* Resumo + Trilha Pós-Pedido */}
        <aside className="space-y-5 lg:col-span-5">
          <div className="space-y-4 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-6 shadow-vfs-card">
            <h2 className="font-display text-lg font-semibold text-ink">
              Itens do Pedido
            </h2>
            <ul className="divide-y divide-sand-border text-sm">
              {payableItems.map((item) => (
                <li
                  key={item.productId}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-ink">
                      {item.quantity}x {item.name}
                    </p>
                    <p className="text-xs text-ink-muted">{item.presentation}</p>
                  </div>
                  <span className="font-semibold text-ink">
                    {brl.format((item.unitPrice ?? 0) * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-sand-border pt-3">
              <span className="text-sm font-semibold text-ink-secondary">
                Total a pagar
              </span>
              <span className="font-display text-xl font-bold text-ink">
                {brl.format(total)}
              </span>
            </div>

            <Button
              type="submit"
              variant={activeFront === "b2b" ? "coastal" : "primary"}
              size="lg"
              loading={submitting}
              className="w-full"
            >
              Confirmar Pedido via EfiPay
            </Button>
          </div>

          <div className="rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface-alt/70 p-5">
            <h3 className="font-display text-sm font-semibold text-ink">
              Trilha pós-pedido VFS Castanhas
            </h3>
            <ol className="mt-3 space-y-2 text-xs text-ink-secondary">
              {POST_ORDER_STEPS.map((step, i) => (
                <li key={step} className="flex items-start gap-2">
                  <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-[10px] font-bold text-brand">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </form>
    </div>
  );
}
