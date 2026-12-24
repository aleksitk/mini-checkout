import { databaseUrl } from "./config.js";
import { createPool } from "./db.js";

const products: [name: string, description: string, priceCents: number, stock: number][] = [
  ["Pour-over dripper", "Ceramic cone for one or two cups.", 2400, 18],
  ["Gooseneck kettle", "0.9 litre stovetop kettle with a narrow spout.", 5900, 7],
  ["Hand grinder", "Steel burrs, 25 g capacity, 30 click settings.", 7450, 4],
  ["Paper filters", "Pack of 100, unbleached, cone shaped.", 650, 60],
  ["Digital scale", "Weighs to 0.1 g, with a built-in timer.", 3200, 12],
  ["Glass server", "600 ml heatproof jug with a lid.", 2150, 9],
  ["Stoneware mug", "300 ml, dishwasher safe.", 1400, 25],
  ["Travel press", "Brews and carries 350 ml. Last one in stock.", 3800, 1],
  ["Milk pitcher", "350 ml stainless steel.", 1750, 0],
];

const db = createPool(databaseUrl());
try {
  // Safe to run again: it puts prices and stock back to their starting values.
  for (const product of products) {
    await db.query(
      `INSERT INTO products (name, description, price_cents, stock) VALUES ($1, $2, $3, $4)
       ON CONFLICT (name) DO UPDATE SET description = excluded.description,
         price_cents = excluded.price_cents, stock = excluded.stock`,
      product,
    );
  }
  console.log(`Seeded ${products.length} products.`);
} finally {
  await db.end();
}
