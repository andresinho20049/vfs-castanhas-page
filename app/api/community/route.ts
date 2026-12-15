import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import {
  createCommunityPost,
  listCommunityPosts,
} from "@/lib/services/community-service";
import type { CommunityCategory } from "@/components/cards/community-card";

export async function GET() {
  const posts = await listCommunityPosts(false);
  return NextResponse.json({ posts });
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (
    !session.authenticated ||
    (session.role !== "admin" && session.role !== "staff_ops")
  ) {
    return NextResponse.json(
      { error: "Permissão da equipe VFS necessária." },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    title?: string;
    excerpt?: string;
    body?: string;
    category?: CommunityCategory;
  } | null;

  if (!body?.title?.trim() || !body.excerpt?.trim()) {
    return NextResponse.json(
      { error: "Título e resumo são obrigatórios." },
      { status: 400 }
    );
  }

  const post = await createCommunityPost({
    title: body.title,
    excerpt: body.excerpt,
    body: body.body ?? body.excerpt,
    category: body.category ?? "novidade",
    authorName: session.name ?? "Equipe VFS",
    authorRole: "Equipe VFS Castanhas",
  });

  return NextResponse.json({ post }, { status: 201 });
}
