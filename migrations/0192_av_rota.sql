-- The AV rota in the hub, step A1 (docs/ROTA-MASTER-PLAN.md section 3a, docs/REFERENCE.md "AV rota
-- in the hub", 2026-12-08). App-owned: the rota sync never empties these and the daily backup picks
-- them up with no change (docs/BACKUPS.md). While the Worker secret AV_IN_HUB is absent the pull
-- copies the Sheet into them (src/lib/server/av-rota.ts) and compares. Nothing reads them in any
-- screen yet. Archive, never delete. Never a phone or the Roster notes.

-- One Schedule row (columns B to G, I, J, K), past ones included, keyed by the Sheet's row id.
CREATE TABLE av_sundays (
	service_id TEXT PRIMARY KEY,
	date TEXT NOT NULL,
	special INTEGER NOT NULL DEFAULT 0,
	note TEXT NOT NULL DEFAULT '',
	trad_stream TEXT NOT NULL DEFAULT '',
	trad_sound TEXT NOT NULL DEFAULT '',
	trad_pro TEXT NOT NULL DEFAULT '',
	trad_camera TEXT NOT NULL DEFAULT '',
	cont_sound TEXT NOT NULL DEFAULT '',
	cont_pro TEXT NOT NULL DEFAULT '',
	standby TEXT NOT NULL DEFAULT '',
	learning TEXT NOT NULL DEFAULT '',
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	archived_at TEXT
);
CREATE INDEX av_sundays_date ON av_sundays (date);

-- The Roster fields the hub uses, by rota name. Wishes are Roster K to R.
CREATE TABLE av_people (
	rota TEXT PRIMARY KEY,
	full TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT '',
	until TEXT NOT NULL DEFAULT '',
	email TEXT NOT NULL DEFAULT '',
	services TEXT NOT NULL DEFAULT '',
	max_per_month TEXT NOT NULL DEFAULT '',
	best TEXT NOT NULL DEFAULT '',
	pref_never TEXT NOT NULL DEFAULT '',
	pref_not_running TEXT NOT NULL DEFAULT '',
	pref_with TEXT NOT NULL DEFAULT '',
	pref_not_with TEXT NOT NULL DEFAULT '',
	pref_fav TEXT NOT NULL DEFAULT '',
	guardian TEXT NOT NULL DEFAULT '',
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	archived_at TEXT
);

-- The four AV Training marks, by the Training tab's full name (Photo and Video: creative_marks).
CREATE TABLE av_training (
	name TEXT NOT NULL,
	job TEXT NOT NULL CHECK (job IN ('camera', 'sound', 'pro', 'stream')),
	value TEXT NOT NULL DEFAULT '',
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	archived_at TEXT,
	PRIMARY KEY (name, job)
);

-- Setup values: service1Name, service1Short, service1Before, service1After, the same for
-- service2, and swapDate.
CREATE TABLE av_setup (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL DEFAULT '',
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	archived_at TEXT
);

-- The Setup tab's special services table.
CREATE TABLE av_specials (
	service TEXT NOT NULL,
	when_text TEXT NOT NULL,
	times TEXT NOT NULL DEFAULT '',
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	archived_at TEXT,
	PRIMARY KEY (service, when_text)
);

-- Append only: one row per changed field, archive or return. The first copy of a row writes none.
-- Email and guardian values are not kept by the import (old and new stay NULL).
CREATE TABLE av_history (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL,
	who TEXT NOT NULL,
	source TEXT NOT NULL CHECK (source IN ('sheet', 'hub', 'form', 'system')),
	area TEXT NOT NULL CHECK (area IN ('sundays', 'people', 'training', 'setup', 'specials')),
	row_key TEXT NOT NULL,
	field TEXT NOT NULL,
	old_value TEXT,
	new_value TEXT
);
CREATE INDEX av_history_row ON av_history (area, row_key);

-- The pull's last comparison: counts only, never a name. One row (id 1). `clean_since`: the first
-- of the unbroken run of comparisons with no differences. `hub_since`: the first pull that saw
-- AV_IN_HUB on; once set the import never runs again.
CREATE TABLE av_overlap (
	id INTEGER PRIMARY KEY,
	checked_at TEXT NOT NULL,
	total INTEGER NOT NULL DEFAULT 0,
	sundays INTEGER NOT NULL DEFAULT 0,
	people INTEGER NOT NULL DEFAULT 0,
	training INTEGER NOT NULL DEFAULT 0,
	setup INTEGER NOT NULL DEFAULT 0,
	specials INTEGER NOT NULL DEFAULT 0,
	clean_since TEXT,
	hub_since TEXT
);
