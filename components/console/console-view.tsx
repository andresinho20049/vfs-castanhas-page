"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type {
  CatalogProduct,
  CommunityPostRecord,
  OrderRecord,
  ProductCategory,
} from "@/lib/types";
import type { ProductFrontScope } from "@/lib/brand";
import type { CommunityCategory } from "@/components/cards/community-card";
import {
  Button,
  FrontBadge,
  Skeleton,
  StatusBadge,
} from "@/components";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

type ConsoleTab = "produtos" | "pedidos" | "comunidade";

const EMPTY_FORM = {
  id: "",
  name: "",
  description: "",
  category: "Castanhas Selecionadas" as ProductCategory,
  front: "both" as ProductFrontScope,
  presentation: "",
  price: "",
  unitLabel: "pote",
  consultPrice: false,
  minVolumeNote: "",
};

export function ConsoleView() {
  const [tab, setTab] = useState<ConsoleTab>("produtos");
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [posts, setPosts] = useState<CommunityPostRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState(EMPTY_FORM);
  const [postForm, setPostForm] = useState({
    title: "",
    excerpt: "",
    category: "novidade" as CommunityCategory,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, ordRes, postRes] = await Promise.all([
        fetch("/api/products?includeInactive=true", { cache: "no-store" }),
        fetch("/api/orders?scope=all", { cache: "no-store" }),
        fetch("/api/community", { cache: "no-store" }),
      ]);
      const prodData = (await prodRes.json()) as { products?: CatalogProduct[] };
      const ordData = (await ordRes.json()) as { orders?: OrderRecord[] };
      const postData = (await postRes.json()) as {
        posts?: CommunityPostRecord[];
      };
      setProducts(prodData.products ?? []);
      setOrders(ordData.orders ?? []);
      setPosts(postData.posts ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [prodRes, ordRes, postRes] = await Promise.all([
          fetch("/api/products?includeInactive=true", { cache: "no-store" }),
          fetch("/api/orders?scope=all", { cache: "no-store" }),
          fetch("/api/community", { cache: "no-store" }),
        ]);
        if (cancelled) return;
        const prodData = (await prodRes.json()) as {
          products?: CatalogProduct[];
        };
        const ordData = (await ordRes.json()) as { orders?: OrderRecord[] };
        const postData = (await postRes.json()) as {
          posts?: CommunityPostRecord[];
        };
        setProducts(prodData.products ?? []);
        setOrders(ordData.orders ?? []);
        setPosts(postData.posts ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        description: form.description,
        category: form.category,
        front: form.front,
        presentation: form.presentation,
        price: form.consultPrice || !form.price ? null : Number(form.price),
        unitLabel: form.unitLabel,
        consultPrice: form.consultPrice,
        minVolumeNote: form.minVolumeNote,
      };

      const url = form.id ? `/api/products/${form.id}` : "/api/products";
      const method = form.id ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setForm(EMPTY_FORM);
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(product: CatalogProduct) {
    await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !product.active }),
    });
    await loadAll();
  }

  function startEditProduct(p: CatalogProduct) {
    setForm({
      id: p.id,
      name: p.name,
      description: p.description,
      category: p.category,
      front: p.front,
      presentation: p.presentation,
      price: p.price != null ? String(p.price) : "",
      unitLabel: p.unitLabel,
      consultPrice: p.consultPrice,
      minVolumeNote: p.minVolumeNote ?? "",
    });
  }

  async function handleOrderAction(orderId: string, action: "ship" | "expire_7d") {
    await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    await loadAll();
  }

  async function handlePublishPost(e: FormEvent) {
    e.preventDefault();
    if (!postForm.title.trim() || !postForm.excerpt.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(postForm),
      });
      if (res.ok) {
        setPostForm({ title: "", excerpt: "", category: "novidade" });
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4 rounded-[var(--radius-vfs-xl)] border border-coastal-border bg-surface p-6 shadow-vfs-card">
        <div className="space-y-1">
          <StatusBadge status="info">Console Administrativo • VFS</StatusBadge>
          <h1 className="font-display text-3xl font-semibold text-ink">
            Gestão de Catálogo, Operação e Comunidade
          </h1>
          <p className="text-sm text-ink-secondary">
            Cadastre, edite e ative/pause produtos B2C e B2B, acompanhe NF-e e
            envios (janela de 7 dias) e publique na comunidade.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-sand-border bg-surface-alt p-1 text-xs font-semibold">
          {(["produtos", "pedidos", "comunidade"] as ConsoleTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-full px-3.5 py-1.5 capitalize transition-colors cursor-pointer ${
                tab === t
                  ? "bg-coastal text-ink-inverse"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </header>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : tab === "produtos" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Formulário CRUD */}
          <form
            onSubmit={handleSaveProduct}
            className="h-fit space-y-3.5 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-5 shadow-vfs-card lg:col-span-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-ink">
                {form.id ? "Editar produto" : "Novo produto"}
              </h2>
              {form.id && (
                <button
                  type="button"
                  onClick={() => setForm(EMPTY_FORM)}
                  className="text-xs font-semibold text-brand cursor-pointer"
                >
                  Cancelar edição
                </button>
              )}
            </div>

            <input
              type="text"
              required
              placeholder="Nome do produto"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="h-10 w-full rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-3 text-sm text-ink"
            />
            <textarea
              required
              rows={2}
              placeholder="Descrição curta"
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="w-full rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas p-3 text-sm text-ink"
            />

            <div className="grid grid-cols-2 gap-3">
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({
                    ...form,
                    category: e.target.value as ProductCategory,
                  })
                }
                aria-label="Categoria"
                className="h-10 rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-2.5 text-sm text-ink"
              >
                <option value="Castanhas Selecionadas">
                  Castanhas Selecionadas
                </option>
                <option value="Doces Tradicionais">Doces Tradicionais</option>
                <option value="Displays para PDV">Displays para PDV</option>
              </select>

              <select
                value={form.front}
                onChange={(e) =>
                  setForm({
                    ...form,
                    front: e.target.value as ProductFrontScope,
                  })
                }
                aria-label="Frente comercial"
                className="h-10 rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-2.5 text-sm text-ink"
              >
                <option value="b2c">Varejo (B2C)</option>
                <option value="b2b">Atacado (B2B)</option>
                <option value="both">Ambos (B2C e B2B)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Apresentação (ex: Pote 250g)"
                value={form.presentation}
                onChange={(e) =>
                  setForm({ ...form, presentation: e.target.value })
                }
                className="h-10 rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-3 text-sm text-ink"
              />
              <input
                type="text"
                placeholder="Unidade (ex: pote, caixa)"
                value={form.unitLabel}
                onChange={(e) =>
                  setForm({ ...form, unitLabel: e.target.value })
                }
                className="h-10 rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-3 text-sm text-ink"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-ink-secondary">
              <input
                type="checkbox"
                checked={form.consultPrice}
                onChange={(e) =>
                  setForm({ ...form, consultPrice: e.target.checked })
                }
                className="accent-coastal"
              />
              Exibir como &ldquo;Consulte o preço&rdquo; (sob consulta)
            </label>

            {!form.consultPrice && (
              <input
                type="number"
                step="0.01"
                min="0"
                required
                placeholder="Preço (R$)"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="h-10 w-full rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-3 text-sm text-ink"
              />
            )}

            <input
              type="text"
              placeholder="Observação de volume / atacado (opcional)"
              value={form.minVolumeNote}
              onChange={(e) =>
                setForm({ ...form, minVolumeNote: e.target.value })
              }
              className="h-10 w-full rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-3 text-sm text-ink"
            />

            <Button
              type="submit"
              variant="coastal"
              size="md"
              loading={saving}
              className="w-full"
            >
              {form.id ? "Salvar alterações" : "Cadastrar no catálogo"}
            </Button>
          </form>

          {/* Lista de Produtos */}
          <div className="space-y-3 lg:col-span-7">
            {products.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-4 shadow-vfs-card sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <FrontBadge front={p.front} compact />
                    <StatusBadge status={p.active ? "success" : "neutral"}>
                      {p.active ? "Ativo" : "Pausado"}
                    </StatusBadge>
                    <span className="font-mono text-[11px] text-ink-muted">
                      {p.sku}
                    </span>
                  </div>
                  <p className="font-display text-base font-semibold text-ink">
                    {p.name}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {p.category} • {p.presentation} •{" "}
                    {p.consultPrice || p.price == null
                      ? "Consulte o preço"
                      : `${brl.format(p.price)} / ${p.unitLabel}`}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => startEditProduct(p)}
                  >
                    Editar
                  </Button>
                  <Button
                    variant={p.active ? "secondary" : "primary"}
                    size="sm"
                    onClick={() => void handleToggleActive(p)}
                  >
                    {p.active ? "Pausar" : "Ativar"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === "pedidos" ? (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col justify-between gap-4 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-5 shadow-vfs-card md:flex-row md:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-ink">
                    {order.code}
                  </span>
                  <FrontBadge front={order.front} compact />
                  <StatusBadge
                    status={
                      order.status === "DELIVERY_DISPUTED"
                        ? "error"
                        : order.status === "SHIPPED"
                          ? "warning"
                          : "info"
                    }
                  >
                    {order.status}
                  </StatusBadge>
                </div>
                <p className="text-sm font-semibold text-ink">
                  {order.customerName} ({order.customerDocument})
                </p>
                <p className="text-xs text-ink-secondary">
                  {brl.format(order.totalAmount)} • EfiPay ({order.paymentMethod}
                  ) • {order.nfeNumber ?? "Sem NF-e"} •{" "}
                  {order.internalChannelNotified
                    ? "Canal interno notificado c/ NF-e"
                    : "Aguardando notificação"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {order.status === "PREPARING" && (
                  <Button
                    variant="coastal"
                    size="sm"
                    onClick={() => void handleOrderAction(order.id, "ship")}
                  >
                    Confirmar envio (abrir 7 dias)
                  </Button>
                )}
                {order.status === "SHIPPED" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void handleOrderAction(order.id, "expire_7d")
                    }
                  >
                    Encerrar 7 dias (auto + apontamento)
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handlePublishPost}
            className="h-fit space-y-3 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-5 shadow-vfs-card lg:col-span-5"
          >
            <h2 className="font-display text-lg font-semibold text-ink">
              Nova publicação na comunidade
            </h2>
            <input
              type="text"
              required
              placeholder="Título da novidade ou aviso"
              value={postForm.title}
              onChange={(e) =>
                setPostForm({ ...postForm, title: e.target.value })
              }
              className="h-10 w-full rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-3 text-sm text-ink"
            />
            <select
              value={postForm.category}
              onChange={(e) =>
                setPostForm({
                  ...postForm,
                  category: e.target.value as CommunityCategory,
                })
              }
              aria-label="Categoria da postagem"
              className="h-10 w-full rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-3 text-sm text-ink"
            >
              <option value="novidade">Novidade</option>
              <option value="bastidores">Fábrica em Itanhaém</option>
              <option value="tira-duvidas">Tira-dúvidas</option>
              <option value="parceiros">Parceiros B2B</option>
            </select>
            <textarea
              required
              rows={3}
              placeholder="Compartilhe novidades, fornadas ou respostas para clientes..."
              value={postForm.excerpt}
              onChange={(e) =>
                setPostForm({ ...postForm, excerpt: e.target.value })
              }
              className="w-full rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas p-3 text-sm text-ink"
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={saving}
              className="w-full"
            >
              Publicar na comunidade
            </Button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {posts.map((post) => (
              <div
                key={post.id}
                className="rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-4 shadow-vfs-card"
              >
                <div className="flex items-center justify-between text-xs text-ink-muted">
                  <span className="font-semibold uppercase text-brand">
                    {post.category}
                  </span>
                  <span>{post.publishedAtLabel}</span>
                </div>
                <p className="mt-1 font-display text-base font-semibold text-ink">
                  {post.title}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">{post.excerpt}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
