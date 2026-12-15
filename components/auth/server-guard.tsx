import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { isStaffSession, requireAuth } from "@/lib/auth/session";
import { Skeleton } from "@/components/feedback/states";

function ForbiddenConsoleState({ email }: { email?: string }) {
  return (
    <section
      aria-labelledby="forbidden-title"
      className="mx-auto my-8 flex w-full max-w-xl flex-col gap-4 rounded-[var(--radius-vfs-xl)] border border-status-error-border bg-surface p-6 text-center shadow-vfs-card sm:p-8"
    >
      <div className="flex justify-center">
        <span className="inline-flex items-center rounded-full border border-status-error-border bg-status-error-soft px-3 py-1 text-xs font-semibold text-status-error">
          403 • Acesso Restrito
        </span>
      </div>
      <h1
        id="forbidden-title"
        className="font-display text-2xl font-semibold text-ink sm:text-3xl"
      >
        Área exclusiva da equipe VFS Castanhas
      </h1>
      <p className="text-sm text-ink-secondary">
        Sua conta{email ? ` (${email})` : ""} não pertence aos grupos{" "}
        <span className="font-mono font-semibold text-ink">Admin</span> ou{" "}
        <span className="font-mono font-semibold text-ink">staff_ops</span> no
        Amazon Cognito. Nenhum dado administrativo foi carregado.
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/pedidos"
          className="inline-flex h-10 items-center justify-center rounded-[var(--radius-vfs-md)] bg-brand px-4 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-hover"
        >
          Ir para Meus Pedidos
        </Link>
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-alt"
        >
          Voltar ao Início
        </Link>
      </div>
    </section>
  );
}

async function GuardInner({
  nextPath,
  adminOnly,
  children,
}: {
  nextPath: string;
  adminOnly?: boolean;
  children: ReactNode;
}) {
  const session = await requireAuth(nextPath);
  if (adminOnly && !isStaffSession(session)) {
    return <ForbiddenConsoleState email={session.email} />;
  }
  return <>{children}</>;
}

export function ServerAuthGuard({
  nextPath,
  adminOnly = false,
  children,
}: {
  nextPath: string;
  adminOnly?: boolean;
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 py-6">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-44 w-full" />
        </div>
      }
    >
      <GuardInner nextPath={nextPath} adminOnly={adminOnly}>
        {children}
      </GuardInner>
    </Suspense>
  );
}
