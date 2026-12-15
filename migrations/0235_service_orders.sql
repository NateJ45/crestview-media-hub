-- The order of service planned in the hub (docs/SERVICE-PAGE-PLAN.md section 4, slice 7). One row
-- per service and type. `items` is the working copy (only editors see it); `shared_items` is what
-- everyone reads, NULL until a leader shares it. Both are one JSON list, so a reorder is one
-- guarded write: every write is UPDATE ... WHERE version = ?. Written only by
-- src/lib/server/service-orders.ts. Never holds lyrics (src/lib/service-order.ts has no field for
-- them). Archived rows are kept, never deleted. Not in SHARED_TABLES: it changes by the minute.
CREATE TABLE service_orders (
	service_id TEXT NOT NULL,
	service TEXT NOT NULL,
	items TEXT NOT NULL DEFAULT '[]',
	shared_items TEXT,
	source TEXT NOT NULL DEFAULT 'usual',
	source_ref TEXT NOT NULL DEFAULT '',
	version INTEGER NOT NULL DEFAULT 1,
	shared_at TEXT,
	shared_by TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	archived_at TEXT,
	PRIMARY KEY (service_id, service)
);
CREATE INDEX service_orders_shared ON service_orders (shared_at) WHERE shared_items IS NOT NULL;
