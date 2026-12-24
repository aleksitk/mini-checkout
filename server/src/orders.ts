import { withTransaction, type Db, type Tx } from "./db.js";
import { ApiError } from "./errors.js";
import { calculateTotals } from "./pricing.js";
import { lockProducts } from "./products.js";
import type { CreateOrderInput, OrderStatus } from "./schemas.js";

export interface OrderItem {
  productId: number;
  name: string;
  unitPriceCents: number;
  quantity: number;
}

export interface Order {
  id: string;
  customerName: string;
  customerEmail: string;
  address: string;
  status: OrderStatus;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  createdAt: Date;
  items: OrderItem[];
}

const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  pending: ["paid", "cancelled"],
  paid: ["shipped", "cancelled"],
  shipped: [],
  cancelled: [],
};

export async function getOrder(db: Db | Tx, id: string): Promise<Order> {
  const orders = await db.query<Omit<Order, "items">>(
    `SELECT id, customer_name AS "customerName", customer_email AS "customerEmail", address,
            status, subtotal_cents AS "subtotalCents", shipping_cents AS "shippingCents",
            total_cents AS "totalCents", created_at AS "createdAt"
     FROM orders WHERE id = $1`,
    [id],
  );
  const order = orders.rows[0];
  if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");

  const items = await db.query<OrderItem>(
    `SELECT product_id AS "productId", product_name AS name,
            unit_price_cents AS "unitPriceCents", quantity
     FROM order_items WHERE order_id = $1 ORDER BY product_id`,
    [id],
  );
  return { ...order, items: items.rows };
}

/**
 * Places an order. Everything happens in one transaction, so an order can never
 * exist without its items, and stock is never taken for an order that failed.
 */
export function createOrder(db: Db, input: CreateOrderInput): Promise<{ order: Order; created: boolean }> {
  return withTransaction(db, async (tx) => {
    // 1. Lock the products. Other checkouts for them wait here until we finish.
    const products = await lockProducts(tx, input.items.map((item) => item.productId));

    // 2. A repeat of a request that already succeeded returns the same order.
    //    A simultaneous repeat waited on the lock above, so it sees the first one.
    const existing = await tx.query<{ id: string }>(
      "SELECT id FROM orders WHERE idempotency_key = $1",
      [input.idempotencyKey],
    );
    if (existing.rows[0]) {
      return { order: await getOrder(tx, existing.rows[0].id), created: false };
    }

    // 3. Check stock and take prices from the database, not from the request.
    const lines = input.items.map(({ productId, quantity }) => {
      const product = products.get(productId);
      if (!product) {
        throw new ApiError(409, "PRODUCT_UNAVAILABLE", "A product in your cart is no longer sold", { productId });
      }
      return { product, quantity, unitPriceCents: product.priceCents };
    });

    const short = lines.filter((line) => line.quantity > line.product.stock);
    if (short.length > 0) {
      throw new ApiError(
        409,
        "INSUFFICIENT_STOCK",
        short.map(({ product }) => `${product.name}: ${product.stock} left`).join(", "),
        short.map(({ product, quantity }) => ({
          productId: product.id,
          requested: quantity,
          available: product.stock,
        })),
      );
    }

    const totals = calculateTotals(lines);
    if (totals.totalCents !== input.expectedTotalCents) {
      throw new ApiError(409, "PRICE_CHANGED", "Prices changed. Check the new total and try again.", totals);
    }

    // 4. Save the order, its items and the new stock levels.
    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO orders (idempotency_key, customer_name, customer_email, address,
                           subtotal_cents, shipping_cents, total_cents)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        input.idempotencyKey,
        input.customer.name,
        input.customer.email,
        input.customer.address,
        totals.subtotalCents,
        totals.shippingCents,
        totals.totalCents,
      ],
    );
    const id = inserted.rows[0]!.id;

    for (const { product, quantity } of lines) {
      await tx.query(
        `INSERT INTO order_items (order_id, product_id, product_name, unit_price_cents, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, product.id, product.name, product.priceCents, quantity],
      );
      await tx.query("UPDATE products SET stock = stock - $1 WHERE id = $2", [quantity, product.id]);
    }

    return { order: await getOrder(tx, id), created: true };
  });
}

/** Moves an order to a new status. Cancelling puts the items back in stock. */
export function updateOrderStatus(db: Db, id: string, next: OrderStatus): Promise<Order> {
  return withTransaction(db, async (tx) => {
    // The lock stops two simultaneous cancels from restocking twice.
    await tx.query("SELECT id FROM orders WHERE id = $1 FOR UPDATE", [id]);
    const order = await getOrder(tx, id);

    if (!allowedTransitions[order.status].includes(next)) {
      throw new ApiError(409, "INVALID_STATUS", `A ${order.status} order cannot become ${next}`);
    }

    if (next === "cancelled") {
      await lockProducts(tx, order.items.map((item) => item.productId));
      for (const item of order.items) {
        await tx.query("UPDATE products SET stock = stock + $1 WHERE id = $2", [item.quantity, item.productId]);
      }
    }
    await tx.query("UPDATE orders SET status = $1 WHERE id = $2", [next, id]);
    return { ...order, status: next };
  });
}
