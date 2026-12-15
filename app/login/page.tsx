"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { CommercialFront } from "@/lib/brand";
import { useVfs } from "@/components/providers/vfs-provider";
import { Button, FrontModeSelector, StatusBadge } from "@/components";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/pedidos";
  const forbidden = searchParams.get("error") === "forbidden";

  const { refreshSession } = useVfs();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [front, setFront] = useState<CommercialFront>("b2c");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    forbidden
      ? "Esta área exige permissão administrativa da equipe VFS Castanhas."
      : null
  );

  async function loginWithPayload(payload: Record<string, string>) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Erro ao autenticar.");
      }
      await refreshSession();
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no login.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void loginWithPayload({ email, name, front });
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 py-4">
      <div className="rounded-[var(--radius-vfs-xl)] border border-sand-border bg-surface p-6 shadow-vfs-card sm:p-8">
        <div className="space-y-2">
          <StatusBadge status="info">AWS Amplify Gen 3 Auth</StatusBadge>
          <h1 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
            Entrar na sua conta VFS Castanhas
          </h1>
          <p className="text-sm text-ink-secondary">
            Acesse seu carrinho, fechamento via EfiPay, histórico de pedidos
            (com Refazer Pedido) e caixa de notificações.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-[var(--radius-vfs-md)] border border-status-error-border bg-status-error-soft px-4 py-3 text-sm font-medium text-status-error"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="login-name"
              className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
            >
              Nome ou Razão Social
            </label>
            <input
              id="login-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Empório Litoral Sul"
              className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
            >
              E-mail
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@empresa.com.br"
              className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Frente principal
            </span>
            <FrontModeSelector value={front} onChange={setFront} size="sm" />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={loading}
            className="w-full"
          >
            Continuar para {nextPath}
          </Button>
        </form>

        {/* Atalhos de teste rápido enquanto credenciais Cognito/Amplify não são plugadas */}
        <div className="mt-6 border-t border-sand-border pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Perfis rápidos de validação (ambiente local)
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Button
              variant="secondary"
              size="sm"
              loading={loading}
              onClick={() => void loginWithPayload({ preset: "b2c" })}
            >
              Cliente B2C
            </Button>
            <Button
              variant="coastal"
              size="sm"
              loading={loading}
              onClick={() => void loginWithPayload({ preset: "b2b" })}
            >
              Parceiro B2B
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={loading}
              onClick={() => void loginWithPayload({ preset: "admin" })}
            >
              Admin Console
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-xl py-8 text-sm text-ink-muted">
          Carregando autenticação...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
