CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  laundry_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  received_date TEXT NOT NULL,
  laundry_type TEXT NOT NULL,
  weight REAL NOT NULL CHECK (weight >= 0.1 AND weight <= 160),
  price REAL NOT NULL DEFAULT 0 CHECK (price >= 0),
  notes TEXT NOT NULL DEFAULT '',
  picked_up INTEGER NOT NULL DEFAULT 0 CHECK (picked_up IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_picked_up ON orders(picked_up);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
