import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import { updateProduct } from "@/lib/services/catalog-service";
import type { CatalogProduct } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session.authenticated || session.role !== "admin") {
    return NextResponse.json(
      { error: "Permissão administrativa necessária." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const patch = (await request.json().catch(() => null)) as Partial<
    Omit<CatalogProduct, "id" | "slug">
  > | null;

  if (!patch) {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  const updated = await updateProduct(id, patch);
  if (!updated) {
    return NextResponse.json(
      { error: "Produto não encontrado." },
      { status: 404 }
    );
  }

  return NextResponse.json({ product: updated });
}
