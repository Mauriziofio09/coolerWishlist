-- Prices are integers in Rappen/cents. Times are ISO 8601 strings in UTC.

CREATE TABLE items (
  id              INTEGER PRIMARY KEY,
  url             TEXT NOT NULL,            -- cleaned link, opened and fetched
  canonical_url   TEXT NOT NULL UNIQUE,     -- duplicate detection
  title           TEXT NOT NULL,
  image_path      TEXT,
  shop            TEXT NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'CHF',
  current_price   INTEGER,
  target_price    INTEGER,
  target_armed    INTEGER NOT NULL DEFAULT 1,
  note            TEXT,
  status          TEXT NOT NULL DEFAULT 'ok'
                  CHECK (status IN ('ok', 'out_of_stock', 'check_failed')),
  last_checked_at TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE TABLE price_checks (
  id         INTEGER PRIMARY KEY,
  item_id    INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  price      INTEGER,
  currency   TEXT,
  in_stock   INTEGER,                       -- NULL = unknown
  status     TEXT NOT NULL
             CHECK (status IN ('ok', 'out_of_stock', 'check_failed', 'manual')),
  error      TEXT,
  checked_at TEXT NOT NULL
);
CREATE INDEX idx_price_checks_item ON price_checks(item_id, checked_at);

CREATE TABLE notifications (
  id         INTEGER PRIMARY KEY,
  item_id    INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  type       TEXT NOT NULL CHECK (type IN ('target', 'drop')),
  old_price  INTEGER,
  new_price  INTEGER NOT NULL,
  currency   TEXT NOT NULL,
  read_at    TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE push_subscriptions (
  id         INTEGER PRIMARY KEY,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings VALUES ('drop_threshold_percent', '10');
