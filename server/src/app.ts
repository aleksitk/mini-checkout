import express, { type ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import type { Db } from "./db.js";
import { ApiError } from "./errors.js";
import { createOrder, getOrder, updateOrderStatus } from "./orders.js";
import { listProducts, quoteCart } from "./products.js";
import { createOrderBody, orderId, quoteBody, updateStatusBody } from "./schemas.js";

export function createApp(db: Db) {
  const app = express();
  app.use(express.json({ limit: "50kb" }));

  // Express 5 passes errors from async handlers to the error handler below.
  app.get("/api/products", async (_req, res) => {
    res.json(await listProducts(db));
  });

  app.post("/api/cart/quote", async (req, res) => {
    const { items } = quoteBody.parse(req.body);
    res.json(await quoteCart(db, items));
  });

  app.post("/api/orders", async (req, res) => {
    const { order, created } = await createOrder(db, createOrderBody.parse(req.body));
    res.status(created ? 201 : 200).json(order);
  });

  app.get("/api/orders/:id", async (req, res) => {
    res.json(await getOrder(db, orderId.parse(req.params.id)));
  });

  app.patch("/api/orders/:id/status", async (req, res) => {
    const { status } = updateStatusBody.parse(req.body);
    res.json(await updateOrderStatus(db, orderId.parse(req.params.id), status));
  });

  app.use((_req, _res, next) => next(new ApiError(404, "NOT_FOUND", "Not found")));
  app.use(errorHandler);
  return app;
}

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));
    res.status(400).json({ code: "VALIDATION_ERROR", message: details[0]?.message ?? "Invalid request", details });
  } else if (error instanceof ApiError) {
    res.status(error.status).json({ code: error.code, message: error.message, details: error.details });
  } else if (error?.type === "entity.parse.failed" || error?.type === "entity.too.large") {
    res.status(error.status).json({ code: "BAD_REQUEST", message: "The request body could not be read" });
  } else {
    console.error(error);
    res.status(500).json({ code: "INTERNAL_ERROR", message: "Something went wrong on our side" });
  }
};
