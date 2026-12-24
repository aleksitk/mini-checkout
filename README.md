# Mini Checkout

A small full-stack shop. You can browse products, manage a cart and place orders.

**Stack:** React 19, TypeScript, Vite, Express 5, PostgreSQL 16, Vitest

## Run it locally

You need Node.js 22.12 or newer, and Docker for the database.

```bash
cp .env.example .env      # Windows cmd: copy .env.example .env
docker compose up -d --wait
npm install
npm run db:setup          # runs the migrations and adds sample products
npm run dev
```

Open http://localhost:5173. The API runs on http://localhost:3001.

**Without Docker:** create a database in your own PostgreSQL and put its address in `DATABASE_URL` in `.env`. To run the tests, also set `TEST_DATABASE_URL`. The database user must be allowed to create databases.

| Command | What it does |
| --- | --- |
| `npm test` | Runs all tests. The database must be running. |
| `npm run typecheck` | Checks types in both packages |
| `npm run db:setup` | Can be run again to reset sample prices and stock |

The tests use a separate database, `checkout_test`, which is dropped and recreated on every run.

## What is implemented

**Core:** product catalog, adding and removing cart items, changing quantities, subtotal and total, creating orders, saving orders and their items.

**Bonus:** stock limits, order statuses, safe concurrent purchases, transactions, prices calculated and checked on the server.

## Structure

```
server/
  migrations/      SQL migrations, applied in file name order
  src/app.ts       Routes and error handling
  src/orders.ts    Placing orders and changing their status
  src/products.ts  Catalog, cart pricing, row locking
  src/pricing.ts   Subtotal, shipping and total
  tests/           API tests against a real PostgreSQL database
client/
  src/pages/       Catalog, cart with checkout, order
  src/cart.ts      Cart state, saved in localStorage
```

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/products` | List products |
| POST | `/api/cart/quote` | Price a cart. Reserves nothing. |
| POST | `/api/orders` | Place an order |
| GET | `/api/orders/:id` | Get one order |
| PATCH | `/api/orders/:id/status` | Change the status |

Errors have the form `{ "code", "message", "details" }`.

## Technical decisions

**Prices come from the server.** The browser stores only product ids and quantities. It also sends the total the customer saw. If that differs from the current total, the order is rejected with `PRICE_CHANGED`, so nobody pays an amount they did not see.

**Placing an order is one transaction.** It locks the product rows with `SELECT ... FOR UPDATE`, checks stock, saves the order and its items, and reduces stock. If any step fails, nothing is saved. When two people buy the last item, the second waits for the first, then sees that stock is 0. Rows are always locked in id order, so two carts with the same products cannot deadlock. A `CHECK (stock >= 0)` in the database is the last safeguard.

**Retries do not create a second order.** Each checkout attempt has an idempotency key. If the same request arrives twice, for example after a network error, the server returns the first order.

**Order items keep their own name and price.** Later catalog changes do not alter old orders.

**Money is stored in whole cents**, which avoids floating point errors.

**Statuses:** `pending` can become `paid` or `cancelled`, and `paid` can become `shipped` or `cancelled`. Cancelling returns the items to stock.

## Assumptions and limits

- Shipping is $5.00, and free from $100.00. The assignment did not define how subtotal and total differ, so this rule is mine.
- Stock is taken when the order is placed, not when an item is added to the cart. Unpaid orders keep their stock until they are cancelled. A real shop would expire them.
- Payment is simulated with a button.
- There are no user accounts. Anyone who has an order's id can view it and change its status. A real shop would need authentication and an admin role for `shipped`.

## Use of AI

I used Claude to help write the code, tests and this README.
