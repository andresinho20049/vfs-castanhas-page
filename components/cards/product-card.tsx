"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import type { ProductFrontScope } from "@/lib/brand";
import { FrontBadge } from "@/components/ui/front-mode";
import { Button } from "@/components/ui/button";
import {
  MessageCircleIcon,
  PackageIcon,
  PlusIcon,
} from "@/components/ui/icons";

export interface ProductCardItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  front: ProductFrontScope;
  /** Ex.: "Pote 250g", "Caixa 1kg", "Display PDV c/ 24 un." */
  presentation: string;
  /** Valor em reais. Quando ausente ou `consultPrice = true`, exibe "Consulte o preço". */
  price?: number | null;
  /** Unidade de cobrança exibida junto ao preço (ex.: "unidade", "caixa", "display") */
  unitLabel?: string;
  consultPrice?: boolean;
  minVolumeNote?: string;
  highlightTag?: string;
  imageUrl?: string;
}

export interface ProductCardProps {
  product: ProductCardItem;
  onAddToCart?: (product: ProductCardItem) => void;
  onConsultPrice?: (product: ProductCardItem) => void;
  adding?: boolean;
  className?: string;
}

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function ProductCard({
  product,
  onAddToCart,
  onConsultPrice,
  adding = false,
  className,
}: ProductCardProps) {
  const isConsult = product.consultPrice || product.price == null;
  const isB2B = product.front === "b2b";

  return (
    <article
      className={cn(
        "vfs-card-interactive group flex flex-col overflow-hidden rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface shadow-vfs-card",
        className
      )}
    >
      {/* Área visual / mídia */}
      <div className="relative flex h-44 items-center justify-center overflow-hidden bg-surface-alt">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-103"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-ink-muted">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-sand-border bg-surface text-brand">
              <PackageIcon className="h-6 w-6" />
            </span>
            <span className="text-xs font-medium">{product.category}</span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          <FrontBadge front={product.front} compact />
          {product.highlightTag && (
            <span className="rounded-full bg-ink-bg/85 px-2.5 py-0.5 text-[11px] font-semibold text-ink-inverse backdrop-blur-xs">
              {product.highlightTag}
            </span>
          )}
        </div>
      </div>

      {/* Conteúdo */}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {product.presentation}
          </p>
          <h3 className="font-display text-lg font-semibold leading-snug text-ink">
            <Link
              href={`/catalogo/${product.slug}`}
              className="hover:text-brand transition-colors"
            >
              {product.name}
            </Link>
          </h3>
          <p className="line-clamp-2 text-sm leading-relaxed text-ink-secondary">
            {product.description}
          </p>
        </div>

        {/* Preço ou "Consulte o preço" */}
        <div className="mt-auto border-t border-sand-border pt-3">
          {isConsult ? (
            <div className="space-y-0.5">
              <p className="font-display text-lg font-semibold text-coastal">
                Consulte o preço
              </p>
              {product.minVolumeNote && (
                <p className="text-xs text-ink-muted">{product.minVolumeNote}</p>
              )}
            </div>
          ) : (
            <div className="space-y-0.5">
              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-xl font-bold text-ink">
                  {brlFormatter.format(product.price!)}
                </span>
                {product.unitLabel && (
                  <span className="text-xs font-medium text-ink-muted">
                    / {product.unitLabel}
                  </span>
                )}
              </div>
              {product.minVolumeNote && (
                <p className="text-xs text-ink-muted">{product.minVolumeNote}</p>
              )}
            </div>
          )}

          <div className="mt-3 flex items-center gap-2">
            {isConsult ? (
              <Button
                variant="coastal"
                size="sm"
                className="w-full"
                leftIcon={<MessageCircleIcon className="h-4 w-4" />}
                onClick={() => onConsultPrice?.(product)}
              >
                Consultar no assistente
              </Button>
            ) : (
              <Button
                variant={isB2B ? "coastal" : "primary"}
                size="sm"
                className="w-full"
                loading={adding}
                leftIcon={<PlusIcon className="h-4 w-4" />}
                onClick={() => onAddToCart?.(product)}
              >
                Adicionar ao carrinho
              </Button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
