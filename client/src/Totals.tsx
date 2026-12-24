import { formatMoney } from "./format";

interface Props {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

export function Totals({ subtotalCents, shippingCents, totalCents }: Props) {
  return (
    <dl className="totals">
      <div><dt>Subtotal</dt><dd>{formatMoney(subtotalCents)}</dd></div>
      <div><dt>Shipping</dt><dd>{shippingCents === 0 ? "Free" : formatMoney(shippingCents)}</dd></div>
      <div className="grand"><dt>Total</dt><dd>{formatMoney(totalCents)}</dd></div>
    </dl>
  );
}
