import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { testDatabaseUrl } from "../src/config.js";
import { createPool } from "../src/db.js";

const db = createPool(testDatabaseUrl());
const app = createApp(db);

const MUG = 1; // 14.00, 5 in stock
const KETTLE = 2; // 59.00, 1 in stock

beforeEach(async () => {
  await db.query("TRUNCATE products, orders, order_items RESTART IDENTITY");
  await db.query(
    "INSERT INTO products (name, description, price_cents, stock) VALUES ('Mug', '', 1400, 5), ('Kettle', '', 5900, 1)",
  );
});

afterAll(() => db.end());

type Item = { productId: number; quantity: number };

const orderBody = (items: Item[], expectedTotalCents: number, idempotencyKey = randomUUID()) => ({
  idempotencyKey,
  customer: { name: "Nino", email: "nino@example.com", address: "1 Rustaveli Ave, Tbilisi" },
  items,
  expectedTotalCents,
});

const placeOrder = (body: object) => request(app).post("/api/orders").send(body);
const setStatus = (id: string, status: string) => request(app).patch(`/api/orders/${id}/status`).send({ status });

async function stockOf(id: number): Promise<number> {
  const { rows } = await db.query("SELECT stock FROM products WHERE id = $1", [id]);
  return rows[0].stock;
}

async function count(table: "orders" | "order_items"): Promise<number> {
  const { rows } = await db.query(`SELECT count(*)::int AS n FROM ${table}`);
  return rows[0].n;
}

