-- Money is stored in whole cents to avoid floating point rounding.

CREATE TABLE products (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text    NOT NULL UNIQUE,
  description text    NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents > 0),
  stock       integer NOT NULL CHECK (stock >= 0)
);

CREATE TABLE orders (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key uuid        NOT NULL UNIQUE,
  customer_name   text        NOT NULL,
  customer_email  text        NOT NULL,
  address         text        NOT NULL,
  status          text        NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
  subtotal_cents  integer     NOT NULL CHECK (subtotal_cents >= 0),
  shipping_cents  integer     NOT NULL CHECK (shipping_cents >= 0),
  total_cents     integer     NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (total_cents = subtotal_cents + shipping_cents)
);

-- Name and price are copied from the product when the order is placed,
-- so later catalog changes do not rewrite order history.
CREATE TABLE order_items (
  order_id         uuid    NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id       integer NOT NULL REFERENCES products (id),
  product_name     text    NOT NULL,
  unit_price_cents integer NOT NULL CHECK (unit_price_cents > 0),
  quantity         integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (order_id, product_id)
);
