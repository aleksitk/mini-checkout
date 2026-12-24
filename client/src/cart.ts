import { useEffect, useState } from "react";

/** Quantity by product id. Prices are left out on purpose: they come from the server. */
export type Cart = Record<number, number>;

export function setQuantity(cart: Cart, productId: number, quantity: number): Cart {
  const next = { ...cart };
  if (quantity > 0) next[productId] = quantity;
  else delete next[productId];
  return next;
}

export const addOne = (cart: Cart, productId: number): Cart =>
  setQuantity(cart, productId, (cart[productId] ?? 0) + 1);

export const countItems = (cart: Cart): number =>
  Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);

/** Reads a saved cart, dropping anything that is not a valid id and quantity. */
export function parseCart(saved: string | null): Cart {
  try {
    const entries = Object.entries(JSON.parse(saved ?? "{}") ?? {});
    return Object.fromEntries(
      entries.filter(([id, quantity]) => Number(id) > 0 && Number.isInteger(quantity) && Number(quantity) > 0),
    ) as Cart;
  } catch {
    return {};
  }
}

const STORAGE_KEY = "cart";

export function useCart() {
  const [cart, setCart] = useState<Cart>(() => parseCart(localStorage.getItem(STORAGE_KEY)));

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
  }, [cart]);

  return {
    cart,
    add: (productId: number) => setCart((current) => addOne(current, productId)),
    setQuantity: (productId: number, quantity: number) =>
      setCart((current) => setQuantity(current, productId, quantity)),
    clear: () => setCart({}),
  };
}

export type CartState = ReturnType<typeof useCart>;
