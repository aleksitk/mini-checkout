import { useEffect } from "react";
import { Link, Route, Routes, useLocation } from "react-router";
import { countItems, useCart } from "./cart";
import { CartPage } from "./pages/CartPage";
import { CatalogPage } from "./pages/CatalogPage";
import { OrderPage } from "./pages/OrderPage";

export function App() {
  const cartState = useCart();
  const { pathname } = useLocation();

  // Open every page at the top, not at the previous page's scroll position.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <header className="site-header">
        <Link to="/" className="brand">Brew Supply</Link>
        <Link to="/cart" className="cart-link">
          Cart <span className="badge">{countItems(cartState.cart)}</span>
        </Link>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<CatalogPage cartState={cartState} />} />
          <Route path="/cart" element={<CartPage cartState={cartState} />} />
          <Route path="/orders/:id" element={<OrderPage />} />
          <Route path="*" element={<p>Page not found. <Link to="/">Back to the shop</Link></p>} />
        </Routes>
      </main>
    </>
  );
}
