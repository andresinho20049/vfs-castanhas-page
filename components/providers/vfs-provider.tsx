"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { CommercialFront } from "@/lib/brand";
import type { CartItem, OrderItem, UserSession } from "@/lib/types";
import type {
  CartCardAction,
  ChatMessage,
} from "@/components/chatbot/chatbot-shell";

const CART_STORAGE_KEY = "vfs_castanhas_cart_v1";

const WELCOME_MESSAGES: ChatMessage[] = [
  {
    id: "msg_welcome",
    sender: "assistant",
    text: "Olá! Sou o Cajuzinho, recepcionista de vendas da VFS Castanhas. Faço triagem para varejo (B2C) ou atacado (B2B), tiro dúvidas sobre nossos produtos e oriento como chegar à nossa fábrica frente ao mar em Itanhaém.",
    timestampLabel: "Online",
  },
];

interface VfsContextValue {
  activeFront: CommercialFront;
  setActiveFront: (front: CommercialFront) => void;
  cart: CartItem[];
  cartCount: number;
  cartPulseKey: number;
  addToCart: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  updateCartQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  applyCardAction: (action: CartCardAction) => void;
  reorderFromOrder: (items: OrderItem[]) => void;
  session: UserSession;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  unreadNotifications: number;
  refreshNotificationsCount: () => Promise<void>;
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  openChatWithPrompt: (prompt: string) => void;
  messages: ChatMessage[];
  chatTyping: boolean;
  sendChatMessage: (text: string) => Promise<void>;
}

const VfsContext = createContext<VfsContextValue | null>(null);