describe("catalog and cart", () => {
  it("lists products", async () => {
    const res = await request(app).get("/api/products").expect(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toEqual({ id: 1, name: "Mug", description: "", priceCents: 1400, stock: 5 });
  });

  it("prices a cart and leaves out products that do not exist", async () => {
    const items = [{ productId: MUG, quantity: 2 }, { productId: 999, quantity: 1 }];
    const res = await request(app).post("/api/cart/quote").send({ items }).expect(200);
    expect(res.body).toMatchObject({ subtotalCents: 2800, shippingCents: 500, totalCents: 3300 });
    expect(res.body.lines).toHaveLength(1);
  });
});

describe("placing an order", () => {
  it("saves the order with its items and reduces stock", async () => {
    const items = [{ productId: MUG, quantity: 2 }, { productId: KETTLE, quantity: 1 }];
    const created = await placeOrder(orderBody(items, 9200)).expect(201);

    const saved = await request(app).get(`/api/orders/${created.body.id}`).expect(200);
    expect(saved.body).toMatchObject({
      status: "pending",
      subtotalCents: 8700,
      shippingCents: 500,
      totalCents: 9200,
      items: [
        { productId: MUG, name: "Mug", unitPriceCents: 1400, quantity: 2 },
        { productId: KETTLE, name: "Kettle", unitPriceCents: 5900, quantity: 1 },
      ],
    });
    expect(await stockOf(MUG)).toBe(3);
    expect(await stockOf(KETTLE)).toBe(0);
  });

  it("ignores a price sent by the client", async () => {
    const items = [{ productId: MUG, quantity: 1, unitPriceCents: 1 }];
    const res = await placeOrder(orderBody(items, 1900)).expect(201);
    expect(res.body.totalCents).toBe(1900);
  });

  it("rejects the order when the total differs from the one the customer saw", async () => {
    await db.query("UPDATE products SET price_cents = 1600 WHERE id = $1", [MUG]);
    const res = await placeOrder(orderBody([{ productId: MUG, quantity: 1 }], 1900)).expect(409);
    expect(res.body).toMatchObject({ code: "PRICE_CHANGED", details: { totalCents: 2100 } });
    expect(await count("orders")).toBe(0);
  });

  it("changes nothing when one of several items is short", async () => {
    const items = [{ productId: MUG, quantity: 1 }, { productId: KETTLE, quantity: 2 }];
    const res = await placeOrder(orderBody(items, 13200)).expect(409);
    expect(res.body).toMatchObject({
      code: "INSUFFICIENT_STOCK",
      details: [{ productId: KETTLE, requested: 2, available: 1 }],
    });
    expect(await stockOf(MUG)).toBe(5);
    expect(await count("orders")).toBe(0);
  });

  it("keeps the original price on an order after the product price changes", async () => {
    const { body } = await placeOrder(orderBody([{ productId: MUG, quantity: 1 }], 1900)).expect(201);
    await db.query("UPDATE products SET price_cents = 9900 WHERE id = $1", [MUG]);
    const res = await request(app).get(`/api/orders/${body.id}`).expect(200);
    expect(res.body.items[0].unitPriceCents).toBe(1400);
  });

  it.each([
    ["an empty cart", { items: [] }],
    ["a zero quantity", { items: [{ productId: MUG, quantity: 0 }] }],
    ["a negative quantity", { items: [{ productId: MUG, quantity: -1 }] }],
    ["a fractional quantity", { items: [{ productId: MUG, quantity: 1.5 }] }],
    ["a repeated product", { items: [{ productId: MUG, quantity: 1 }, { productId: MUG, quantity: 1 }] }],
    ["a bad email", { customer: { name: "Nino", email: "nope", address: "Tbilisi" } }],
  ])("rejects %s", async (_name, change) => {
    const body = { ...orderBody([{ productId: MUG, quantity: 1 }], 1900), ...change };
    const res = await placeOrder(body).expect(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });
});

describe("concurrent requests", () => {
  it("sells the last item to exactly one of ten buyers", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => placeOrder(orderBody([{ productId: KETTLE, quantity: 1 }], 6400))),
    );
    const statuses = results.map((res) => res.status);
    expect(statuses.filter((status) => status === 201)).toHaveLength(1);
    expect(statuses.filter((status) => status === 409)).toHaveLength(9);
    expect(await stockOf(KETTLE)).toBe(0);
    expect(await count("orders")).toBe(1);
  });

  it("does not deadlock when carts hold the same products in opposite order", async () => {
    await db.query("UPDATE products SET stock = 20");
    const items = [{ productId: MUG, quantity: 1 }, { productId: KETTLE, quantity: 1 }];
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => placeOrder(orderBody(i % 2 ? items : items.toReversed(), 7800))),
    );
    expect(results.every((res) => res.status === 201)).toBe(true);
    expect(await stockOf(MUG)).toBe(0);
    expect(await stockOf(KETTLE)).toBe(0);
  });

  it("creates one order when the same request is sent five times at once", async () => {
    const body = orderBody([{ productId: KETTLE, quantity: 1 }], 6400);
    const results = await Promise.all(Array.from({ length: 5 }, () => placeOrder(body)));
    expect(results.map((res) => res.status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(new Set(results.map((res) => res.body.id)).size).toBe(1);
    expect(await count("orders")).toBe(1);
  });

  it("restocks once when an order is cancelled twice at the same time", async () => {
    const { body } = await placeOrder(orderBody([{ productId: MUG, quantity: 2 }], 3300)).expect(201);
    const results = await Promise.all([setStatus(body.id, "cancelled"), setStatus(body.id, "cancelled")]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await stockOf(MUG)).toBe(5);
  });
});

describe("order status", () => {
  it("moves from pending to paid to shipped, and then stays there", async () => {
    const { body } = await placeOrder(orderBody([{ productId: MUG, quantity: 1 }], 1900)).expect(201);
    await setStatus(body.id, "shipped").expect(409);
    await setStatus(body.id, "paid").expect(200);
    await setStatus(body.id, "shipped").expect(200);
    await setStatus(body.id, "cancelled").expect(409);
    expect(await stockOf(MUG)).toBe(4);
  });

  it("returns 404 for an unknown order", async () => {
    await request(app).get(`/api/orders/${randomUUID()}`).expect(404);
    await setStatus(randomUUID(), "paid").expect(404);
  });
});
