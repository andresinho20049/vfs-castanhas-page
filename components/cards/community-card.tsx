import Link from "next/link";
import { cn } from "@/lib/cn";
import { ArrowRightIcon, MessageCircleIcon } from "@/components/ui/icons";

export type CommunityCategory =
  | "novidade"
  | "bastidores"
  | "tira-duvidas"
  | "parceiros";

export interface CommunityPostItem {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: CommunityCategory;
  authorName: string;
  authorRole?: string;
  publishedAtLabel: string;
  repliesCount?: number;
  pinned?: boolean;
}

export interface CommunityCardProps {
  post: CommunityPostItem;
  className?: string;
}

const categoryStyles: Record<
  CommunityCategory,
  { label: string; classes: string }
> = {
  novidade: {
    label: "Novidade",
    classes: "bg-brand-soft text-brand border-brand-border",
  },
  bastidores: {
    label: "Fábrica em Itanhaém",
    classes: "bg-coastal-soft text-coastal border-coastal-border",
  },
  "tira-duvidas": {
    label: "Tira-dúvidas",
    classes:
      "bg-status-info-soft text-status-info border-status-info-border",
  },
  parceiros: {
    label: "Parceiros B2B",
    classes:
      "bg-status-success-soft text-status-success border-status-success-border",
  },
};

export function CommunityCard({ post, className }: CommunityCardProps) {
  const cat = categoryStyles[post.category];

  return (
    <article
      className={cn(
        "vfs-card-interactive flex flex-col justify-between gap-4 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-5 shadow-vfs-card",
        className
      )}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
              cat.classes
            )}
          >
            {cat.label}
          </span>
          <span className="text-xs text-ink-muted">{post.publishedAtLabel}</span>
        </div>

        <h3 className="font-display text-lg font-semibold leading-snug text-ink">
          <Link
            href={`/comunidade/${post.slug}`}
            className="hover:text-brand transition-colors"
          >
            {post.title}
          </Link>
        </h3>

        <p className="line-clamp-3 text-sm leading-relaxed text-ink-secondary">
          {post.excerpt}
        </p>
      </div>

      <div className="flex items-center justify-between border-t border-sand-border pt-3.5 text-xs">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-alt font-display text-xs font-bold text-brand"
          >
            {post.authorName.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <p className="font-semibold text-ink">{post.authorName}</p>
            {post.authorRole && (
              <p className="text-[11px] text-ink-muted">{post.authorRole}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {typeof post.repliesCount === "number" && (
            <span className="inline-flex items-center gap-1 font-medium text-ink-muted">
              <MessageCircleIcon className="h-3.5 w-3.5" />
              {post.repliesCount}
            </span>
          )}
          <Link
            href={`/comunidade/${post.slug}`}
            className="inline-flex items-center gap-1 font-semibold text-brand hover:text-brand-hover"
          >
            <span>Ler</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
