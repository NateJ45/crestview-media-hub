-- Synced copy of the rota Sheet (docs/sheet-contract.md, contract v1).
-- Every table except checklist_ticks and audit is replaced on each sync:
-- the Sheet is the master, so D1 never holds rota data the Sheet does not.

-- Roster tab. Phone numbers and Roster notes are never sent, so never stored.
CREATE TABLE people (
	rota TEXT PRIMARY KEY,
	full TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT '',
	email TEXT NOT NULL DEFAULT '',
	services TEXT NOT NULL DEFAULT '',
	max_per_month TEXT NOT NULL DEFAULT '',
	best TEXT NOT NULL DEFAULT '',
	pref_never TEXT NOT NULL DEFAULT '',
	pref_not_running TEXT NOT NULL DEFAULT '',
	pref_with TEXT NOT NULL DEFAULT '',
	pref_not_with TEXT NOT NULL DEFAULT '',
	pref_fav TEXT NOT NULL DEFAULT '',
	until TEXT,
	colour TEXT NOT NULL DEFAULT '',
	sort INTEGER NOT NULL
);
CREATE INDEX people_email ON people (lower(email));

-- Schedule tab, one row per service row. Slot values: a rota name,
-- '' = needed, '—' = not needed.
CREATE TABLE services (
	id TEXT PRIMARY KEY,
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
	sort INTEGER NOT NULL
);
CREATE INDEX services_date ON services (date);

-- Schedule H, one row per name.
CREATE TABLE away (
	service_id TEXT NOT NULL,
	person TEXT NOT NULL,
	PRIMARY KEY (service_id, person)
);
CREATE INDEX away_person ON away (person);

-- Draft Rota tab: read-only in the app, same shape as services.
CREATE TABLE draft (
	id TEXT PRIMARY KEY,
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
	away TEXT NOT NULL DEFAULT '[]', -- JSON array of rota names
	sort INTEGER NOT NULL
);

-- Training tab A:F.
CREATE TABLE training (
	name TEXT PRIMARY KEY,
	camera TEXT NOT NULL DEFAULT '',
	sound TEXT NOT NULL DEFAULT '',
	pro TEXT NOT NULL DEFAULT '',
	stream TEXT NOT NULL DEFAULT '',
	note TEXT NOT NULL DEFAULT '',
	sort INTEGER NOT NULL
);

-- Checklists tab, rows 4+.
CREATE TABLE checklists (
	service TEXT NOT NULL,
	role TEXT NOT NULL,
	minutes INTEGER,
	steps TEXT NOT NULL DEFAULT '[]', -- JSON array of strings
	link TEXT NOT NULL DEFAULT '',
	sort INTEGER NOT NULL,
	PRIMARY KEY (service, role)
);

-- Problem, Join, Swap and Change logs, newest first (pos 0 = newest).
CREATE TABLE logs (
	kind TEXT NOT NULL, -- problems | joins | swaps | changes
	pos INTEGER NOT NULL,
	data TEXT NOT NULL, -- the entry as JSON
	PRIMARY KEY (kind, pos)
);

-- contract, version, pulledAt, setup (JSON), choices (JSON).
CREATE TABLE meta (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL
);

-- App-owned: survives every sync. step is "<service>|<role>|<index>".
CREATE TABLE checklist_ticks (
	person TEXT NOT NULL,
	service_id TEXT NOT NULL,
	step TEXT NOT NULL,
	ticked_at TEXT NOT NULL,
	PRIMARY KEY (person, service_id, step)
);

-- App-owned: syncs and actions sent to the Sheet.
CREATE TABLE audit (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL,
	who TEXT NOT NULL,
	action TEXT NOT NULL,
	detail TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX audit_at ON audit (at);
