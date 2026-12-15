"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { CommercialFront, ProductFrontScope } from "@/lib/brand";
import { PackageIcon, StoreIcon } from "@/components/ui/icons";

export interface FrontBadgeProps {
  front: ProductFrontScope;
  compact?: boolean;
  className?: string;
}

const frontConfig: Record<
  ProductFrontScope,
  { label: string; shortLabel: string; classes: string }
> = {
  b2c: {
    label: "Varejo • B2C",
    shortLabel: "B2C",
    classes: "bg-brand-soft text-brand border-brand-border",
  },
  b2b: {
    label: "Atacado & Parcerias • B2B",
    shortLabel: "B2B",
    classes: "bg-coastal-soft text-coastal border-coastal-border",
  },
  both: {
    label: "Varejo & Atacado",
    shortLabel: "B2C / B2B",
    classes: "bg-surface-alt text-ink-secondary border-sand-border-strong",
  },
};

export function FrontBadge({ front, compact = false, className }: FrontBadgeProps) {
  const cfg = frontConfig[front];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight",
        cfg.classes,
        className
      )}
    >
      {front === "b2b" ? (
        <PackageIcon className="h-3.5 w-3.5" />
      ) : (
        <StoreIcon className="h-3.5 w-3.5" />
      )}
      <span>{compact ? cfg.shortLabel : cfg.label}</span>
    </span>
  );
}

export interface FrontModeSelectorProps {
  value: CommercialFront;
  onChange: (next: CommercialFront) => void;
  size?: "sm" | "md";
  className?: string;
}

export function FrontModeSelector({
  value,
  onChange,
  size = "md",
  className,
}: FrontModeSelectorProps) {
  const isSm = size === "sm";

  return (
    <div
      role="radiogroup"
      aria-label="Selecionar frente comercial"
      className={cn(
        "inline-flex items-center rounded-full border border-sand-border bg-surface-alt p-1",
        className
      )}
    >
      <button
        type="button"
        role="radio"
        aria-checked={value === "b2c"}
        onClick={() => onChange("b2c")}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full font-semibold transition-all cursor-pointer",
          isSm ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
          value === "b2c"
            ? "bg-brand text-ink-inverse shadow-xs"
            : "text-ink-secondary hover:text-ink"
        )}
      >
        <StoreIcon className={isSm ? "h-3.5 w-3.5" : "h-4 w-4"} />
        <span>Varejo (B2C)</span>
      </button>

      <button
        type="button"
        role="radio"
        aria-checked={value === "b2b"}
        onClick={() => onChange("b2b")}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full font-semibold transition-all cursor-pointer",
          isSm ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
          value === "b2b"
            ? "bg-coastal text-ink-inverse shadow-xs"
            : "text-ink-secondary hover:text-ink"
        )}
      >
        <PackageIcon className={isSm ? "h-3.5 w-3.5" : "h-4 w-4"} />
        <span>Atacado (B2B)</span>
      </button>
    </div>
  );
}

export type SemanticStatus = "success" | "warning" | "error" | "info" | "neutral";

export interface StatusBadgeProps {
  status: SemanticStatus;
  children: ReactNode;
  pulse?: boolean;
  className?: string;
}

const statusClasses: Record<SemanticStatus, { pill: string; dot: string }> = {
  success: {
    pill: "bg-status-success-soft text-status-success border-status-success-border",
    dot: "bg-status-success",
  },
  warning: {
    pill: "bg-status-warning-soft text-status-warning border-status-warning-border",
    dot: "bg-status-warning",
  },
  error: {
    pill: "bg-status-error-soft text-status-error border-status-error-border",
    dot: "bg-status-error",
  },
  info: {
    pill: "bg-status-info-soft text-status-info border-status-info-border",
    dot: "bg-status-info",
  },
  neutral: {
    pill: "bg-surface-alt text-ink-secondary border-sand-border-strong",
    dot: "bg-ink-muted",
  },
};

export function StatusBadge({
  status,
  children,
  pulse = false,
  className,
}: StatusBadgeProps) {
  const styles = statusClasses[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        styles.pill,
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          styles.dot,
          pulse && "animate-vfs-status-pulse"
        )}
      />
      <span>{children}</span>
    </span>
  );
}
