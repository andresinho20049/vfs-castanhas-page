"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import type {
  CatalogProduct,
  CommunityPostRecord,
  OrderRecord,
  ProductCategory,
} from "@/lib/types";
import type { ProductFrontScope } from "@/lib/brand";
import type { CommunityCategory } from "@/components/cards/community-card";
import { useVfs } from "@/components/providers/vfs-provider";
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

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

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
  highlightTag: "",
  stockQuantity: "",
  sku: "",
  imageKey: "",
  imageUrl: "",
};

export function ConsoleView() {
  const { session } = useVfs();
  const isAdmin = session.role === "admin";
  const [selectedTab, setSelectedTab] = useState<ConsoleTab | null>(null);
  const tab: ConsoleTab = selectedTab ?? (isAdmin ? "produtos" : "pedidos");
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [posts, setPosts] = useState<CommunityPostRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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
      const prodData = (await prodRes.json()) as {
        products?: CatalogProduct[];
        error?: string;
      };
      const ordData = (await ordRes.json()) as { orders?: OrderRecord[] };
      const postData = (await postRes.json()) as {
        posts?: CommunityPostRecord[];
      };

      if (!prodRes.ok) {
        setFeedback({
          type: "error",
          text:
            prodData.error ??
            "Não foi possível consultar a tabela de produtos no DynamoDB.",
        });
      }

      setProducts(prodData.products ?? []);
      setOrders(ordData.orders ?? []);
      setPosts(postData.posts ?? []);
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de rede ao carregar dados do console administrativo.",
      });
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
          error?: string;
        };
        const ordData = (await ordRes.json()) as { orders?: OrderRecord[] };
        const postData = (await postRes.json()) as {
          posts?: CommunityPostRecord[];
        };
        if (!prodRes.ok) {
          setFeedback({
            type: "error",
            text:
              prodData.error ??
              "Não foi possível consultar a tabela de produtos no DynamoDB.",
          });
        }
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

  async function handleImageFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFeedback(null);

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setFeedback({
        type: "error",
        text: "Formato de imagem inválido. Utilize JPG, PNG, WEBP ou AVIF.",
      });
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setFeedback({
        type: "error",
        text: "A imagem excede o limite de 5 MB.",
      });
      return;
    }

    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "produtos/imagens");
      fd.append("subfolder", form.sku || form.id || "catalogo");

      const res = await fetch("/api/storage/upload", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as {
        key?: string;
        fileUrl?: string;
        bucket?: string;
        error?: string;
      };

      if (!res.ok || !data.key || !data.fileUrl) {
        throw new Error(data.error ?? "Falha no upload para o S3.");
      }

      setForm((prev) => ({
        ...prev,
        imageKey: data.key ?? "",
        imageUrl: data.fileUrl ?? "",
      }));
      setFeedback({
        type: "success",
        text: `Imagem enviada ao bucket S3 (${data.bucket}) em ${data.key}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Erro ao enviar imagem para o S3.",
      });
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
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
        highlightTag: form.highlightTag || undefined,
        stockQuantity: form.stockQuantity ? Number(form.stockQuantity) : undefined,
        sku: form.sku || undefined,
        imageKey: form.imageKey || undefined,
        imageUrl: form.imageUrl || undefined,
      };

      const url = form.id ? `/api/products/${form.id}` : "/api/products";
      const method = form.id ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };

      if (!res.ok) {
        throw new Error(data.error ?? "Erro ao salvar produto no DynamoDB.");
      }

      setFeedback({
        type: "success",
        text: form.id
          ? "Produto atualizado no DynamoDB e refletido no catálogo."
          : "Novo produto cadastrado no DynamoDB e publicado no catálogo!",
      });
      setForm(EMPTY_FORM);
      await loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Erro ao persistir produto no DynamoDB.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(product: CatalogProduct) {
    setFeedback(null);
    const res = await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !product.active }),
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setFeedback({
        type: "error",
        text: data.error ?? "Falha ao alterar status do produto.",
      });
      return;
    }
    setFeedback({
      type: "success",
      text: product.active
        ? `Produto "${product.name}" pausado no catálogo.`
        : `Produto "${product.name}" reativado no catálogo.`,
    });
    await loadAll();
  }

  async function handleArchiveOrDelete(
    product: CatalogProduct,
    mode: "archive" | "hard"
  ) {
    if (
      mode === "hard" &&
      !window.confirm(
        `Remover permanentemente "${product.name}" do DynamoDB (e sua imagem no S3)?`
      )
    ) {
      return;
    }
    setFeedback(null);
    const res = await fetch(`/api/products/${product.id}?mode=${mode}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setFeedback({
        type: "error",
        text: data.error ?? "Falha ao arquivar/remover produto.",
      });
      return;
    }
    setFeedback({
      type: "success",
      text:
        mode === "hard"
          ? `Produto "${product.name}" removido permanentemente.`
          : `Produto "${product.name}" arquivado e ocultado do catálogo público.`,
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
      highlightTag: p.highlightTag ?? "",
      stockQuantity: p.stockQuantity != null ? String(p.stockQuantity) : "",
      sku: p.sku ?? "",
      imageKey: p.imageKey ?? "",
      imageUrl: p.imageUrl ?? "",
    });
    setFeedback(null);
  }

  async function handleOrderAction(
    orderId: string,
    action: "validate_payment" | "ship" | "expire_7d"
  ) {
    setFeedback(null);
    const res = await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setFeedback({
        type: "error",
        text: data.error ?? "Erro ao atualizar status do pedido.",
      });
      return;
    }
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
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="info">
              {isAdmin
                ? "Console Administrativo • Grupo Admin"
                : "Console Operacional • Grupo staff_ops"}
            </StatusBadge>
          </div>
          <h1 className="font-display text-3xl font-semibold text-ink">
            {isAdmin
              ? "Gestão de Catálogo, Operação e Comunidade"
              : "Operação de Pedidos, Envios e Comunidade"}
          </h1>
          <p className="text-sm text-ink-secondary">
            {isAdmin
              ? "Cadastre, edite e ative/pause produtos B2C e B2B, acompanhe NF-e e envios (janela de 7 dias) e publique na comunidade."
              : "Acompanhe pagamentos EfiPay, NF-es, confirmações de envio (janela de 7 dias) e avisos da comunidade. Edição de catálogo/preços é restrita ao grupo Admin."}
          </p>
        </div>

        <div className="inline-flex rounded-full border border-sand-border bg-surface-alt p-1 text-xs font-semibold">
          {(["pedidos", "comunidade", "produtos"] as ConsoleTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSelectedTab(t)}
              className={`rounded-full px-3.5 py-1.5 capitalize transition-colors cursor-pointer ${
                tab === t
                  ? "bg-coastal text-ink-inverse"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              {t === "produtos" && !isAdmin ? "Produtos (leitura)" : t}
            </button>
          ))}
        </div>
      </header>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-[var(--radius-vfs-md)] border px-4 py-3 text-sm font-medium ${
            feedback.type === "error"
              ? "border-status-error-border bg-status-error-soft text-status-error"
              : "border-status-success-border bg-status-success-soft text-status-success"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : tab === "produtos" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Formulário CRUD (exclusivo do grupo Admin) */}
          {isAdmin ? (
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

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="SKU (opcional)"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="h-10 rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-3 text-sm text-ink"
              />
              <input
                type="number"
                min="0"
                placeholder="Estoque (opcional)"
                value={form.stockQuantity}
                onChange={(e) =>
                  setForm({ ...form, stockQuantity: e.target.value })
                }
                className="h-10 rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-canvas px-3 text-sm text-ink"
              />
            </div>

            {/* Upload de imagem para bucket S3 único (produtos/imagens/...) */}
            <div className="space-y-2 rounded-[var(--radius-vfs-md)] border border-dashed border-sand-border-strong bg-canvas/80 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="product-image-upload"
                  className="text-xs font-semibold text-ink"
                >
                  Imagem do produto (S3: produtos/imagens/...)
                </label>
                {uploadingImage && (
                  <span className="text-[11px] font-semibold text-coastal">
                    Enviando ao S3...
                  </span>
                )}
              </div>
              <input
                id="product-image-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                disabled={uploadingImage}
                onChange={(e) => void handleImageFileChange(e)}
                className="block w-full text-xs text-ink-secondary file:mr-3 file:rounded-full file:border-0 file:bg-brand-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand hover:file:bg-brand-border/40"
              />
              {form.imageUrl && (
                <div className="flex items-center gap-3 pt-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={form.imageUrl}
                    alt="Preview do produto"
                    className="h-12 w-12 rounded-[var(--radius-vfs-sm)] border border-sand-border object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[11px] text-ink-muted">
                      {form.imageKey}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          imageKey: "",
                          imageUrl: "",
                        }))
                      }
                      className="text-[11px] font-semibold text-status-error cursor-pointer"
                    >
                      Remover imagem selecionada
                    </button>
                  </div>
                </div>
              )}
            </div>

            <Button
              type="submit"
              variant="coastal"
              size="md"
              loading={saving || uploadingImage}
              className="w-full"
            >
              {form.id ? "Salvar alterações no DynamoDB" : "Cadastrar no catálogo"}
            </Button>
          </form>
          ) : (
            <div className="h-fit space-y-2 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface-alt/70 p-5 text-sm text-ink-secondary lg:col-span-5">
              <StatusBadge status="warning">Modo somente leitura</StatusBadge>
              <h2 className="font-display text-lg font-semibold text-ink">
                Catálogo restrito ao grupo Admin
              </h2>
              <p className="text-xs leading-relaxed">
                Seu perfil operacional (<span className="font-mono font-semibold text-ink">staff_ops</span>) pode consultar o catálogo para conferência de SKUs e estoque, mas criação, alteração de preços, upload de fotos e exclusões de produtos exigem permissão do grupo <span className="font-mono font-semibold text-ink">Admin</span>.
              </p>
            </div>
          )}

          {/* Lista de Produtos */}
          <div className="space-y-3 lg:col-span-7">
            {products.length === 0 ? (
              <div className="rounded-[var(--radius-vfs-lg)] border border-dashed border-sand-border-strong bg-surface-alt/60 p-8 text-center text-sm text-ink-secondary">
                Nenhum produto encontrado na tabela DynamoDB{" "}
                <span className="font-mono font-semibold text-ink">
                  vfs-catalog-products
                </span>
                . Cadastre o primeiro item ao lado.
              </div>
            ) : (
              products.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col justify-between gap-3 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-4 shadow-vfs-card sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3">
                    {p.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="h-14 w-14 shrink-0 rounded-[var(--radius-vfs-sm)] border border-sand-border object-cover"
                      />
                    )}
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
                        {typeof p.stockQuantity === "number"
                          ? ` • Estoque: ${p.stockQuantity}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex flex-wrap shrink-0 items-center gap-1.5">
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
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleArchiveOrDelete(p, "archive")}
                      >
                        Arquivar
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => void handleArchiveOrDelete(p, "hard")}
                      >
                        Remover
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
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
                {order.nfeAttachmentUrl && (
                  <a
                    href={order.nfeAttachmentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center rounded-[var(--radius-vfs-sm)] border border-sand-border-strong bg-surface-alt px-3 text-xs font-semibold text-ink hover:bg-surface-warm"
                  >
                    Baixar NF-e (S3)
                  </a>
                )}
                {order.status === "AWAITING_PAYMENT" && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      void handleOrderAction(order.id, "validate_payment")
                    }
                  >
                    Validar pagamento + Gerar NF-e
                  </Button>
                )}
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
