-- The worship band rota in the hub (foundations, dark behind the hub setting `bandRota`).
-- App-owned: the rota sync never empties these and the daily backup picks them up with no change.
-- Only src/lib/server/band-rota.ts writes them. Archive, never delete. Audit rows carry ids only.
-- Never a phone or any contact here: a person's contact record stays the Roster's. `service_key` is
-- `<av service id>:<cont|trad|special-slug>` (src/lib/band.ts `serviceKey`).

-- The mirror's people rows carry the flag so sign-in and the team directory read it like
-- creative_rota (the pull's overlayBand sets it; MIRROR_SHAPE is raised with this migration).
ALTER TABLE people ADD COLUMN band_rota INTEGER NOT NULL DEFAULT 0;

-- Who is on the band rota, by rota name. Taken off = archived_at set.
CREATE TABLE band_members (
	rota TEXT PRIMARY KEY,
	since TEXT NOT NULL,
	archived_at TEXT,
	max_per_month TEXT NOT NULL DEFAULT '',
	services TEXT NOT NULL DEFAULT '',
	note TEXT NOT NULL DEFAULT '',
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);

-- The editable list of positions. Defaults live in code; a row here replaces the default of the
-- same id (a leader renames or reorders) and a new id adds one.
CREATE TABLE band_positions (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('lead', 'voice', 'instrument')),
	sort INTEGER NOT NULL DEFAULT 0,
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);

-- What a person plays or sings, and how well. One row per person and position.
CREATE TABLE band_skills (
	rota TEXT NOT NULL,
	position_id TEXT NOT NULL,
	level TEXT NOT NULL CHECK (level IN ('learning', 'plays', 'leads')),
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	PRIMARY KEY (rota, position_id)
);

-- The usual band for a kind of service: one row per (kind, position). `needed` is how many seats,
-- `optional` marks a seat that is nice to have. A kind with no rows uses the code default.
CREATE TABLE band_templates (
	kind TEXT NOT NULL CHECK (kind IN ('cont', 'trad', 'special')),
	position_id TEXT NOT NULL,
	needed INTEGER NOT NULL DEFAULT 1 CHECK (needed >= 0),
	optional INTEGER NOT NULL DEFAULT 0,
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	PRIMARY KEY (kind, position_id)
);

-- A band service: the AV Sunday (or special) it sits beside and whether the band is needed.
CREATE TABLE band_services (
	service_key TEXT PRIMARY KEY,
	service_id TEXT NOT NULL,
	date TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('cont', 'trad', 'special')),
	name TEXT NOT NULL DEFAULT '',
	needed INTEGER NOT NULL DEFAULT 1,
	call_time TEXT NOT NULL DEFAULT '',
	rehearsal_at TEXT NOT NULL DEFAULT '',
	notes TEXT NOT NULL DEFAULT '',
	version INTEGER NOT NULL DEFAULT 1,
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);
CREATE INDEX band_services_date ON band_services (date);

-- A seat on a band service. `person` is a rota name or '' (open). Changed by one guarded write on
-- `version` naming what it leaves. One live row per (service, position, seat).
CREATE TABLE band_slots (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	service_key TEXT NOT NULL,
	position_id TEXT NOT NULL,
	seat INTEGER NOT NULL DEFAULT 1,
	person TEXT NOT NULL DEFAULT '',
	version INTEGER NOT NULL DEFAULT 1,
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);
CREATE UNIQUE INDEX band_slots_live ON band_slots (service_key, position_id, seat)
	WHERE archived_at IS NULL;
CREATE INDEX band_slots_person ON band_slots (person) WHERE archived_at IS NULL;

-- The setlist: songs in order, with key, tempo and links (https only, checked on save).
CREATE TABLE band_setlist (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	service_key TEXT NOT NULL,
	sort INTEGER NOT NULL DEFAULT 0,
	title TEXT NOT NULL,
	song_key TEXT NOT NULL DEFAULT '',
	bpm INTEGER,
	chart_url TEXT NOT NULL DEFAULT '',
	recording_url TEXT NOT NULL DEFAULT '',
	song_id INTEGER,
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);
CREATE INDEX band_setlist_service ON band_setlist (service_key, sort);

