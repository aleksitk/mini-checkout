import { describe, expect, it } from "vitest";
import { addOne, countItems, parseCart, setQuantity } from "./cart";

describe("cart", () => {
  it("adds a new product, then raises its quantity", () => {
    expect(addOne(addOne({}, 7), 7)).toEqual({ 7: 2 });
  });

  it("removes a product when its quantity reaches zero", () => {
    expect(setQuantity({ 7: 2, 8: 1 }, 7, 0)).toEqual({ 8: 1 });
  });

  it("does not change the cart it was given", () => {
    const cart = { 7: 1 };
    setQuantity(cart, 7, 5);
    expect(cart).toEqual({ 7: 1 });
  });

  it("counts every unit", () => {
    expect(countItems({ 7: 2, 8: 3 })).toBe(5);
  });

  it("survives a damaged saved cart", () => {
    expect(parseCart(null)).toEqual({});
    expect(parseCart("not json")).toEqual({});
    expect(parseCart("null")).toEqual({});
    expect(parseCart('{"7":2,"8":-1,"9":"x","abc":1}')).toEqual({ 7: 2 });
  });
});
