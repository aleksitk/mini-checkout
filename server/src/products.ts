import type { Db, Tx } from "./db.js";
import { calculateTotals } from "./pricing.js";
import type { CartItem } from "./schemas.js";

export interface Product {
  id: number;
  name: string;
  description: string;
  priceCents: number;
  stock: number;
}

const columns = `id, name, description, price_cents AS "priceCents", stock`;

export async function listProducts(db: Db): Promise<Product[]> {
  const { rows } = await db.query<Product>(`SELECT ${columns} FROM products ORDER BY id`);
  return rows;
}

/**
 * Reads products and locks their rows until the transaction ends.
 * Always locking in id order means two orders cannot deadlock each other.
 */
export async function lockProducts(tx: Tx, ids: number[]): Promise<Map<number, Product>> {
  const { rows } = await tx.query<Product>(
    `SELECT ${columns} FROM products WHERE id = ANY($1) ORDER BY id FOR UPDATE`,
    [ids],
  );
  return new Map(rows.map((product) => [product.id, product]));
}

/** Prices a cart from current database values. Reserves nothing. */
export async function quoteCart(db: Db, items: CartItem[]) {
  const { rows } = await db.query<Product>(
    `SELECT ${columns} FROM products WHERE id = ANY($1)`,
    [items.map((item) => item.productId)],
  );
  const products = new Map(rows.map((product) => [product.id, product]));

  // Products that no longer exist are left out, and the client drops them from the cart.
  const lines = items.flatMap(({ productId, quantity }) => {
    const product = products.get(productId);
    if (!product) return [];
    return {
      productId,
      name: product.name,
      unitPriceCents: product.priceCents,
      quantity,
      stock: product.stock,
      lineTotalCents: product.priceCents * quantity,
    };
  });
  return { lines, ...calculateTotals(lines) };
}
