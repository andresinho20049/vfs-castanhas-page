"use client";

import { useState, type FormEvent } from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import {
  ArrowRightIcon,
  MessageCircleIcon,
  SendIcon,
  ShoppingCartIcon,
  SparklesIcon,
  XIcon,
} from "@/components/ui/icons";

export interface CartCardActionItem {
  productId: string;
  name: string;
  presentation: string;
  quantityDelta: number;
  unitPrice?: number | null;
}

export interface CartCardAction {
  id: string;
  mode: "MERGE_PRESERVE_MANUAL";
  title: string;
  items: CartCardActionItem[];
  ctaLabel?: string;
  redirectTo?: string;
}

export interface ChatMessage {
  id: string;
  sender: "assistant" | "user";
  text: string;
  timestampLabel?: string;
  cardAction?: CartCardAction;
}

export interface ChatbotShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onApplyCardAction?: (action: CartCardAction) => void;
  typing?: boolean;
  quickPrompts?: string[];
  className?: string;
}

const DEFAULT_PROMPTS = [
  "Quero comprar castanhas no varejo",
  "Sou lojista e busco atacado B2B",
  "Como chegar na loja em Itanhaém?",
];

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function ChatbotShell({
  open,
  onOpenChange,
  messages,
  onSendMessage,
  onApplyCardAction,
  typing = false,
  quickPrompts = DEFAULT_PROMPTS,
  className,
}: ChatbotShellProps) {
  const [draft, setDraft] = useState("");
  const [appliedActionIds, setAppliedActionIds] = useState<string[]>([]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onSendMessage(cleaned);
    setDraft("");
  }

  function handleApply(action: CartCardAction) {
    setAppliedActionIds((prev) =>
      prev.includes(action.id) ? prev : [...prev, action.id]
    );
    onApplyCardAction?.(action);
  }

  return (
    <div className={cn("fixed right-4 bottom-4 z-50 sm:right-6 sm:bottom-6", className)}>
      {/* Botão flutuante do assistente */}
      {!open && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Abrir assistente de vendas Cajuzinho"
          className="group inline-flex items-center gap-3 rounded-full border border-brand-border bg-brand px-5 py-3 text-sm font-semibold text-ink-inverse shadow-vfs-drawer transition-all hover:bg-brand-hover cursor-pointer animate-vfs-scale-in"
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full rounded-full bg-status-success-soft animate-vfs-status-pulse" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-status-success-border" />
          </span>
          <MessageCircleIcon className="h-5 w-5" />
          <span>Falar com o Cajuzinho</span>
        </button>
      )}

      {/* Drawer / Widget aberto */}
      {open && (
        <aside
          role="dialog"
          aria-label="Assistente de vendas VFS Castanhas"
          className="flex h-[min(36rem,calc(100vh-2rem))] w-[min(25rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[var(--radius-vfs-xl)] border border-sand-border-strong bg-surface shadow-vfs-drawer animate-vfs-drawer-in"
        >
          {/* Cabeçalho */}
          <div className="flex items-center justify-between gap-3 border-b border-sand-border bg-ink-bg px-4 py-3.5 text-ink-inverse">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-ink-inverse">
                <SparklesIcon className="h-4.5 w-4.5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-semibold">
                    Cajuzinho • Vendas VFS
                  </h2>
                  <span className="inline-flex h-2 w-2 rounded-full bg-status-success-border animate-vfs-status-pulse" />
                </div>
                <p className="text-[11px] text-ink-inverse/75">
                  Triagem B2C/B2B, dúvidas e montagem de pedido
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Fechar assistente"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-inverse/80 hover:bg-white/10 hover:text-ink-inverse cursor-pointer"
            >
              <XIcon className="h-4.5 w-4.5" />
            </button>
          </div>

          {/* Mensagens */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-canvas/60 p-4">
            {messages.map((msg) => {
              const isUser = msg.sender === "user";
              const isApplied =
                msg.cardAction && appliedActionIds.includes(msg.cardAction.id);

              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-2",
                    isUser ? "items-end" : "items-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[88%] rounded-[var(--radius-vfs-md)] px-3.5 py-2.5 text-sm leading-relaxed",
                      isUser
                        ? "bg-brand text-ink-inverse rounded-br-xs"
                        : "border border-sand-border bg-surface text-ink rounded-bl-xs shadow-xs"
                    )}
                  >
                    <p>{msg.text}</p>
                    {msg.timestampLabel && (
                      <span
                        className={cn(
                          "mt-1 block text-[10px]",
                          isUser ? "text-ink-inverse/75" : "text-ink-muted"
                        )}
                      >
                        {msg.timestampLabel}
                      </span>
                    )}
                  </div>

                  {/* CardAction visual para inclusão/ajuste não destrutivo no carrinho */}
                  {msg.cardAction && (
                    <div className="w-full max-w-[92%] rounded-[var(--radius-vfs-md)] border border-coastal-border bg-surface p-3.5 shadow-vfs-card animate-vfs-scale-in">
                      <div className="flex items-center justify-between gap-2 border-b border-sand-border pb-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-coastal">
                          <ShoppingCartIcon className="h-3.5 w-3.5" />
                          {msg.cardAction.title}
                        </span>
                        <span className="rounded-full bg-coastal-soft px-2 py-0.5 text-[10px] font-semibold text-coastal">
                          CardAction
                        </span>
                      </div>

                      <ul className="my-2.5 space-y-1.5 text-xs">
                        {msg.cardAction.items.map((item) => (
                          <li
                            key={item.productId}
                            className="flex items-center justify-between gap-2 text-ink-secondary"
                          >
                            <span className="truncate font-medium text-ink">
                              +{item.quantityDelta}x {item.name}{" "}
                              <span className="text-ink-muted">
                                ({item.presentation})
                              </span>
                            </span>
                            <span className="shrink-0 font-semibold text-ink">
                              {item.unitPrice != null
                                ? brl.format(item.unitPrice * item.quantityDelta)
                                : "Sob consulta"}
                            </span>
                          </li>
                        ))}
                      </ul>

                      <p className="mb-2.5 text-[11px] text-ink-muted">
                        Preserva itens já adicionados manualmente ao seu carrinho.
                      </p>

                      <Button
                        variant={isApplied ? "secondary" : "coastal"}
                        size="sm"
                        className={cn(
                          "w-full",
                          isApplied && "animate-vfs-cart-pop"
                        )}
                        rightIcon={<ArrowRightIcon className="h-3.5 w-3.5" />}
                        onClick={() => handleApply(msg.cardAction!)}
                      >
                        {isApplied
                          ? "Adicionado • Ir para pedido"
                          : (msg.cardAction.ctaLabel ??
                            "Somar ao carrinho e ir ao pedido")}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}

            {typing && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-sand-border bg-surface px-3 py-1.5 text-xs text-ink-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-brand animate-vfs-status-pulse" />
                <span>Cajuzinho está preparando sua sugestão...</span>
              </div>
            )}
          </div>

          {/* Atalhos rápidos */}
          {quickPrompts.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto border-t border-sand-border bg-surface-alt/70 px-3 py-2">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="shrink-0 rounded-full border border-sand-border-strong bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-brand-border hover:bg-brand-soft hover:text-brand cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Campo de mensagem */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-sand-border bg-surface p-3"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Pergunte sobre produtos, atacado ou Itanhaém..."
              aria-label="Mensagem para o assistente Cajuzinho"
              className="h-10 flex-1 rounded-full border border-sand-border bg-canvas px-4 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="Enviar mensagem"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand text-ink-inverse transition-colors hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
            >
              <SendIcon className="h-4 w-4" />
            </button>
          </form>
        </aside>
      )}
    </div>
  );
}
