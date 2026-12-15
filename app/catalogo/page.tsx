"use client";

import { useEffect, useState } from "react";
import type { CatalogProduct, ProductCategory } from "@/lib/types";
import { useVfs } from "@/components/providers/vfs-provider";
import {
  EmptyState,
  ErrorState,
  FrontBadge,
  FrontModeSelector,
  ProductCard,
  ProductCardSkeleton,
} from "@/components";

const CATEGORIES: Array<ProductCategory | "all"> = [
  "all",
  "Castanhas Selecionadas",
  "Doces Tradicionais",
  "Displays para PDV",
];

export default function CatalogoPage() {
  const { activeFront, setActiveFront, addToCart, openChatWithPrompt } =
    useVfs();
  const [category, setCategory] = useState<ProductCategory | "all">("all");
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          front: activeFront,
          category,
        });
        if (query.trim()) params.set("q", query.trim());

        const res = await fetch(`/api/products?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Falha ao buscar catálogo.");
        const data = (await res.json()) as { products: CatalogProduct[] };
        if (!cancelled) setProducts(data.products);
      } catch {
        if (!cancelled) setError("Não foi possível carregar o catálogo.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [activeFront, category, query]);

  return (
    <div className="flex flex-col gap-8 pb-6">
      <header className="flex flex-col gap-5 rounded-[var(--radius-vfs-xl)] border border-sand-border bg-surface p-6 shadow-vfs-card sm:p-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <FrontBadge front={activeFront} />
          <h1 className="font-display text-3xl font-semibold text-ink">
            Catálogo VFS Castanhas
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
            {activeFront === "b2c"
              ? "Varejo (B2C): potes, unidades e caixas prontas para consumo com compra simples."
              : "Atacado & Parcerias (B2B): castanhas selecionadas em volume, doces tradicionais e displays para PDV com NF-e."}
          </p>
        </div>

        <div className="flex flex-col items-start gap-1.5 lg:items-end">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Transição imediata B2C / B2B
          </span>
          <FrontModeSelector value={activeFront} onChange={setActiveFront} />
        </div>
      </header>

      {/* Filtros por categoria + Busca */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? activeFront === "b2b"
                      ? "border-coastal bg-coastal text-ink-inverse"
                      : "border-brand bg-brand text-ink-inverse"
                    : "border-sand-border bg-surface text-ink-secondary hover:bg-surface-alt hover:text-ink"
                }`}
              >
                {cat === "all" ? "Todas as categorias" : cat}
              </button>
            );
          })}
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar castanhas, doces ou displays..."
          aria-label="Buscar produtos no catálogo"
          className="h-10 w-full rounded-full border border-sand-border-strong bg-surface px-4 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none sm:w-72"
        />
      </div>

      {/* Grid de produtos */}
      {error ? (
        <ErrorState
          description={error}
          onRetry={() => {
            setQuery("");
            setCategory("all");
          }}
        />
      ) : loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <ProductCardSkeleton />
          <ProductCardSkeleton />
          <ProductCardSkeleton />
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          title="Nenhum item encontrado neste filtro"
          description="Tente limpar a busca ou alternar entre Varejo (B2C) e Atacado (B2B)."
          actionLabel="Limpar filtros"
          onAction={() => {
            setCategory("all");
            setQuery("");
          }}
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onAddToCart={(p) =>
                addToCart({
                  productId: p.id,
                  name: p.name,
                  presentation: p.presentation,
                  unitPrice: p.price ?? null,
                  unitLabel: p.unitLabel ?? "unidade",
                  source: "manual",
                  front: p.front,
                })
              }
              onConsultPrice={(p) =>
                openChatWithPrompt(
                  `Quero consultar o preço de ${p.name} (${p.presentation}) para minha operação.`
                )
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
