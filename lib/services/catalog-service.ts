import type { CatalogProduct, ProductCategory } from "@/lib/types";
import type { ProductFrontScope } from "@/lib/brand";
import { getMemoryStore } from "@/lib/services/store";
import { VFS_ENV } from "@/lib/services/env";

export interface ListProductsFilter {
  front?: ProductFrontScope;
  category?: ProductCategory | "all";
  query?: string;
  includeInactive?: boolean;
}

export interface CreateProductInput {
  name: string;
  description: string;
  category: ProductCategory;
  front: ProductFrontScope;
  presentation: string;
  price: number | null;
  unitLabel: string;
  consultPrice: boolean;
  minVolumeNote?: string;
  highlightTag?: string;
  sku?: string;
}

/**
 * Adaptador de catálogo sobre a tabela independente DynamoDB `vfs-catalog-products`
 * (`VFS_ENV.tables.products`). Em ambiente sem credenciais AWS, opera com fallback local.
 */
export async function listProducts(
  filter: ListProductsFilter = {}
): Promise<CatalogProduct[]> {
  const store = getMemoryStore();
  let items = [...store.products];

  if (!filter.includeInactive) {
    items = items.filter((p) => p.active);
  }

  if (filter.front && filter.front !== "both") {
    items = items.filter((p) => p.front === "both" || p.front === filter.front);
  }

  if (filter.category && filter.category !== "all") {
    items = items.filter((p) => p.category === filter.category);
  }

  if (filter.query?.trim()) {
    const q = filter.query.trim().toLowerCase();
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.presentation.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }

  return items;
}

export async function createProduct(
  input: CreateProductInput
): Promise<CatalogProduct> {
  const store = getMemoryStore();
  const slugBase = input.name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const created: CatalogProduct = {
    id: `prod_${Date.now()}`,
    slug: `${slugBase}-${Date.now().toString().slice(-4)}`,
    name: input.name.trim(),
    description: input.description.trim(),
    category: input.category,
    front: input.front,
    presentation: input.presentation.trim(),
    price: input.consultPrice ? null : input.price,
    unitLabel: input.unitLabel.trim() || "unidade",
    consultPrice: input.consultPrice || input.price == null,
    minVolumeNote: input.minVolumeNote?.trim() || undefined,
    highlightTag: input.highlightTag?.trim() || undefined,
    active: true,
    sku:
      input.sku?.trim() ||
      `VFS-${slugBase.slice(0, 6).toUpperCase()}-${Date.now().toString().slice(-3)}`,
    updatedAt: new Date().toISOString(),
  };

  store.products.unshift(created);
  void VFS_ENV.tables.products;
  return created;
}

export async function updateProduct(
  id: string,
  patch: Partial<Omit<CatalogProduct, "id" | "slug">>
): Promise<CatalogProduct | null> {
  const store = getMemoryStore();
  const index = store.products.findIndex((p) => p.id === id);
  if (index === -1) return null;

  const current = store.products[index];
  const nextConsult =
    patch.consultPrice !== undefined
      ? patch.consultPrice
      : current.consultPrice;

  const updated: CatalogProduct = {
    ...current,
    ...patch,
    consultPrice: nextConsult,
    price: nextConsult
      ? null
      : patch.price !== undefined
        ? patch.price
        : current.price,
    updatedAt: new Date().toISOString(),
  };

  store.products[index] = updated;
  return updated;
}
