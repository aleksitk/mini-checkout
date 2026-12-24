import type { Cart } from "./cart";

export interface Product {
  id: number;
  name: string;
  description: string;
  priceCents: number;
  stock: number;
}

interface Totals {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

export interface QuoteLine {
  productId: number;
  name: string;
  unitPriceCents: number;
  quantity: number;
  stock: number;
  lineTotalCents: number;
}

export interface Quote extends Totals {
  lines: QuoteLine[];
}

export type OrderStatus = "pending" | "paid" | "shipped" | "cancelled";

export interface Order extends Totals {
  id: string;
  customerName: string;
  customerEmail: string;
  address: string;
  status: OrderStatus;
  createdAt: string;
  items: { productId: number; name: string; unitPriceCents: number; quantity: number }[];
}

export interface OrderRequest {
  customer: { name: string; email: string; address: string };
  items: { productId: number; quantity: number }[];
  expectedTotalCents: number;
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message ?? "Something went wrong. Please try again.");
  return data as T;
}

export const toItems = (cart: Cart) =>
  Object.entries(cart).map(([id, quantity]) => ({ productId: Number(id), quantity }));

export const getProducts = () => send<Product[]>("GET", "/products");
export const getQuote = (cart: Cart) => send<Quote>("POST", "/cart/quote", { items: toItems(cart) });
export const getOrder = (id: string) => send<Order>("GET", `/orders/${id}`);
export const placeOrder = (request: OrderRequest, idempotencyKey: string) =>
  send<Order>("POST", "/orders", { ...request, idempotencyKey });
export const setOrderStatus = (id: string, status: OrderStatus) =>
  send<Order>("PATCH", `/orders/${id}/status`, { status });
