import { Suspense, type ReactNode } from "react";
import { requireAdmin, requireAuth } from "@/lib/auth/session";
import { Skeleton } from "@/components/feedback/states";

async function GuardInner({
  nextPath,
  adminOnly,
  children,
}: {
  nextPath: string;
  adminOnly?: boolean;
  children: ReactNode;
}) {
  if (adminOnly) {
    await requireAdmin(nextPath);
  } else {
    await requireAuth(nextPath);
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
