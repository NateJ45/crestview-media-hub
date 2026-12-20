-- The planner's document as the order, and telling people when an order changes
-- (docs/FEATURE-RULES.md "The document as the order" and "When the order changes").

-- What each order last took from a file, so a newer file offers only what it changed. Files that
-- came at or before settled_at offer nothing. Written by order-fill.ts, never by hand.
CREATE TABLE service_order_docs (
  service_id TEXT NOT NULL,
  service TEXT NOT NULL,
  -- The worship_docs row last compared; '' = none had come.
  doc_id TEXT NOT NULL DEFAULT '',
  -- What that file said, item by item, with the order's item ids (JSON); NULL = not taken from a file.
  base TEXT,
  -- Differences already used or turned down while others wait (JSON list of keys).
  done TEXT NOT NULL DEFAULT '[]',
  -- Lines that could not be placed and a leader left out (JSON list of ids).
  dropped TEXT NOT NULL DEFAULT '[]',
  settled_at TEXT NOT NULL,
  settled_by TEXT NOT NULL,
  PRIMARY KEY (service_id, service)
);

-- Orders already started have settled with every file that has come so far: nothing new is offered
-- or changed on them by this release. service_orders itself is not touched.
INSERT INTO service_order_docs (service_id, service, doc_id, settled_at, settled_by)
SELECT service_id, service, CASE WHEN source = 'document' THEN source_ref ELSE '' END,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'Hub'
FROM service_orders;

-- One change of a shown order people are told about. It points at two lines of the order's history
-- (what was shown before, what is shown now), so what changed is worked out in one place. Starts
-- empty: nothing shown before this release is ever announced.
CREATE TABLE service_order_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_id TEXT NOT NULL,
  service TEXT NOT NULL,
  date TEXT NOT NULL,
  from_history INTEGER NOT NULL,
  to_history INTEGER NOT NULL,
  -- 1 = made after the late hour: marked on the order, and people are asked to press "Seen it".
  late INTEGER NOT NULL DEFAULT 0,
  -- Who pressed "Show" (JSON list of person keys): they are not told about their own change.
  by_people TEXT NOT NULL DEFAULT '[]',
  opened_at TEXT NOT NULL,
  at TEXT NOT NULL,
  -- People hear once this has passed, so changes close together are one alert.
  settles_at TEXT NOT NULL
);
CREATE INDEX service_order_alerts_date ON service_order_alerts (date, settles_at);

-- "Seen it" for a late change, against the version seen: a further change asks again.
CREATE TABLE service_order_seen (
  alert_id INTEGER NOT NULL,
  person TEXT NOT NULL,
  to_history INTEGER NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (alert_id, person)
);
