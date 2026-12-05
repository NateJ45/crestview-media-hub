-- Licensing (docs/REFERENCE.md "Licensing"). App-owned: nothing goes to the Sheet, nobody is emailed,
-- nothing is deleted (archived_at). No lyrics, no prices, no account numbers, logins or keys.

-- A song the team has sung. The title as the leader typed it or as the order of worship printed
-- it; writers as given; the CCLI song number when known. `covered` is whether the streaming
-- licence covers it: 'yes', 'no' or 'unchecked' (not checked is neutral, never a fault).
CREATE TABLE songs (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	title_key TEXT NOT NULL,
	writers TEXT NOT NULL DEFAULT '',
	ccli_number TEXT NOT NULL DEFAULT '',
	covered TEXT NOT NULL DEFAULT 'unchecked' CHECK (covered IN ('yes', 'no', 'unchecked')),
	created_at TEXT NOT NULL,
	created_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	archived_at TEXT
);
-- One live song per normalised title.
CREATE UNIQUE INDEX songs_live_title ON songs (title_key) WHERE archived_at IS NULL;

-- One use: a song at a service on a date. `streamed` and `recorded` are 0 or 1 each. `source` is
-- who wrote the row: 'leader' (typed), 'order' (taken from the stored order of worship and
-- confirmed by a leader) or 'planning-center' (the Planning Center read, when it is switched on).
CREATE TABLE song_uses (
	id TEXT PRIMARY KEY,
	song_id TEXT NOT NULL REFERENCES songs (id),
	service_date TEXT NOT NULL,
	service TEXT NOT NULL,
	streamed INTEGER NOT NULL DEFAULT 0 CHECK (streamed IN (0, 1)),
	recorded INTEGER NOT NULL DEFAULT 0 CHECK (recorded IN (0, 1)),
	source TEXT NOT NULL DEFAULT 'leader' CHECK (source IN ('leader', 'order', 'planning-center')),
	created_at TEXT NOT NULL,
	created_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	archived_at TEXT
);
CREATE UNIQUE INDEX song_uses_live ON song_uses (song_id, service_date, service)
	WHERE archived_at IS NULL;
CREATE INDEX song_uses_date ON song_uses (service_date);

-- The team's licences and subscriptions. `kept_by` is a role in words ("Media head"), never a
-- person's name; `link` is the provider's public page. Never a price, account number or login.
CREATE TABLE licences (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	covers TEXT NOT NULL DEFAULT '',
	renews_on TEXT NOT NULL DEFAULT '',
	kept_by TEXT NOT NULL DEFAULT '',
	link TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	created_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	archived_at TEXT
);
