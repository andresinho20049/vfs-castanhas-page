"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { CommercialFront } from "@/lib/brand";
import { useVfs } from "@/components/providers/vfs-provider";
import { Button, FrontModeSelector, StatusBadge } from "@/components";

type AuthMode = "login" | "signup" | "confirm" | "forgot" | "challenge";

interface PendingChallenge {
  name: string;
  session: string;
  username: string;
  secretCode?: string;
  otpauthUri?: string;
}

const URL_ERROR_MESSAGES: Record<string, string> = {
  forbidden:
    "Esta área exige permissão administrativa (grupos Cognito Admin ou staff_ops).",
  cognito_not_configured:
    "Login com Google indisponível: configure NEXT_PUBLIC_COGNITO_CLIENT_ID e NEXT_PUBLIC_COGNITO_DOMAIN.",
  oauth_denied: "Autenticação com Google cancelada ou negada.",
  oauth_state_invalid:
    "Sessão OAuth inválida ou expirada. Tente entrar com Google novamente.",
  oauth_exchange_failed:
    "Não foi possível validar o retorno do Google no Amazon Cognito. Tente novamente.",
};

const ROUTE_LABELS: Record<string, string> = {
  "/carrinho": "seu carrinho",
  "/checkout": "o checkout via EfiPay",
  "/pedidos": "seus pedidos",
  "/notificacoes": "sua caixa de notificações",
  "/console": "o Console da equipe VFS Castanhas",
};

function GoogleMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4.5 w-4.5 shrink-0"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.76-2.11-6.7-4.95H1.3v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.29A7.2 7.2 0 0 1 4.92 12c0-.8.14-1.57.38-2.29v-3.1H1.3A12 12 0 0 0 0 12c0 1.94.46 3.77 1.3 5.39l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.61l4 3.1c.94-2.84 3.58-4.95 6.7-4.95Z"
      />
    </svg>
  );
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const hasExplicitNext = Boolean(searchParams.get("next"));
  const rawNext = searchParams.get("next") || "/pedidos";
  const nextPath =
    rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/pedidos";
  const nextDestinationLabel = ROUTE_LABELS[nextPath] ?? nextPath;
  const urlError = searchParams.get("error");

  const { refreshSession } = useVfs();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [forgotStep, setForgotStep] = useState<"start" | "confirm">("start");
  const [front, setFront] = useState<CommercialFront>("b2c");
  const [challenge, setChallenge] = useState<PendingChallenge | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    urlError ? URL_ERROR_MESSAGES[urlError] ?? "Falha na autenticação." : null
  );

  async function finishAuthenticatedNavigation() {
    await refreshSession();
    router.push(nextPath);
    router.refresh();
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, front }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        challenge?: PendingChallenge;
        error?: string;
        code?: string;
      };

      if (!res.ok) {
        if (data.code === "USER_NOT_CONFIRMED") {
          setMode("confirm");
        }
        throw new Error(data.error ?? "Erro ao autenticar.");
      }

      if (data.authenticated) {
        await finishAuthenticatedNavigation();
        return;
      }

      if (data.challenge) {
        setChallenge(data.challenge);
        setCode("");
        setNewPassword("");
        setMode("challenge");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no login.");
    } finally {
      setLoading(false);
    }
  }

  async function handleChallenge(e: FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/auth/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeName: challenge.name,
          session: challenge.session,
          username: challenge.username,
          code,
          newPassword,
          name: name || undefined,
          front,
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        challenge?: PendingChallenge;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error ?? "Falha na verificação 2FA.");
      }

      if (data.authenticated) {
        await finishAuthenticatedNavigation();
        return;
      }

      if (data.challenge) {
        setChallenge(data.challenge);
        setCode("");
        setNewPassword("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro na etapa 2FA.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignUp(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, name }),
      });
      const data = (await res.json()) as {
        userConfirmed?: boolean;
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error ?? "Não foi possível criar a conta.");
      }

      setNotice(data.message ?? "Conta criada com sucesso.");
      setMode(data.userConfirmed ? "login" : "confirm");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no cadastro.");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmSignUp(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/auth/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm", email, code }),
      });
      const data = (await res.json()) as { message?: string; error?: string };

      if (!res.ok) {
        throw new Error(data.error ?? "Código de confirmação inválido.");
      }

      setNotice(data.message ?? "Conta confirmada! Agora faça login.");
      setCode("");
      setMode("login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na confirmação.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendCode() {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/auth/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resend", email }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Erro ao reenviar código.");
      }
      setNotice(data.message ?? "Código reenviado para o seu e-mail.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao reenviar código.");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          forgotStep === "start"
            ? { action: "start", email }
            : { action: "confirm", email, code, newPassword }
        ),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Erro na recuperação de senha.");
      }

      setNotice(data.message ?? "Solicitação processada.");
      if (forgotStep === "start") {
        setForgotStep("confirm");
      } else {
        setForgotStep("start");
        setCode("");
        setNewPassword("");
        setMode("login");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha na recuperação de senha."
      );
    } finally {
      setLoading(false);
    }
  }

  const googleLoginHref = `/api/auth/google?next=${encodeURIComponent(nextPath)}&front=${front}`;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 py-4">
      <div className="rounded-[var(--radius-vfs-xl)] border border-sand-border bg-surface p-6 shadow-vfs-card sm:p-8">
        <div className="space-y-2">
          <StatusBadge status="info">Amazon Cognito • 2FA & Google</StatusBadge>
          <h1 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
            {mode === "login" && "Entrar na sua conta VFS Castanhas"}
            {mode === "signup" && "Criar conta VFS Castanhas"}
            {mode === "confirm" && "Confirmar e-mail da conta"}
            {mode === "forgot" && "Recuperar senha"}
            {mode === "challenge" && "Verificação em duas etapas (2FA)"}
          </h1>
          <p className="text-sm text-ink-secondary">
            Acesse seu carrinho, fechamento via EfiPay, histórico de pedidos
            (com Refazer Pedido) e caixa de notificações.
          </p>
        </div>

        {hasExplicitNext && !error && mode === "login" && (
          <div
            role="status"
            className="mt-4 rounded-[var(--radius-vfs-md)] border border-coastal-border bg-coastal-soft px-4 py-3 text-xs font-medium text-coastal"
          >
            Faça login para continuar até <strong>{nextDestinationLabel}</strong>.
            Após autenticar, você será redirecionado automaticamente.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-[var(--radius-vfs-md)] border border-status-error-border bg-status-error-soft px-4 py-3 text-sm font-medium text-status-error"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mt-4 rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-4 py-3 text-sm font-medium text-ink"
          >
            {notice}
          </div>
        )}

        {mode !== "challenge" && (
          <div
            role="tablist"
            aria-label="Opções de autenticação"
            className="mt-5 grid grid-cols-2 gap-1 rounded-[var(--radius-vfs-md)] border border-sand-border bg-surface-alt p-1 text-xs font-semibold sm:grid-cols-4"
          >
            {(
              [
                ["login", "Entrar"],
                ["signup", "Criar conta"],
                ["confirm", "Confirmar e-mail"],
                ["forgot", "Recuperar senha"],
              ] as const
            ).map(([tabKey, tabLabel]) => (
              <button
                key={tabKey}
                type="button"
                role="tab"
                aria-selected={mode === tabKey}
                onClick={() => {
                  setError(null);
                  setNotice(null);
                  if (tabKey === "forgot") setForgotStep("start");
                  setMode(tabKey);
                }}
                className={`rounded-[var(--radius-vfs-sm)] px-2.5 py-2 transition-colors cursor-pointer ${
                  mode === tabKey
                    ? "bg-surface text-brand shadow-xs"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                {tabLabel}
              </button>
            ))}
          </div>
        )}

        {mode === "login" && (
          <>
            <div className="mt-5">
              <a
                href={googleLoginHref}
                aria-busy={googleLoading}
                onClick={() => setGoogleLoading(true)}
                className="flex h-11 w-full items-center justify-center gap-2.5 rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-4 text-sm font-semibold text-ink transition-colors hover:border-brand hover:bg-surface"
              >
                <GoogleMark />
                <span>
                  {googleLoading
                    ? "Redirecionando para o Google..."
                    : "Continuar com Google"}
                </span>
              </a>
            </div>

            <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wide text-ink-muted">
              <span className="h-px flex-1 bg-sand-border" />
              <span>ou com e-mail e senha</span>
              <span className="h-px flex-1 bg-sand-border" />
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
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
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@empresa.com.br"
                  className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
                >
                  Senha
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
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
                Entrar e continuar para {nextPath}
              </Button>
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-sand-border pt-4 text-xs text-ink-secondary">
              <button
                type="button"
                className="font-semibold text-brand hover:underline"
                onClick={() => {
                  setError(null);
                  setNotice(null);
                  setMode("signup");
                }}
              >
                Criar nova conta
              </button>
              <button
                type="button"
                className="font-semibold text-ink-secondary hover:text-brand hover:underline"
                onClick={() => {
                  setError(null);
                  setNotice(null);
                  setForgotStep("start");
                  setMode("forgot");
                }}
              >
                Esqueci minha senha
              </button>
            </div>
          </>
        )}

        {mode === "challenge" && challenge && (
          <form onSubmit={handleChallenge} className="mt-6 space-y-4">
            {challenge.name === "MFA_SETUP" && challenge.secretCode && (
              <div className="space-y-2 rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas p-4 text-xs text-ink-secondary">
                <p className="font-semibold text-ink">
                  Configure seu aplicativo autenticador (Google Authenticator,
                  Authy ou 1Password):
                </p>
                <p>
                  Chave secreta:{" "}
                  <code className="break-all rounded bg-surface px-1.5 py-0.5 font-mono text-ink">
                    {challenge.secretCode}
                  </code>
                </p>
                {challenge.otpauthUri && (
                  <p className="break-all text-[11px] text-ink-muted">
                    URI: {challenge.otpauthUri}
                  </p>
                )}
              </div>
            )}

            {challenge.name === "NEW_PASSWORD_REQUIRED" ? (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="challenge-name"
                    className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Nome (opcional)
                  </label>
                  <input
                    id="challenge-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Seu nome completo"
                    className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="challenge-new-password"
                    className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Nova senha definitiva
                  </label>
                  <input
                    id="challenge-new-password"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-1.5">
                <label
                  htmlFor="challenge-code"
                  className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
                >
                  {challenge.name === "EMAIL_OTP"
                    ? "Código 2FA enviado para o seu e-mail"
                    : "Código 2FA de 6 dígitos (TOTP)"}
                </label>
                <input
                  id="challenge-code"
                  type="text"
                  inputMode="numeric"
                  required
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="000000"
                  className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm tracking-widest text-ink focus:border-brand focus:bg-surface focus:outline-none"
                />
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={loading}
              className="w-full"
            >
              Validar e entrar
            </Button>

            <button
              type="button"
              className="w-full text-center text-xs font-semibold text-ink-secondary hover:underline"
              onClick={() => {
                setChallenge(null);
                setMode("login");
              }}
            >
              Voltar ao login
            </button>
          </form>
        )}

        {mode === "signup" && (
          <form onSubmit={handleSignUp} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="signup-name"
                className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                Nome ou Razão Social
              </label>
              <input
                id="signup-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Empório Litoral Sul"
                className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="signup-email"
                className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                E-mail
              </label>
              <input
                id="signup-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@empresa.com.br"
                className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="signup-password"
                className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                Senha
              </label>
              <input
                id="signup-password"
                type="password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres com maiúsculas, números e símbolos"
                className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={loading}
              className="w-full"
            >
              Criar conta
            </Button>

            <button
              type="button"
              className="w-full text-center text-xs font-semibold text-brand hover:underline"
              onClick={() => setMode("login")}
            >
              Já tenho conta — voltar ao login
            </button>
          </form>
        )}

        {mode === "confirm" && (
          <form onSubmit={handleConfirmSignUp} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="confirm-email"
                className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                E-mail
              </label>
              <input
                id="confirm-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm-code"
                className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                Código de confirmação enviado por e-mail
              </label>
              <input
                id="confirm-code"
                type="text"
                inputMode="numeric"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="000000"
                className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm tracking-widest text-ink focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={loading}
              className="w-full"
            >
              Confirmar conta
            </Button>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                className="font-semibold text-brand hover:underline"
                onClick={() => void handleResendCode()}
              >
                Reenviar código
              </button>
              <button
                type="button"
                className="font-semibold text-ink-secondary hover:underline"
                onClick={() => setMode("login")}
              >
                Voltar ao login
              </button>
            </div>
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={handleForgotPassword} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                E-mail da conta
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>

            {forgotStep === "confirm" && (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="forgot-code"
                    className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Código recebido por e-mail
                  </label>
                  <input
                    id="forgot-code"
                    type="text"
                    inputMode="numeric"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="000000"
                    className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm tracking-widest text-ink focus:border-brand focus:bg-surface focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="forgot-password"
                    className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Nova senha
                  </label>
                  <input
                    id="forgot-password"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nova senha segura"
                    className="h-11 w-full rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                  />
                </div>
              </>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={loading}
              className="w-full"
            >
              {forgotStep === "start"
                ? "Enviar código de recuperação"
                : "Redefinir senha"}
            </Button>

            <button
              type="button"
              className="w-full text-center text-xs font-semibold text-ink-secondary hover:underline"
              onClick={() => setMode("login")}
            >
              Voltar ao login
            </button>
          </form>
        )}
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
