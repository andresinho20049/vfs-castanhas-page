import type { CommunityPostRecord } from "@/lib/types";
import type { CommunityCategory } from "@/components/cards/community-card";
import { getMemoryStore } from "@/lib/services/store";
import { VFS_ENV } from "@/lib/services/env";

export async function listCommunityPosts(
  includeUnpublished = false
): Promise<CommunityPostRecord[]> {
  const store = getMemoryStore();
  void VFS_ENV.tables.community;
  return includeUnpublished
    ? [...store.communityPosts]
    : store.communityPosts.filter((p) => p.published);
}

export async function createCommunityPost(input: {
  title: string;
  excerpt: string;
  body: string;
  category: CommunityCategory;
  authorName: string;
  authorRole?: string;
}): Promise<CommunityPostRecord> {
  const store = getMemoryStore();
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

  store.communityPosts.unshift(post);
  return post;
}
