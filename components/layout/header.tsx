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
  role?: UserRole;
}

export interface HeaderProps {
  activeFront: CommercialFront;
  onFrontChange?: (front: CommercialFront) => void;
  cartCount?: number;
  cartPulseKey?: number;
  unreadNotifications?: number;
  onNotificationsClick?: () => void;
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
  session = { authenticated: false, role: "visitor" },
  currentPath = "/",
  className,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStaff =
    session.authenticated &&
    (session.role === "admin" || session.role === "staff_ops");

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
              className="ml-1 rounded-[var(--radius-vfs-sm)] border border-coastal-border bg-coastal-soft px-3 py-1.5 text-xs font-semibold text-coastal transition-colors hover:bg-coastal hover:text-ink-inverse"
            >
              Console Admin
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

          {/* Status de Sessão */}
          {session.authenticated ? (
            <Link
              href="/pedidos"
              className="hidden sm:inline-flex h-10 items-center gap-2 rounded-full border border-sand-border bg-surface-alt px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-warm"
            >
              <UserIcon className="h-4 w-4 text-coastal" />
              <span className="max-w-28 truncate">
                {session.name ?? "Minha conta"}
              </span>
            </Link>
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
                Console Administrativo
              </Link>
            )}

            <div className="mt-2 border-t border-sand-border pt-3">
              {session.authenticated ? (
                <Link
                  href="/pedidos"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 rounded-[var(--radius-vfs-sm)] bg-surface-alt px-3 py-2.5 text-sm font-semibold text-ink"
                >
                  <UserIcon className="h-4 w-4 text-coastal" />
                  <span>{session.name ?? "Minha conta"} • Meus pedidos</span>
                </Link>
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
