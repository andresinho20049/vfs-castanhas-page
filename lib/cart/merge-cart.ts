import type { CommercialFront } from "@/lib/brand";
import type { CartItem, OrderItem } from "@/lib/types";
import type { CartCardAction } from "@/components/chatbot/chatbot-shell";

/**
 * Regra de negócio crítica de `CardAction`:
 * - Preserva todos os itens adicionados manualmente pelo cliente (nunca remove).
 * - Se o produto já existir no carrinho, ajusta APENAS a quantidade (mantendo a
 *   origem `manual` caso já fosse manual).
 * - Se o produto ainda não existir e `quantityDelta > 0`, inclui com `source: "card_action"`.
 */
export function mergeCardActionIntoCart(
  currentCart: CartItem[],
  action: CartCardAction,
  activeFront: CommercialFront
): CartItem[] {
  const next = currentCart.map((item) => ({ ...item }));

  for (const incoming of action.items) {
    const idx = next.findIndex((c) => c.productId === incoming.productId);
    if (idx >= 0) {
      next[idx] = {
        ...next[idx],
        quantity: Math.max(1, next[idx].quantity + incoming.quantityDelta),
      };
    } else if (incoming.quantityDelta > 0) {
      next.push({
        productId: incoming.productId,
        name: incoming.name,
        presentation: incoming.presentation,
        unitPrice: incoming.unitPrice ?? null,
        unitLabel: "unidade",
        quantity: incoming.quantityDelta,
        source: "card_action",
        front: activeFront,
      });
    }
  }

  return next;
}

/**
 * Regra de negócio de **Refazer Pedido**:
 * Soma os itens do pedido anterior ao carrinho atual SEM remover nenhum item já
 * presente (preservando origem manual e somando quantidades para SKUs iguais).
 */
export function mergeReorderIntoCart(
  currentCart: CartItem[],
  orderItems: OrderItem[]
): CartItem[] {
  const next = currentCart.map((item) => ({ ...item }));

  for (const item of orderItems) {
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
}
