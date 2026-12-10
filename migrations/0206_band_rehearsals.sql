-- Band rehearsals (docs/REFERENCE.md "Worship band rota", "Rehearsals"). App-owned, written only by
-- src/lib/server/band-rehearsal.ts; archived, never deleted; audit rows carry ids only.
-- One rehearsal per band service at most (some Sundays have none): a date, an optional time, a
-- place and a short note. Its run order is a list of items: a song from the service's setlist
-- (read live, so a renamed song stays right) or a free item ("Sound check"). A seated band member
-- answers for themselves, one row per service and person.
CREATE TABLE band_rehearsals (
	service_key TEXT PRIMARY KEY,
	rehearsal_date TEXT NOT NULL,
	starts TEXT NOT NULL DEFAULT '',
	place TEXT NOT NULL DEFAULT '',
	note TEXT NOT NULL DEFAULT '',
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);

CREATE TABLE band_rehearsal_items (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	service_key TEXT NOT NULL,
	sort INTEGER NOT NULL DEFAULT 0,
	-- 'song' points at a band_setlist row; 'free' carries its own words in `title`.
	kind TEXT NOT NULL CHECK (kind IN ('song', 'free')),
	setlist_id INTEGER,
	title TEXT NOT NULL DEFAULT '',
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);
CREATE INDEX band_rehearsal_items_service ON band_rehearsal_items (service_key, sort);

CREATE TABLE band_rehearsal_answers (
	service_key TEXT NOT NULL,
	rota TEXT NOT NULL,
	answer TEXT NOT NULL CHECK (answer IN ('yes', 'no')),
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	PRIMARY KEY (service_key, rota)
);
