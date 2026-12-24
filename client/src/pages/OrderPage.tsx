import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { getOrder, setOrderStatus, type Order, type OrderStatus } from "../api";
import { formatMoney } from "../format";
import { Totals } from "../Totals";

const statusText: Record<OrderStatus, string> = {
  pending: "Waiting for payment",
  paid: "Paid, preparing to ship",
  shipped: "Shipped",
  cancelled: "Cancelled",
};

export function OrderPage() {
  const { id = "" } = useParams();
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getOrder(id).then(setOrder, (e: Error) => setError(e.message));
  }, [id]);

  async function changeStatus(status: OrderStatus) {
    setBusy(true);
    setError("");
    try {
      setOrder(await setOrderStatus(id, status));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!order) {
    return error ? <p className="error" role="alert">{error}</p> : <p>Loading your order…</p>;
  }

  return (
    <div className="order">
      <h1>{order.status === "cancelled" ? "Order cancelled" : `Thank you, ${order.customerName}`}</h1>
      <p className="muted">Order {order.id}</p>
      <p><span className={`status ${order.status}`}>{statusText[order.status]}</span></p>
      <ul className="order-items">
        {order.items.map((item) => (
          <li key={item.productId}>
            <span>{item.quantity} × {item.name}</span>
            <span>{formatMoney(item.unitPriceCents * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <Totals {...order} />
      <p className="muted">Delivering to {order.address}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        {order.status === "pending" && (
          <button disabled={busy} onClick={() => changeStatus("paid")}>Simulate payment</button>
        )}
        {(order.status === "pending" || order.status === "paid") && (
          <button className="secondary" disabled={busy} onClick={() => changeStatus("cancelled")}>Cancel order</button>
        )}
        <Link to="/">Continue shopping</Link>
      </div>
    </div>
  );
}
