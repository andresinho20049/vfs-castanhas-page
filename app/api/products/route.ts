import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import {
  createProduct,
  listProducts,
  type CreateProductInput,
} from "@/lib/services/catalog-service";
import { VfsPersistenceError } from "@/lib/aws/persistence";
import type { ProductFrontScope } from "@/lib/brand";
import type { ProductCategory } from "@/lib/types";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const front = searchParams.get("front") as ProductFrontScope | null;
  const category = searchParams.get("category") as
    | ProductCategory
    | "all"
    | null;
  const query = searchParams.get("q") ?? undefined;
  const includeInactive = searchParams.get("includeInactive") === "true";
  const includeArchived = searchParams.get("includeArchived") === "true";

  if (includeInactive || includeArchived) {
    const session = await getServerSession();
    if (session.role !== "admin" && session.role !== "staff_ops") {
      return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
    }
  }

  try {
    const products = await listProducts({
      front: front ?? undefined,
      category: category ?? "all",
      query,
      includeInactive,
      includeArchived,
    });

    return NextResponse.json({ products });
  } catch (err) {
    if (err instanceof VfsPersistenceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Erro ao consultar catálogo no DynamoDB." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session.authenticated || session.role !== "admin") {
    return NextResponse.json(
      { error: "Permissão administrativa necessária." },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => null)) as
    | CreateProductInput
    | null;

  if (!body?.name?.trim() || !body.presentation?.trim()) {
    return NextResponse.json(
      { error: "Nome e apresentação do produto são obrigatórios." },
      { status: 400 }
    );
  }

  try {
    const created = await createProduct(body);
    return NextResponse.json({ product: created }, { status: 201 });
  } catch (err) {
    if (err instanceof VfsPersistenceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Erro ao cadastrar produto no DynamoDB." },
      { status: 500 }
    );
  }
}
