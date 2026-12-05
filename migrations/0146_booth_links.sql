-- Booth links (2026-12-04, docs/REFERENCE.md "Booth bridge"). App-owned: the sync never touches them.
-- One row per booth product the bridge on the booth PC can read. Everything starts off; an
-- admin switches each on at /admin/setup/integrations. `mode` is what the hub may do with it:
-- 'read' only for now (control stays with Companion and the Stream Deck). `state` is the latest
-- status the bridge sent (a small checked JSON object: no slide words, audio, names or
-- addresses), written only while the link is on. `heard_at` is when the bridge last sent
-- anything for it, kept even while off so an admin can see the bridge works before switching on.
-- Booth IP addresses and secrets never go here: they live in the bridge's own config file on
-- the booth PC and in Worker secrets.
CREATE TABLE integrations (
	product TEXT PRIMARY KEY, -- 'obs', 'propresenter' or 'x32' (isBoothProduct)
	enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
	mode TEXT NOT NULL DEFAULT 'read' CHECK (mode IN ('read')),
	heard_at TEXT,
	state TEXT,
	state_at TEXT,
	updated_by TEXT,
	updated_at TEXT
);

INSERT INTO integrations (product) VALUES ('obs'), ('propresenter'), ('x32');

-- The stream's timeline from OBS (start, stop, recording, dropped frames), for the Sunday
-- recap's counts. `day` is the church's date. Only rows, never who; kept like the other logs.
CREATE TABLE booth_events (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL,
	day TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('stream-start', 'stream-stop', 'record-start', 'record-stop', 'drop')),
	n INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX booth_events_day ON booth_events (day, at);
