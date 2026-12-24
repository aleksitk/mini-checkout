import { z } from "zod";

export const cartItems = z
  .array(
    z.object({
      productId: z.number().int().positive().max(2_147_483_647),
      quantity: z.number().int().positive().max(1000),
    }),
  )
  .max(50)
  .refine((items) => new Set(items.map((item) => item.productId)).size === items.length, {
    message: "Each product may appear only once",
  });

export const quoteBody = z.object({ items: cartItems });

export const createOrderBody = z.object({
  // Made by the client once per checkout attempt, so a retry cannot order twice.
  idempotencyKey: z.uuid(),
  customer: z.object({
    name: z.string().trim().min(1, "Enter your name").max(200),
    email: z.email("Enter a valid email address").max(320),
    address: z.string().trim().min(1, "Enter a delivery address").max(500),
  }),
  items: cartItems.refine((items) => items.length > 0, { message: "The cart is empty" }),
  // The total the customer saw. It is only compared, never used as the price.
  expectedTotalCents: z.number().int().nonnegative(),
});

export const orderStatus = z.enum(["pending", "paid", "shipped", "cancelled"]);
export const updateStatusBody = z.object({ status: orderStatus });
export const orderId = z.uuid();

export type CartItem = z.infer<typeof cartItems>[number];
export type CreateOrderInput = z.infer<typeof createOrderBody>;
export type OrderStatus = z.infer<typeof orderStatus>;
