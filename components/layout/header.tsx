"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { VFS_BRAND, type CommercialFront, type UserRole } from "@/lib/brand";
import { FrontModeSelector } from "@/components/ui/front-mode";
import {
  BellIcon,
  MenuIcon,
  ShoppingCartIcon,
  UserIcon,
  XIcon,
} from "@/components/ui/icons";

export interface HeaderSession {
  authenticated: boolean;
  name?: string;
  email?: string;
  role?: UserRole;
  groups?: string[];
}

export interface HeaderProps {
  activeFront: CommercialFront;
  onFrontChange?: (front: CommercialFront) => void;
  cartCount?: number;
  cartPulseKey?: number;
  unreadNotifications?: number;
  onNotificationsClick?: () => void;
  onLogout?: () => void;
  session?: HeaderSession;
  currentPath?: string;
  className?: string;
}

const NAV_LINKS = [
  { href: "/", label: "Início" },
  { href: "/catalogo", label: "Catálogo" },
  { href: "/sobre", label: "Sobre Nós" },
  { href: "/pedidos", label: "Pedidos" },
] as const;

export function Header({
  activeFront,
  onFrontChange,
  cartCount = 0,
  cartPulseKey = 0,
  unreadNotifications = 0,
  onNotificationsClick,
  onLogout,
  session = { authenticated: false, role: "visitor" },
  currentPath = "/",
  className,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const normalizedGroups = (session.groups ?? []).map((g) => g.toLowerCase());
  const isAdmin =
    session.authenticated &&
    (session.role === "admin" || normalizedGroups.includes("admin"));
  const isStaff =
    session.authenticated &&
    (isAdmin ||
      session.role === "staff_ops" ||
      normalizedGroups.includes("staff_ops"));
  const consoleLabel = isAdmin ? "Console Admin" : "Console Ops";

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-sand-border bg-canvas/95 backdrop-blur-md",
        className
      )}
    >
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Identidade VFS Castanhas */}
        <Link
          href="/"
          className="group flex items-center gap-3 rounded-[var(--radius-vfs-md)] py-1"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-vfs-md)] bg-brand text-ink-inverse font-display text-lg font-bold shadow-xs transition-transform group-hover:scale-105"
          >
            VFS
          </span>
          <div className="flex flex-col leading-tight">
            <span className="font-display text-lg font-semibold tracking-tight text-ink">
              {VFS_BRAND.name}
            </span>
            <span className="text-[11px] font-medium text-ink-muted">
              Itanhaém • Frente ao Mar
            </span>
          </div>
        </Link>

        {/* Navegação principal (desktop) */}
        <nav
          aria-label="Navegação principal"
          className="hidden items-center gap-1 lg:flex"
        >
          {NAV_LINKS.map((item) => {
            const active = currentPath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-[var(--radius-vfs-sm)] px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-surface-alt text-brand font-semibold"
                    : "text-ink-secondary hover:bg-surface-alt hover:text-ink"
                )}
              >
                {item.label}
              </Link>
            );
          })}
          {isStaff && (
            <Link
              href="/console"
              className={cn(
                "ml-1 rounded-[var(--radius-vfs-sm)] border border-coastal-border px-3 py-1.5 text-xs font-semibold transition-colors",
                currentPath === "/console"
                  ? "bg-coastal text-ink-inverse"
                  : "bg-coastal-soft text-coastal hover:bg-coastal hover:text-ink-inverse"
              )}
            >
              {consoleLabel}
            </Link>
          )}
        </nav>

        {/* Seletor B2C / B2B + Ações */}
        <div className="flex items-center gap-2 sm:gap-3">
          {onFrontChange && (
            <div className="hidden md:block">
              <FrontModeSelector
                value={activeFront}
                onChange={onFrontChange}
                size="sm"
              />
            </div>
          )}

          {/* Notificações (usuário autenticado) */}
          {session.authenticated && (
            <button
              type="button"
              onClick={onNotificationsClick}
              aria-label={
                unreadNotifications > 0
                  ? `Caixa de notificações (${unreadNotifications} não lidas)`
                  : "Caixa de notificações"
              }
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-sand-border bg-surface text-ink-secondary transition-colors hover:bg-surface-alt hover:text-ink cursor-pointer"
            >
              <BellIcon className="h-4.5 w-4.5" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-ink-inverse animate-vfs-status-pulse">
                  {unreadNotifications > 9 ? "9+" : unreadNotifications}
                </span>
              )}
            </button>
          )}

          {/* Atalho do Carrinho */}
          <Link
            href="/carrinho"
            aria-label={`Carrinho com ${cartCount} ${cartCount === 1 ? "item" : "itens"}`}
            className="relative inline-flex h-10 items-center gap-2 rounded-full border border-sand-border bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:border-sand-border-strong hover:bg-surface-alt"
          >
            <ShoppingCartIcon className="h-4.5 w-4.5 text-brand" />
            <span className="hidden sm:inline">Carrinho</span>
            <span
              key={cartPulseKey}
              className={cn(
                "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-xs font-bold text-ink-inverse",
                cartPulseKey > 0 && "animate-vfs-cart-pop"
              )}
            >
              {cartCount}
            </span>
          </Link>

          {/* Status de Sessão / Menu do Usuário */}
          {session.authenticated ? (
            <div className="relative hidden sm:block">
              <button
                type="button"
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-sand-border bg-surface-alt px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-warm cursor-pointer"
              >
                <UserIcon className="h-4 w-4 text-coastal" />
                <span className="max-w-28 truncate">
                  {session.name ?? "Minha conta"}
                </span>
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-2 shadow-vfs-card"
                >
                  <div className="border-b border-sand-border px-3 py-2">
                    <p className="truncate text-sm font-semibold text-ink">
                      {session.name ?? "Minha conta"}
                    </p>
                    {session.email && (
                      <p className="truncate text-xs text-ink-muted">
                        {session.email}
                      </p>
                    )}
                    {isStaff && (
                      <span className="mt-1 inline-block rounded-full bg-coastal-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-coastal">
                        {isAdmin ? "Admin" : "staff_ops"}
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex flex-col gap-0.5 text-sm">
                    <Link
                      href="/pedidos"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="rounded-[var(--radius-vfs-sm)] px-3 py-2 font-medium text-ink-secondary hover:bg-surface-alt hover:text-ink"
                    >
                      Meus pedidos
                    </Link>
                    <Link
                      href="/notificacoes"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="rounded-[var(--radius-vfs-sm)] px-3 py-2 font-medium text-ink-secondary hover:bg-surface-alt hover:text-ink"
                    >
                      Notificações
                    </Link>
                    {isStaff && (
                      <Link
                        href="/console"
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                        className="rounded-[var(--radius-vfs-sm)] px-3 py-2 font-semibold text-coastal hover:bg-coastal-soft"
                      >
                        {consoleLabel}
                      </Link>
                    )}
                    {onLogout && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onLogout();
                        }}
                        className="mt-1 border-t border-sand-border px-3 pt-2 pb-1.5 text-left font-semibold text-status-error hover:bg-status-error-soft cursor-pointer rounded-[var(--radius-vfs-sm)]"
                      >
                        Sair da conta
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="hidden sm:inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-hover"
            >
              <UserIcon className="h-4 w-4" />
              <span>Entrar</span>
            </Link>
          )}

          {/* Menu Mobile */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Fechar menu" : "Abrir menu"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-sand-border bg-surface text-ink lg:hidden cursor-pointer"
          >
            {mobileOpen ? (
              <XIcon className="h-5 w-5" />
            ) : (
              <MenuIcon className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Drawer Mobile */}
      {mobileOpen && (
        <div className="border-t border-sand-border bg-surface px-4 py-4 shadow-vfs-card lg:hidden animate-vfs-fade-up">
          {onFrontChange && (
            <div className="mb-4 flex justify-center">
              <FrontModeSelector
                value={activeFront}
                onChange={onFrontChange}
                size="sm"
              />
            </div>
          )}

          <nav aria-label="Navegação mobile" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-[var(--radius-vfs-sm)] px-3 py-2.5 text-sm font-semibold text-ink-secondary hover:bg-surface-alt hover:text-ink"
              >
                {item.label}
              </Link>
            ))}

            {isStaff && (
              <Link
                href="/console"
                onClick={() => setMobileOpen(false)}
                className="rounded-[var(--radius-vfs-sm)] bg-coastal-soft px-3 py-2.5 text-sm font-semibold text-coastal"
              >
                {consoleLabel}
              </Link>
            )}

            <div className="mt-2 border-t border-sand-border pt-3">
              {session.authenticated ? (
                <div className="flex flex-col gap-2">
                  <Link
                    href="/pedidos"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 rounded-[var(--radius-vfs-sm)] bg-surface-alt px-3 py-2.5 text-sm font-semibold text-ink"
                  >
                    <UserIcon className="h-4 w-4 text-coastal" />
                    <span className="truncate">
                      {session.name ?? "Minha conta"} • Meus pedidos
                    </span>
                  </Link>
                  {onLogout && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        onLogout();
                      }}
                      className="rounded-[var(--radius-vfs-sm)] border border-status-error-border bg-status-error-soft px-3 py-2 text-center text-sm font-semibold text-status-error cursor-pointer"
                    >
                      Sair da conta
                    </button>
                  )}
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-2 rounded-[var(--radius-vfs-md)] bg-brand px-4 py-2.5 text-sm font-semibold text-ink-inverse"
                >
                  <UserIcon className="h-4 w-4" />
                  <span>Entrar ou criar conta</span>
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
