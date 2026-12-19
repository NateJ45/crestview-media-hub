-- Making and changing services (docs/REFERENCE.md "Making services"). Three new tables; no row
-- that exists is touched.

-- A service saved to start others from. No person's data: the order's "who leads" is left out.
CREATE TABLE service_templates (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	type TEXT NOT NULL CHECK (type IN ('trad', 'cont')),
	times TEXT NOT NULL DEFAULT '',
	place_id TEXT NOT NULL DEFAULT '',
	place_other TEXT NOT NULL DEFAULT '',
	counts TEXT NOT NULL DEFAULT '{}', -- JSON, job key to people
	items TEXT NOT NULL DEFAULT '[]', -- JSON, the order's items
	version INTEGER NOT NULL DEFAULT 1,
	retired_at TEXT,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL
);

-- One change of a service ("just this date" or "from now on"): what it was and what it became, so
-- it can be undone while nothing has moved since.
CREATE TABLE service_edits (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL,
	who TEXT NOT NULL,
	on_date TEXT NOT NULL,
	type TEXT NOT NULL DEFAULT '', -- a service type's key, or '' for a special service
	service_id TEXT NOT NULL DEFAULT '', -- the special service's row
	scope TEXT NOT NULL CHECK (scope IN ('date', 'later')),
	words TEXT NOT NULL,
	was TEXT NOT NULL,
	became TEXT NOT NULL DEFAULT '',
	undone_at TEXT,
	undone_by TEXT
);
CREATE INDEX service_edits_date ON service_edits (on_date);

-- Changes no other history keeps with their before and after: "be there by" times, and Photo and
-- Video. Read only by that team's leaders (docs/FEATURE-RULES.md "Service page").
CREATE TABLE service_history (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL,
	who TEXT NOT NULL,
	service_id TEXT NOT NULL,
	team TEXT NOT NULL,
	field TEXT NOT NULL, -- 'callTime', or a slot key
	old_value TEXT NOT NULL DEFAULT '',
	new_value TEXT NOT NULL DEFAULT ''
);
CREATE INDEX service_history_service ON service_history (service_id);
