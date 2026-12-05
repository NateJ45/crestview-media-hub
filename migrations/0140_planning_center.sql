-- Planning Center Services plans read into the worship order (src/lib/server/planning-center.ts,
-- docs/REFERENCE.md "Planning Center"). App-owned: nothing goes to the Sheet, and Planning Center's team
-- schedules are never read (the Sheet stays master for the AV rota). Built switched off:
-- pco_settings starts empty, which means off, and nothing runs without the Worker secrets.

-- The one switch (worship.planning, admins), which service type is which of our services, and
-- how the last fetch went. Service type names only: never a person.
CREATE TABLE pco_settings (
	id INTEGER PRIMARY KEY, -- always 1
	mode TEXT NOT NULL DEFAULT 'off', -- 'on' or 'off'
	traditional_type TEXT, -- Planning Center service type id; null = worked out from the name
	contemporary_type TEXT,
	types TEXT NOT NULL DEFAULT '[]', -- [{id, name}] as last fetched
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	pulled_at TEXT, -- last fetch started (a claim, so two pulls do not both fetch)
	ok_at TEXT, -- last fetch that finished
	problem TEXT -- the last fetch's problem in plain words; null when it worked
);

-- One plan per row, mirrored from Planning Center: titles, lengths and order only. Never the
-- people on it, notes, descriptions, lyrics or attachments.
CREATE TABLE pco_plans (
	plan_id TEXT PRIMARY KEY,
	service_type_id TEXT NOT NULL,
	service TEXT NOT NULL, -- 'Traditional' or 'Contemporary'
	sunday TEXT NOT NULL, -- the plan's first time, church time zone (YYYY-MM-DD)
	sort_date TEXT NOT NULL,
	title TEXT NOT NULL DEFAULT '',
	series TEXT NOT NULL DEFAULT '',
	items TEXT NOT NULL, -- [{title, type, length, position}] in plan order
	plan_updated_at TEXT NOT NULL,
	fetched_at TEXT NOT NULL
);
CREATE INDEX pco_plans_day ON pco_plans (sunday, service);