-- A singer's own key for one setlist row. One row per person and song.
CREATE TABLE band_singer_keys (
	setlist_id INTEGER NOT NULL,
	rota TEXT NOT NULL,
	song_key TEXT NOT NULL,
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	PRIMARY KEY (setlist_id, rota)
);

-- "I've learned the set": one row per person and service; untick archives it.
CREATE TABLE band_prep (
	service_key TEXT NOT NULL,
	rota TEXT NOT NULL,
	learned_at TEXT NOT NULL,
	archived_at TEXT,
	PRIMARY KEY (service_key, rota)
);

-- "I'll be there": one live row per person and service.
CREATE TABLE band_confirmations (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	service_key TEXT NOT NULL,
	rota TEXT NOT NULL,
	position_id TEXT NOT NULL,
	seat INTEGER NOT NULL DEFAULT 1,
	confirmed_at TEXT NOT NULL,
	archived_at TEXT
);
CREATE UNIQUE INDEX band_confirmations_live ON band_confirmations (service_key, rota)
	WHERE archived_at IS NULL;

-- "I can't make it": the person's own decline of a seat they hold.
CREATE TABLE band_declines (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	service_key TEXT NOT NULL,
	rota TEXT NOT NULL,
	position_id TEXT NOT NULL,
	seat INTEGER NOT NULL DEFAULT 1,
	declined_at TEXT NOT NULL,
	returned_at TEXT,
	archived_at TEXT
);
CREATE UNIQUE INDEX band_declines_live ON band_declines (service_key, rota, position_id, seat)
	WHERE archived_at IS NULL AND returned_at IS NULL;

-- "I can do this" on an open seat. One live offer per person per seat.
CREATE TABLE band_offers (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	slot_id INTEGER NOT NULL,
	rota TEXT NOT NULL,
	offered_at TEXT NOT NULL,
	withdrawn_at TEXT
);
CREATE UNIQUE INDEX band_offers_live ON band_offers (slot_id, rota) WHERE withdrawn_at IS NULL;

-- A swap between two seats. Nothing changes until a leader approves.
CREATE TABLE band_swaps (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	slot_id INTEGER NOT NULL,
	with_slot_id INTEGER NOT NULL,
	asked_by TEXT NOT NULL,
	state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'approved', 'kept', 'lapsed')),
	asked_at TEXT NOT NULL,
	decided_at TEXT,
	decided_by TEXT
);
CREATE UNIQUE INDEX band_swaps_open ON band_swaps (slot_id, with_slot_id) WHERE state = 'open';

-- Quarterly check-in answers: services, how often, positions wanted, a note. Never a contact.
CREATE TABLE band_forms (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	rota TEXT NOT NULL,
	kind TEXT NOT NULL DEFAULT 'checkin',
	answers TEXT NOT NULL DEFAULT '{}',
	sent_at TEXT NOT NULL,
	archived_at TEXT
);
CREATE INDEX band_forms_rota ON band_forms (rota, sent_at);

-- Once-only mail claims for band emails (a guarded insert on `claim`).
CREATE TABLE band_mail (
	claim TEXT PRIMARY KEY,
	kind TEXT NOT NULL,
	claimed_at TEXT NOT NULL
);

-- What changed on a band service or seat: ids and words, never a name or an email.
CREATE TABLE band_history (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	service_key TEXT NOT NULL,
	slot_id INTEGER,
	kind TEXT NOT NULL,
	was_value TEXT NOT NULL DEFAULT '',
	now_value TEXT NOT NULL DEFAULT '',
	at TEXT NOT NULL,
	changed_by TEXT NOT NULL
);
CREATE INDEX band_history_service ON band_history (service_key, at);

-- The workspace switcher may now hold the worship band (migration 0162 allowed av and creative
-- only; SQLite cannot change a CHECK, so the table is rebuilt with its rows kept).
CREATE TABLE nav_team_new (
	person TEXT PRIMARY KEY,
	team TEXT NOT NULL CHECK (team IN ('av', 'creative', 'worship')),
	updated_at TEXT NOT NULL
);
INSERT INTO nav_team_new (person, team, updated_at) SELECT person, team, updated_at FROM nav_team;
DROP TABLE nav_team;
ALTER TABLE nav_team_new RENAME TO nav_team;
