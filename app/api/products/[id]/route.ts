import { NextResponse } from "next/server";
import { getServerSession, isAdminSession } from "@/lib/auth/session";
import {
  archiveProduct,
  deleteProduct,
  updateProduct,
} from "@/lib/services/catalog-service";
import { VfsPersistenceError } from "@/lib/aws/persistence";
import type { CatalogProduct } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session.authenticated) {
    return NextResponse.json(
      { error: "Autenticação necessária." },
      { status: 401 }
    );
  }
  if (!isAdminSession(session)) {
    return NextResponse.json(
      { error: "Permissão do grupo Admin necessária para editar produtos." },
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

  try {
    const updated = await updateProduct(id, patch);
    if (!updated) {
      return NextResponse.json(
        { error: "Produto não encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json({ product: updated });
  } catch (err) {
    if (err instanceof VfsPersistenceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Erro ao atualizar produto no DynamoDB." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session.authenticated) {
    return NextResponse.json(
      { error: "Autenticação necessária." },
      { status: 401 }
    );
  }
  if (!isAdminSession(session)) {
    return NextResponse.json(
      { error: "Permissão do grupo Admin necessária para remover produtos." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") ?? "archive";

  try {
    if (mode === "hard") {
      const removed = await deleteProduct(id);
      if (!removed) {
        return NextResponse.json(
          { error: "Produto não encontrado." },
          { status: 404 }
        );
      }
      return NextResponse.json({ ok: true, mode: "hard" });
    }

    const archived = await archiveProduct(id);
    if (!archived) {
      return NextResponse.json(
        { error: "Produto não encontrado." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, mode: "archive", product: archived });
  } catch (err) {
    if (err instanceof VfsPersistenceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Erro ao remover/arquivar produto no DynamoDB." },
      { status: 500 }
    );
  }
}
