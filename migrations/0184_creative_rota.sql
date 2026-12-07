-- The Creative rota in the hub (docs/CREATIVE-SPLIT-PLAN.md step 5, docs/REFERENCE.md "Creative
-- rota in the hub", 2026-12-06). App-owned: the rota sync never empties these, and the daily backup
-- picks them up with no change (docs/BACKUPS.md). While the Worker secret CREATIVE_IN_HUB is off,
-- the 5-minute pull copies the Sheet's Roster S, Schedule L:M and Training G:H into them
-- (creative-rota.ts `importCreative`, idempotent); once it is on, the pull stops copying and the
-- hub is the only writer. Archive, never delete. Audit rows carry ids only, never a name or email.

-- Who is on the Creative rota (Roster S), by rota name. Taken off = archived_at set, never deleted.
CREATE TABLE creative_members (
	rota TEXT PRIMARY KEY,
	since TEXT NOT NULL,
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);

-- The contact record for a Creative-only person (answer 16): rota name, full name, email. Never a
-- phone (the profile's own sharing switches cover that). The AV Roster stays the record for anyone
-- with a Roster row; the overlay only adds people the Roster does not have.
CREATE TABLE creative_contacts (
	rota TEXT PRIMARY KEY,
	full TEXT NOT NULL,
	email TEXT NOT NULL DEFAULT '',
	archived_at TEXT,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);
CREATE UNIQUE INDEX creative_contacts_email ON creative_contacts (lower(email))
	WHERE email <> '' AND archived_at IS NULL;

-- Photo and Video on a Sunday row (Schedule L:M), keyed by the Sheet's row id. `person` is a rota
-- name, '' (nobody) or '—' (not needed). Changed only by one guarded write naming what it leaves.
CREATE TABLE creative_slots (
	service_id TEXT NOT NULL,
	date TEXT NOT NULL,
	slot TEXT NOT NULL CHECK (slot IN ('photo', 'video')),
	person TEXT NOT NULL DEFAULT '',
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	PRIMARY KEY (service_id, slot)
);
CREATE INDEX creative_slots_date ON creative_slots (date);

-- Photo and Video training marks (Training G:H), keyed by the Training tab's full name. Up only
-- once the hub writes (Not trained, Training, Trained).
CREATE TABLE creative_marks (
	name TEXT NOT NULL,
	job TEXT NOT NULL CHECK (job IN ('photo', 'video')),
	value TEXT NOT NULL DEFAULT 'Not trained',
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	PRIMARY KEY (name, job)
);

-- The overlap check: the pull's last comparison of the Sheet's (frozen) Creative columns with
-- these tables. One row (id 1); read only by the Creative Today. Never written from a page.
-- `hub_since`: the first pull that saw the switch on. Once set, the import never runs again, even
-- with the switch off, so going back can never copy the Sheet's stale columns over hub edits
-- (docs/SWITCH.md "Creative rota in the hub", "Going back").
CREATE TABLE creative_overlap (
	id INTEGER PRIMARY KEY,
	checked_at TEXT NOT NULL,
	total INTEGER NOT NULL DEFAULT 0,
	diffs TEXT NOT NULL DEFAULT '[]',
	hub_since TEXT
);
