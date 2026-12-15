import type { CatalogProduct, ProductCategory } from "@/lib/types";
import type { ProductFrontScope } from "@/lib/brand";
import { catalogRepository } from "@/lib/repositories/catalog-repository";
import { deleteFromS3 } from "@/lib/aws/s3-storage";

export interface ListProductsFilter {
  front?: ProductFrontScope;
  category?: ProductCategory | "all";
  query?: string;
  includeInactive?: boolean;
  includeArchived?: boolean;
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
  stockQuantity?: number;
  imageKey?: string;
  imageUrl?: string;
  sku?: string;
}

/**
 * Serviço de catálogo sobre a tabela exclusiva DynamoDB `vfs-catalog-products`.
 */
export async function listProducts(
  filter: ListProductsFilter = {}
): Promise<CatalogProduct[]> {
  let items = await catalogRepository.listAll({
    includeArchived: filter.includeArchived,
  });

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
    stockQuantity: input.stockQuantity,
    imageKey: input.imageKey?.trim() || undefined,
    imageUrl: input.imageUrl?.trim() || undefined,
    active: true,
    sku:
      input.sku?.trim() ||
      `VFS-${slugBase.slice(0, 6).toUpperCase()}-${Date.now().toString().slice(-3)}`,
    updatedAt: new Date().toISOString(),
  };

  return catalogRepository.save(created);
}

export async function updateProduct(
  id: string,
  patch: Partial<Omit<CatalogProduct, "id" | "slug">>
): Promise<CatalogProduct | null> {
  const current = await catalogRepository.getById(id);
  if (!current) return null;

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

  return catalogRepository.save(updated);
}

export async function archiveProduct(
  id: string
): Promise<CatalogProduct | null> {
  return catalogRepository.archive(id);
}

export async function deleteProduct(id: string): Promise<boolean> {
  const existing = await catalogRepository.getById(id);
  if (!existing) return false;

  if (existing.imageKey) {
    try {
      await deleteFromS3(existing.imageKey);
    } catch {
      // mantém remoção no DynamoDB mesmo se objeto S3 já tiver sido removido
    }
  }

  return catalogRepository.remove(id);
}
