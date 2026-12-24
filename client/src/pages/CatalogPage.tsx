import { useEffect, useState } from "react";
import { getProducts, type Product } from "../api";
import type { CartState } from "../cart";
import { formatMoney } from "../format";

export function CatalogPage({ cartState }: { cartState: CartState }) {
  const [products, setProducts] = useState<Product[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    getProducts().then(setProducts, (e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!products) return <p>Loading products…</p>;

  return (
    <>
      <h1>Coffee gear</h1>
      <ul className="catalog">
        {products.map((product) => {
          const inCart = cartState.cart[product.id] ?? 0;
          return (
            <li key={product.id} className="product">
              <h2>{product.name}</h2>
              <p className="muted">{product.description}</p>
              <p className="price">{formatMoney(product.priceCents)}</p>
              <p className={product.stock > 0 && product.stock <= 5 ? "stock low" : "stock"}>
                {stockLabel(product.stock)}
                {inCart > 0 && `, ${inCart} in your cart`}
              </p>
              <button
                disabled={inCart >= product.stock}
                onClick={() => cartState.add(product.id)}
                aria-label={`Add ${product.name} to cart`}
              >
                Add to cart
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function stockLabel(stock: number): string {
  if (stock === 0) return "Out of stock";
  return stock <= 5 ? `Only ${stock} left` : "In stock";
}
