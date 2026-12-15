import test from "node:test";
import assert from "node:assert/strict";
import type { CartItem, OrderItem } from "@/lib/types";
import {
  mergeCardActionIntoCart,
  mergeReorderIntoCart,
} from "@/lib/cart/merge-cart";

test("mergeCardActionIntoCart preserva itens manuais e ajusta apenas a quantidade de itens existentes", () => {
  const manualCart: CartItem[] = [
    {
      productId: "prod_manual_exclusivo",
      name: "Cocada Artesanal",
      presentation: "Pote 20 un.",
      unitPrice: 74,
      unitLabel: "pote",
      quantity: 1,
      source: "manual",
      front: "b2c",
    },
    {
      productId: "prod_caju_w1_250g",
      name: "Castanha de Caju W1 Torrada",
      presentation: "Pote 250g",
      unitPrice: 34.9,
      unitLabel: "pote",
      quantity: 2,
      source: "manual",
      front: "b2c",
    },
  ];

  const merged = mergeCardActionIntoCart(
    manualCart,
    {
      id: "ca_1",
      mode: "MERGE_PRESERVE_MANUAL",
      title: "Sugestão Cajuzinho",
      items: [
        {
          productId: "prod_caju_w1_250g",
          name: "Castanha de Caju W1 Torrada",
          presentation: "Pote 250g",
          quantityDelta: 3,
          unitPrice: 34.9,
        },
        {
          productId: "prod_novo_caramelizada",
          name: "Castanha Caramelizada",
          presentation: "Pote 300g",
          quantityDelta: 1,
          unitPrice: 32.5,
        },
      ],
    },
    "b2c"
  );

  assert.equal(merged.length, 3);
  // Item manual não tocado permanece intacto
  assert.equal(merged[0]?.productId, "prod_manual_exclusivo");
  assert.equal(merged[0]?.quantity, 1);
  assert.equal(merged[0]?.source, "manual");

  // Item existente teve apenas a quantidade ajustada (2 + 3 = 5) e manteve source="manual"
  assert.equal(merged[1]?.productId, "prod_caju_w1_250g");
  assert.equal(merged[1]?.quantity, 5);
  assert.equal(merged[1]?.source, "manual");

  // Novo item entrou como card_action
  assert.equal(merged[2]?.productId, "prod_novo_caramelizada");
  assert.equal(merged[2]?.quantity, 1);
  assert.equal(merged[2]?.source, "card_action");
});

test("mergeReorderIntoCart soma itens do pedido anterior sem remover itens já no carrinho", () => {
  const existingCart: CartItem[] = [
    {
      productId: "prod_manual_1",
      name: "Castanha Caramelizada",
      presentation: "Pote 300g",
      unitPrice: 32.5,
      unitLabel: "pote",
      quantity: 1,
      source: "manual",
      front: "b2c",
    },
  ];

  const pastOrderItems: OrderItem[] = [
    {
      productId: "prod_manual_1",
      name: "Castanha Caramelizada",
      presentation: "Pote 300g",
      unitPrice: 32.5,
      unitLabel: "pote",
      quantity: 2,
      front: "b2c",
    },
    {
      productId: "prod_w1_5kg",
      name: "Castanha W1 5kg",
      presentation: "Caixa 5kg",
      unitPrice: 445,
      unitLabel: "caixa",
      quantity: 1,
      front: "b2b",
    },
  ];

  const merged = mergeReorderIntoCart(existingCart, pastOrderItems);
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.productId, "prod_manual_1");
  assert.equal(merged[0]?.quantity, 3);
  assert.equal(merged[0]?.source, "manual");
  assert.equal(merged[1]?.productId, "prod_w1_5kg");
  assert.equal(merged[1]?.quantity, 1);
  assert.equal(merged[1]?.source, "reorder");
});
