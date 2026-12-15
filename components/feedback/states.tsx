import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import {
  AlertTriangleIcon,
  ClockIcon,
  PackageIcon,
  RefreshCwIcon,
  XCircleIcon,
} from "@/components/ui/icons";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "vfs-shimmer-surface animate-vfs-shimmer rounded-[var(--radius-vfs-sm)]",
        className
      )}
    />
  );
}

export function ProductCardSkeleton() {
  return (
    <div
      aria-label="Carregando produto"
      className="flex flex-col overflow-hidden rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface shadow-vfs-card"
    >
      <Skeleton className="h-44 w-full rounded-none" />
      <div className="space-y-3 p-5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
        <div className="border-t border-sand-border pt-3 space-y-2.5">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-9 w-full rounded-[var(--radius-vfs-sm)]" />
        </div>
      </div>
    </div>
  );
}

export function CommunityCardSkeleton() {
  return (
    <div
      aria-label="Carregando postagem da comunidade"
      className="flex flex-col gap-4 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-5 shadow-vfs-card"
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-3 w-16" />
      </div>
      <Skeleton className="h-5 w-4/5" />
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
      <div className="flex items-center justify-between border-t border-sand-border pt-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-7 rounded-full" />
          <Skeleton className="h-3 w-24" />
        </div>
        <Skeleton className="h-4 w-12" />
      </div>
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[var(--radius-vfs-lg)] border border-dashed border-sand-border-strong bg-surface-alt/60 px-6 py-12 text-center",
        className
      )}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-sand-border bg-surface text-brand">
        {icon ?? <PackageIcon className="h-6 w-6" />}
      </div>
      <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-secondary">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction} className="mt-5">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = "Não foi possível carregar agora",
  description = "Ocorreu uma instabilidade temporária. Tente novamente em instantes ou fale com nosso assistente.",
  onRetry,
  retryLabel = "Tentar novamente",
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-[var(--radius-vfs-lg)] border border-status-error-border bg-status-error-soft px-6 py-10 text-center",
        className
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface text-status-error">
        <XCircleIcon className="h-6 w-6" />
      </div>
      <h3 className="font-display text-lg font-semibold text-status-error">
        {title}
      </h3>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-secondary">
        {description}
      </p>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RefreshCwIcon className="h-4 w-4" />}
          onClick={onRetry}
          className="mt-5"
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export interface DeliveryWindowBannerProps {
  orderCode: string;
  daysRemaining: number;
  onConfirmDelivery?: () => void;
  onReportIssue?: () => void;
  className?: string;
}

export function DeliveryWindowBanner({
  orderCode,
  daysRemaining,
  onConfirmDelivery,
  onReportIssue,
  className,
}: DeliveryWindowBannerProps) {
  const isUrgent = daysRemaining <= 2;

  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-[var(--radius-vfs-lg)] border p-4 sm:flex-row sm:items-center sm:justify-between",
        isUrgent
          ? "border-status-warning-border bg-status-warning-soft"
          : "border-status-info-border bg-status-info-soft",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface",
            isUrgent ? "text-status-warning" : "text-status-info"
          )}
        >
          {isUrgent ? (
            <AlertTriangleIcon className="h-5 w-5" />
          ) : (
            <ClockIcon className="h-5 w-5" />
          )}
        </span>
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-ink">
            Pedido <span className="font-mono">{orderCode}</span> enviado —{" "}
            {daysRemaining === 1
              ? "último dia"
              : `${daysRemaining} dias restantes`}{" "}
            para confirmação
          </p>
          <p className="text-xs leading-relaxed text-ink-secondary">
            Após a confirmação de envio pela VFS Castanhas, você tem até 7 dias
            para confirmar o recebimento ou apontar divergência. Sem
            manifestação no prazo, a entrega é confirmada automaticamente com
            registro de apontamento.
          </p>
        </div>
      </div>

      {(onConfirmDelivery || onReportIssue) && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {onConfirmDelivery && (
            <Button variant="primary" size="sm" onClick={onConfirmDelivery}>
              Confirmar recebimento
            </Button>
          )}
          {onReportIssue && (
            <Button variant="outline" size="sm" onClick={onReportIssue}>
              Apontar divergência
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
