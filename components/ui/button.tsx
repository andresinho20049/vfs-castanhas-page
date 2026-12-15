import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant =
  | "primary"
  | "coastal"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-ink-inverse hover:bg-brand-hover border border-transparent shadow-xs",
  coastal:
    "bg-coastal text-ink-inverse hover:bg-coastal-hover border border-transparent shadow-xs",
  secondary:
    "bg-surface-alt text-ink hover:bg-surface-warm border border-sand-border",
  outline:
    "bg-surface text-ink hover:bg-surface-alt border border-sand-border-strong",
  ghost:
    "bg-transparent text-ink-secondary hover:bg-surface-alt hover:text-ink border border-transparent",
  danger:
    "bg-status-error text-ink-inverse hover:opacity-90 border border-transparent",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-sm rounded-[var(--radius-vfs-sm)] gap-1.5",
  md: "h-10 px-4 text-sm rounded-[var(--radius-vfs-md)] gap-2",
  lg: "h-12 px-6 text-base rounded-[var(--radius-vfs-md)] gap-2.5",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center font-semibold transition-colors cursor-pointer",
        "disabled:opacity-55 disabled:cursor-not-allowed",
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
        />
      ) : (
        leftIcon
      )}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}
