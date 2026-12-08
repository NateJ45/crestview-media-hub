-- The leaders' email controls (docs/REFERENCE.md "Email controls"). App-owned. `email_controls`
-- holds what a leader changed about one kind of email; no row means on, at the built-in day and
-- hour. The Worker secret stays the master off. `email_send_now` is one row per "Send now" press:
-- the press only records the ask, the 5-minute pull sends it. Kinds and counts, never who got it.
CREATE TABLE email_controls (
	kind TEXT PRIMARY KEY,
	enabled INTEGER NOT NULL DEFAULT 1,
	day INTEGER,
	hour INTEGER,
	updated_at TEXT NOT NULL
);

CREATE TABLE email_send_now (
	id TEXT PRIMARY KEY,
	kind TEXT NOT NULL,
	at TEXT NOT NULL,
	state TEXT NOT NULL DEFAULT 'asked' CHECK (state IN ('asked', 'done', 'expired')),
	sent INTEGER NOT NULL DEFAULT 0,
	done_at TEXT
);
CREATE INDEX email_send_now_kind ON email_send_now (kind, at);
