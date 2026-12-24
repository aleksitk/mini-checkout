import { describe, expect, it } from "vitest";
import { calculateTotals } from "../src/pricing.js";

describe("calculateTotals", () => {
  it("adds up the lines and the shipping fee", () => {
    const lines = [
      { unitPriceCents: 1999, quantity: 3 },
      { unitPriceCents: 650, quantity: 1 },
    ];
    expect(calculateTotals(lines)).toEqual({ subtotalCents: 6647, shippingCents: 500, totalCents: 7147 });
  });

  it("ships free from exactly 100.00", () => {
    expect(calculateTotals([{ unitPriceCents: 9999, quantity: 1 }]).shippingCents).toBe(500);
    expect(calculateTotals([{ unitPriceCents: 10000, quantity: 1 }]).shippingCents).toBe(0);
  });

  it("charges nothing for an empty cart", () => {
    expect(calculateTotals([]).totalCents).toBe(0);
  });
});
