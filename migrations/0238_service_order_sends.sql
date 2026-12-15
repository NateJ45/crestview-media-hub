-- Sending the order of service (docs/SERVICE-PAGE-PLAN.md section 4 "The send", slice 9).
-- Written only by src/lib/server/order-sends.ts. Not in SHARED_TABLES: both hold people.
--
-- service_order_sends: one row per press of "Send" by a leader with worship.manage. The row is the
-- whole decision: `items` is exactly what was sent, `people` the person keys as the leader reviewed
-- them (never an address), `recipients` their count. The 5-minute pull emails those people
-- (order-mail.ts) and only ever reads rows a leader's press wrote; nothing creates a row by itself.
-- A press twice for the same version of the order is one row (the unique index), and "Cancel" works
-- until the pull starts it (`started_at`). Fail closed: `mail_on` records that every switch was on at
-- the press (a row made any other way reads 0 and is never delivered), and a row the pull may no
-- longer deliver (not picked up in 30 minutes, the service passed, the order changed, a switch went
-- off, a test press with test mode gone) is stopped (`stopped_at`, `stop_reason`), never sent later.
-- Never deleted: the rows are the history.
CREATE TABLE service_order_sends (
	id TEXT PRIMARY KEY,
	service_id TEXT NOT NULL,
	service TEXT NOT NULL,
	order_version INTEGER NOT NULL,
	items TEXT NOT NULL,
	people TEXT NOT NULL DEFAULT '[]',
	recipients INTEGER NOT NULL DEFAULT 0,
	note TEXT NOT NULL DEFAULT '',
	test INTEGER NOT NULL DEFAULT 0,
	mail_on INTEGER NOT NULL DEFAULT 0,
	by_person TEXT NOT NULL,
	at TEXT NOT NULL,
	started_at TEXT,
	done_at TEXT,
	cancelled_at TEXT,
	stopped_at TEXT,
	stop_reason TEXT
);
CREATE UNIQUE INDEX service_order_sends_once
	ON service_order_sends (service_id, service, order_version) WHERE cancelled_at IS NULL AND stopped_at IS NULL;
CREATE INDEX service_order_sends_open
	ON service_order_sends (at) WHERE done_at IS NULL AND cancelled_at IS NULL AND stopped_at IS NULL;
CREATE INDEX service_order_sends_service ON service_order_sends (service_id, service, at);

-- "Always include" and "Never include" for the order email, kept between weeks. A person key (a
-- rota name or guest:<sign-in id>), never an address. Ended rows stay as history; one live row a
-- person. Empty until a leader fills it in the hub.
CREATE TABLE service_order_people (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	person TEXT NOT NULL,
	mode TEXT NOT NULL CHECK (mode IN ('always', 'never')),
	by_person TEXT NOT NULL,
	at TEXT NOT NULL,
	ended_at TEXT
);
CREATE UNIQUE INDEX service_order_people_live
	ON service_order_people (lower(person)) WHERE ended_at IS NULL;
