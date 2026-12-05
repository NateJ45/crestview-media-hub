-- Gear and faults (docs/REFERENCE.md "Gear, faults and panic cards"). App-owned: the rota sync never
-- touches them, nothing here goes to the Sheet and no email is sent. Archive, never delete.
-- Panic cards are not here: they are `documents` rows of kind 'panic'.
--
-- gear.id is short and permanent: it is printed on stickers (/g/<id>). There are on purpose NO
-- columns for serial numbers, passwords, IP addresses or prices: those do not belong in the hub.
-- notes are for coordinators only and are never sent to a volunteer.
CREATE TABLE gear (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	kind TEXT NOT NULL,
	job TEXT NOT NULL DEFAULT '',
	room TEXT NOT NULL DEFAULT '',
	purpose TEXT NOT NULL DEFAULT '',
	guides TEXT NOT NULL DEFAULT '[]',
	state TEXT NOT NULL DEFAULT 'working' CHECK (state IN ('working', 'watch', 'out')),
	notes TEXT NOT NULL DEFAULT '',
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);

-- One row per thing that went wrong. gear_id is empty when no item was named; card and step say
-- which panic card was open and how far it got. happened_at is the church's wall-clock time
-- ("2026-11-29T10:42"); created_at is UTC. person is always the signed-in rota name.
CREATE TABLE faults (
	id TEXT PRIMARY KEY,
	gear_id TEXT REFERENCES gear (id),
	card TEXT NOT NULL DEFAULT '',
	step INTEGER,
	what TEXT NOT NULL,
	happened_at TEXT NOT NULL,
	service TEXT NOT NULL DEFAULT '' CHECK (service IN ('', 'Traditional', 'Contemporary')),
	stopping INTEGER NOT NULL CHECK (stopping IN (0, 1)),
	person TEXT NOT NULL,
	state TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'looking', 'fixed')),
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX faults_gear ON faults (gear_id, state);
CREATE INDEX faults_person ON faults (person, created_at);
CREATE INDEX faults_state ON faults (state, archived_at);
