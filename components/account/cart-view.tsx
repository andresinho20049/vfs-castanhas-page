"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useVfs } from "@/components/providers/vfs-provider";
import {
  Button,
  EmptyState,
  FrontBadge,
  StatusBadge,
} from "@/components";
import {
  ArrowRightIcon,
  ShoppingCartIcon,
  XIcon,
} from "@/components/ui/icons";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const SOURCE_LABEL = {
  manual: "Adicionado manualmente",
  card_action: "Via CardAction (Cajuzinho)",
  reorder: "Via Refazer Pedido",
} as const;

export function CartView() {
  const router = useRouter();
  const { cart, updateCartQuantity, removeFromCart, activeFront, setChatOpen } =
    useVfs();

  const subtotal = cart.reduce(
    (sum, item) => sum + (item.unitPrice ?? 0) * item.quantity,
    0
  );

  return (
    <div className="flex flex-col gap-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FrontBadge front={activeFront} />
            <StatusBadge status="info">Carrinho preservado</StatusBadge>
          </div>
          <h1 className="font-display text-3xl font-semibold text-ink">
            Seu Carrinho
          </h1>
          <p className="text-sm text-ink-secondary">
            Itens adicionados manualmente, via CardAction do Cajuzinho ou por
            Refazer Pedido convivem sem apagar suas escolhas.
          </p>
        </div>

        <Link
          href="/catalogo"
          className="text-sm font-semibold text-brand hover:text-brand-hover"
        >
          + Continuar escolhendo no catálogo
        </Link>
      </header>

      {cart.length === 0 ? (
        <EmptyState
          title="Seu carrinho está vazio"
          description="Adicione castanhas, doces ou displays no catálogo, refaça um pedido anterior ou peça sugestões ao Cajuzinho."
          icon={<ShoppingCartIcon className="h-6 w-6" />}
          actionLabel="Explorar catálogo"
          onAction={() => router.push("/catalogo")}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            {cart.map((item) => (
              <div
                key={item.productId}
                className="flex flex-col justify-between gap-4 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-5 shadow-vfs-card sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <FrontBadge front={item.front} compact />
                    <span className="rounded-full bg-surface-alt px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                      {SOURCE_LABEL[item.source]}
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-semibold text-ink">
                    {item.name}
                  </h2>
                  <p className="text-xs text-ink-muted">{item.presentation}</p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="inline-flex items-center rounded-full border border-sand-border-strong bg-canvas">
                    <button
                      type="button"
                      aria-label={`Diminuir quantidade de ${item.name}`}
                      onClick={() =>
                        updateCartQuantity(item.productId, item.quantity - 1)
                      }
                      className="h-9 w-9 text-sm font-bold text-ink hover:bg-surface-alt rounded-l-full cursor-pointer"
                    >
                      −
                    </button>
                    <span className="min-w-8 text-center text-sm font-semibold text-ink">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Aumentar quantidade de ${item.name}`}
                      onClick={() =>
                        updateCartQuantity(item.productId, item.quantity + 1)
                      }
                      className="h-9 w-9 text-sm font-bold text-ink hover:bg-surface-alt rounded-r-full cursor-pointer"
                    >
                      +
                    </button>
                  </div>

                  <div className="min-w-24 text-right">
                    <p className="font-display text-base font-bold text-ink">
                      {item.unitPrice != null
                        ? brl.format(item.unitPrice * item.quantity)
                        : "Sob consulta"}
                    </p>
                    {item.unitPrice != null && (
                      <p className="text-[11px] text-ink-muted">
                        {brl.format(item.unitPrice)} / {item.unitLabel}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-label={`Remover ${item.name}`}
                    onClick={() => removeFromCart(item.productId)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-status-error-soft hover:text-status-error cursor-pointer"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <aside className="h-fit space-y-4 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-6 shadow-vfs-card lg:col-span-4">
            <h2 className="font-display text-lg font-semibold text-ink">
              Resumo do Pedido
            </h2>
            <div className="space-y-2 border-b border-sand-border pb-4 text-sm">
              <div className="flex justify-between text-ink-secondary">
                <span>Itens no carrinho</span>
                <span className="font-semibold text-ink">
                  {cart.reduce((s, i) => s + i.quantity, 0)}
                </span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>Subtotal estimado</span>
                <span className="font-display text-lg font-bold text-ink">
                  {brl.format(subtotal)}
                </span>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              No próximo passo você escolhe o pagamento via{" "}
              <strong className="text-ink">EfiPay</strong> (Cartão de Crédito,
              Pix ou Boleto) e informa os dados fiscais para emissão da NF-e.
            </p>
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              rightIcon={<ArrowRightIcon className="h-4 w-4" />}
              onClick={() => router.push("/checkout")}
            >
              Ir para o Checkout (EfiPay)
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => setChatOpen(true)}
            >
              Ajustar itens com o Cajuzinho
            </Button>
          </aside>
        </div>
      )}
    </div>
  );
}
