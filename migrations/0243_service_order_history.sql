-- Change history for an order of service (docs/FEATURE-RULES.md "Order history"): one row for every
-- change, holding the whole list as it stood after it, so an earlier version can be put back. Saves
-- by one person close together share a row (service-orders.ts). Never lyrics: the list has no field
-- for them. Rows are never edited by hand and never deleted.
CREATE TABLE service_order_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_id TEXT NOT NULL,
  service TEXT NOT NULL,
  -- service_orders.version once the change was made.
  version INTEGER NOT NULL,
  -- start, save, share, unshare, archive, restore; kept = the list as it stood when history began.
  kind TEXT NOT NULL,
  items TEXT NOT NULL,
  by_name TEXT NOT NULL,
  -- When the first save in this row was made, and the last.
  started_at TEXT NOT NULL,
  at TEXT NOT NULL,
  UNIQUE (service_id, service, version)
);

INSERT INTO service_order_history (service_id, service, version, kind, items, by_name, started_at, at)
SELECT service_id, service, version, 'kept', items, updated_by, updated_at, updated_at
FROM service_orders;
