-- Gear upkeep schedule and wishlist (docs/REFERENCE.md "Gear, faults and panic cards"). App-owned: the rota
-- sync never touches these, nothing goes to the Sheet and no email is sent. Archive, never
-- delete. There are on purpose NO columns for prices, serial numbers, passwords or IP addresses.

-- A recurring job on one gear item (gear_id) or on a room (room, gear_id empty).
CREATE TABLE gear_upkeep (
	id TEXT PRIMARY KEY,
	gear_id TEXT NOT NULL DEFAULT '',
	room TEXT NOT NULL DEFAULT '',
	what TEXT NOT NULL,
	every_n INTEGER NOT NULL,
	every_unit TEXT NOT NULL,
	role TEXT NOT NULL DEFAULT '',
	howto TEXT NOT NULL DEFAULT '',
	guide TEXT NOT NULL DEFAULT '',
	last_done TEXT,
	last_done_by TEXT NOT NULL DEFAULT '',
	next_due TEXT NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX gear_upkeep_due ON gear_upkeep (next_due) WHERE archived_at IS NULL;

-- Each time someone marked one done (the log: when, by whom, an optional note).
CREATE TABLE gear_upkeep_done (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	upkeep_id TEXT NOT NULL REFERENCES gear_upkeep (id),
	done_on TEXT NOT NULL,
	person TEXT NOT NULL,
	note TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL
);
CREATE INDEX gear_upkeep_done_by_job ON gear_upkeep_done (upkeep_id, id);

-- Things the team would like to get. No price column.
CREATE TABLE gear_wishes (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	why TEXT NOT NULL DEFAULT '',
	priority TEXT NOT NULL,
	link TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'idea',
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);

-- One vote each; taking it back marks withdrawn_at, voting again clears it.
CREATE TABLE gear_wish_votes (
	wish_id TEXT NOT NULL REFERENCES gear_wishes (id),
	person TEXT NOT NULL,
	created_at TEXT NOT NULL,
	withdrawn_at TEXT,
	PRIMARY KEY (wish_id, person)
);