export function VfsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [activeFront, setActiveFront] = useState<CommercialFront>("b2c");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartPulseKey, setCartPulseKey] = useState(0);
  const [session, setSession] = useState<UserSession>({
    authenticated: false,
    role: "visitor",
  });
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(WELCOME_MESSAGES);
  const [chatTyping, setChatTyping] = useState(false);

  // Hidrata carrinho local de forma assíncrona para evitar cascades de render
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const saved = window.localStorage.getItem(CART_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as CartItem[];
          if (Array.isArray(parsed)) setCart(parsed);
        }
      } catch {
        // ignora erro de storage
      } finally {
        setCartHydrated(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!cartHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignora erro de storage
    }
  }, [cart, cartHydrated]);

  const refreshNotificationsCount = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) {
        setUnreadNotifications(0);
        return;
      }
      const data = (await res.json()) as {
        notifications?: Array<{ read: boolean }>;
      };
      const unread = (data.notifications ?? []).filter((n) => !n.read).length;
      setUnreadNotifications(unread);
    } catch {
      setUnreadNotifications(0);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { session: UserSession };
      setSession(data.session);
      if (data.session.preferredFront) {
        setActiveFront(data.session.preferredFront);
      }
      if (data.session.authenticated) {
        void refreshNotificationsCount();
      } else {
        setUnreadNotifications(0);
      }
    } catch {
      // mantém estado atual
    }
  }, [refreshNotificationsCount]);

  useEffect(() => {
    let cancelled = false;
    async function initSession() {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { session: UserSession };
        if (cancelled) return;
        setSession(data.session);
        if (data.session.preferredFront) {
          setActiveFront(data.session.preferredFront);
        }
        if (data.session.authenticated) {
          const notifRes = await fetch("/api/notifications", {
            cache: "no-store",
          });
          if (notifRes.ok && !cancelled) {
            const notifData = (await notifRes.json()) as {
              notifications?: Array<{ read: boolean }>;
            };
            setUnreadNotifications(
              (notifData.notifications ?? []).filter((n) => !n.read).length
            );
          }
        }
      } catch {
        // mantém estado atual
      }
    }
    void initSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setSession({ authenticated: false, role: "visitor" });
    setUnreadNotifications(0);
    router.push("/");
    router.refresh();
  }, [router]);

  const addToCart = useCallback(
    (item: Omit<CartItem, "quantity">, quantity = 1) => {
      setCart((prev) => {
        const existing = prev.find((c) => c.productId === item.productId);
        if (existing) {
          return prev.map((c) =>
            c.productId === item.productId
              ? { ...c, quantity: c.quantity + quantity }
              : c
          );
        }
        return [...prev, { ...item, quantity }];
      });
      setCartPulseKey((k) => k + 1);
    },
    []
  );

  const updateCartQuantity = useCallback(
    (productId: string, quantity: number) => {
      setCart((prev) => {
        if (quantity <= 0) {
          return prev.filter((c) => c.productId !== productId);
        }
        return prev.map((c) =>
          c.productId === productId ? { ...c, quantity } : c
        );
      });
    },
    []
  );

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((c) => c.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  /**
   * Regra de negócio: CardAction soma/ajusta quantidades preservando itens manuais.
   */
  const applyCardAction = useCallback(
    (action: CartCardAction) => {
      setCart((prev) => {
        const next = [...prev];
        for (const incoming of action.items) {
          const idx = next.findIndex((c) => c.productId === incoming.productId);
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              quantity: Math.max(1, next[idx].quantity + incoming.quantityDelta),
            };
          } else {
            next.push({
              productId: incoming.productId,
              name: incoming.name,
              presentation: incoming.presentation,
              unitPrice: incoming.unitPrice ?? null,
              unitLabel: "unidade",
              quantity: Math.max(1, incoming.quantityDelta),
              source: "card_action",
              front: activeFront,
            });
          }
        }
        return next;
      });
      setCartPulseKey((k) => k + 1);
      setChatOpen(false);
      router.push(action.redirectTo || "/checkout");
    },
    [activeFront, router]
  );

  /**
   * Regra de negócio: Refazer Pedido soma itens ao carrinho atual SEM remover
   * os itens já presentes e redireciona para a tela de pedido (/checkout).
   */
  const reorderFromOrder = useCallback(
    (items: OrderItem[]) => {
      setCart((prev) => {
        const next = [...prev];
        for (const item of items) {
          const idx = next.findIndex((c) => c.productId === item.productId);
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              quantity: next[idx].quantity + item.quantity,
            };
          } else {
            next.push({
              productId: item.productId,
              name: item.name,
              presentation: item.presentation,
              unitPrice: item.unitPrice,
              unitLabel: item.unitLabel,
              quantity: item.quantity,
              source: "reorder",
              front: item.front,
            });
          }
        }
        return next;
      });
      setCartPulseKey((k) => k + 1);
      router.push("/checkout");
    },
    [router]
  );

  const sendChatMessage = useCallback(
    async (text: string) => {
      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        sender: "user",
        text,
        timestampLabel: "Agora",
      };
      setMessages((prev) => [...prev, userMsg]);
      setChatTyping(true);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, activeFront }),
        });
        const data = (await res.json()) as {
          text?: string;
          cardAction?: CartCardAction;
        };
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            sender: "assistant",
            text:
              data.text ??
              "Consegui registrar sua mensagem! Como posso ajudar no seu pedido?",
            timestampLabel: "Cajuzinho",
            cardAction: data.cardAction,
          },
        ]);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `a_err_${Date.now()}`,
            sender: "assistant",
            text: "Tive uma instabilidade momentânea. Você pode tentar novamente ou falar no WhatsApp do rodapé.",
            timestampLabel: "Cajuzinho",
          },
        ]);
      } finally {
        setChatTyping(false);
      }
    },
    [activeFront]
  );

  const openChatWithPrompt = useCallback(
    (prompt: string) => {
      setChatOpen(true);
      void sendChatMessage(prompt);
    },
    [sendChatMessage]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const value = useMemo<VfsContextValue>(
    () => ({
      activeFront,
      setActiveFront,
      cart,
      cartCount,
      cartPulseKey,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      applyCardAction,
      reorderFromOrder,
      session,
      refreshSession,
      logout,
      unreadNotifications,
      refreshNotificationsCount,
      chatOpen,
      setChatOpen,
      openChatWithPrompt,
      messages,
      chatTyping,
      sendChatMessage,
    }),
    [
      activeFront,
      cart,
      cartCount,
      cartPulseKey,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      applyCardAction,
      reorderFromOrder,
      session,
      refreshSession,
      logout,
      unreadNotifications,
      refreshNotificationsCount,
      chatOpen,
      openChatWithPrompt,
      messages,
      chatTyping,
      sendChatMessage,
    ]
  );

  return <VfsContext.Provider value={value}>{children}</VfsContext.Provider>;
}

export function useVfs() {
  const ctx = useContext(VfsContext);
  if (!ctx) {
    throw new Error("useVfs deve ser usado dentro de <VfsProvider>.");
  }
  return ctx;
}
