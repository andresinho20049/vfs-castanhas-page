import type { CommunityPostRecord } from "@/lib/types";
import type { CommunityCategory } from "@/components/cards/community-card";
import { communityRepository } from "@/lib/repositories/community-repository";

export async function listCommunityPosts(
  includeUnpublished = false
): Promise<CommunityPostRecord[]> {
  return communityRepository.list(includeUnpublished);
}

export async function createCommunityPost(input: {
  title: string;
  excerpt: string;
  body: string;
  category: CommunityCategory;
  authorName: string;
  authorRole?: string;
}): Promise<CommunityPostRecord> {
  const slug = input.title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const post: CommunityPostRecord = {
    id: `post_${Date.now()}`,
    slug: `${slug}-${Date.now().toString().slice(-3)}`,
    title: input.title.trim(),
    excerpt: input.excerpt.trim(),
    body: input.body.trim() || input.excerpt.trim(),
    category: input.category,
    authorName: input.authorName.trim() || "Equipe VFS",
    authorRole: input.authorRole?.trim() || "VFS Castanhas",
    publishedAtLabel: "Agora",
    repliesCount: 0,
    published: true,
  };

  return communityRepository.create(post);
}
