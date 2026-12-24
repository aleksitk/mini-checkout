import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { getQuote, placeOrder, toItems, type OrderRequest, type Quote } from "../api";
import type { CartState } from "../cart";
import { formatMoney } from "../format";
import { Totals } from "../Totals";

export function CartPage({ cartState }: { cartState: CartState }) {
  const { cart, setQuantity, clear } = cartState;
  const navigate = useNavigate();
  const [quote, setQuote] = useState<Quote>();
  const [quoteIsCurrent, setQuoteIsCurrent] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [quoteError, setQuoteError] = useState("");
  const [orderError, setOrderError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const lastAttempt = useRef({ body: "", key: "" });

  // The server prices the cart after every change.
  useEffect(() => {
    let outdated = false;
    setQuoteIsCurrent(false);
    getQuote(cart).then(
      (next) => {
        if (outdated) return;
        setQuote(next);
        setQuoteIsCurrent(true);
        setQuoteError("");
        const known = new Set(next.lines.map((line) => line.productId));
        toItems(cart)
          .filter((item) => !known.has(item.productId))
          .forEach((item) => setQuantity(item.productId, 0));
      },
      (e: Error) => {
        if (!outdated) setQuoteError(e.message);
      },
    );
    return () => {
      outdated = true;
    };
  }, [cart, refresh]);

  /** Retrying the same order reuses its key. Any change makes it a new order. */
  function keyFor(request: OrderRequest): string {
    const body = JSON.stringify(request);
    if (lastAttempt.current.body !== body) {
      lastAttempt.current = { body, key: crypto.randomUUID() };
    }
    return lastAttempt.current.key;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote) return;
    const form = new FormData(event.currentTarget);
    const request: OrderRequest = {
      customer: {
        name: String(form.get("name")),
        email: String(form.get("email")),
        address: String(form.get("address")),
      },
      items: toItems(cart),
      expectedTotalCents: quote.totalCents,
    };

    setOrderError("");
    setSubmitting(true);
    try {
      const order = await placeOrder(request, keyFor(request));
      clear();
      navigate(`/orders/${order.id}`);
    } catch (e) {
      setOrderError((e as Error).message);
      setRefresh((n) => n + 1); // Stock or prices may have changed.
      setSubmitting(false);
    }
  }

  if (toItems(cart).length === 0 && !submitting) {
    return (
      <>
        <h1>Your cart is empty</h1>
        <p><Link to="/">Browse the shop</Link></p>
      </>
    );
  }
  if (!quote) {
    return quoteError ? <p className="error" role="alert">{quoteError}</p> : <p>Loading your cart…</p>;
  }

  const lines = quote.lines.filter((line) => cart[line.productId]);
  const error = orderError || quoteError;
  const hasShortage = lines.some((line) => cart[line.productId]! > line.stock);

  return (
    <>
      <h1>Your cart</h1>
      <div className="cart-layout">
        <ul className="lines">
          {lines.map((line) => {
            const quantity = cart[line.productId]!;
            return (
              <li key={line.productId} className="line">
                <div>
                  <h2>{line.name}</h2>
                  <p className="muted">{formatMoney(line.unitPriceCents)} each</p>
                  {quantity > line.stock && (
                    <p className="error">
                      {line.stock === 0 ? "Out of stock. Remove it to continue." : `Only ${line.stock} left. Lower the quantity.`}
                    </p>
                  )}
                </div>
                <div className="quantity">
                  <button
                    className="secondary"
                    aria-label={`Decrease quantity of ${line.name}`}
                    disabled={quantity <= 1}
                    onClick={() => setQuantity(line.productId, quantity - 1)}
                  >
                    −
                  </button>
                  <output aria-label={`Quantity of ${line.name}`}>{quantity}</output>
                  <button
                    className="secondary"
                    aria-label={`Increase quantity of ${line.name}`}
                    disabled={quantity >= line.stock}
                    onClick={() => setQuantity(line.productId, quantity + 1)}
                  >
                    +
                  </button>
                </div>
                <p className="line-total">{formatMoney(line.unitPriceCents * quantity)}</p>
                <button
                  className="link"
                  aria-label={`Remove ${line.name}`}
                  onClick={() => setQuantity(line.productId, 0)}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>

        <form className="checkout" onSubmit={submit}>
          <h2>Checkout</h2>
          <label>Full name<input name="name" autoComplete="name" required maxLength={200} /></label>
          <label>Email<input name="email" type="email" autoComplete="email" required maxLength={320} /></label>
          <label>Delivery address<textarea name="address" autoComplete="street-address" rows={2} required maxLength={500} /></label>
          <Totals {...quote} />
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" disabled={submitting || !quoteIsCurrent || hasShortage}>
            {submitting ? "Placing order…" : "Place order"}
          </button>
        </form>
      </div>
    </>
  );
}
