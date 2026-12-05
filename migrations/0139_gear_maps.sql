-- Booth map (docs/BOOTH-MAP-PLAN.md, docs/REFERENCE.md "Gear, faults and panic cards"). App-owned: the rota
-- sync never touches these, nothing goes to the Sheet and no email is sent. Archive, never delete.
-- One live map per room. A box is a gear item (gear_id) or a plain label; a line is a signal
-- from one box to another. There are on purpose NO columns for serial numbers, passwords, IP
-- addresses or prices (the Gear rule).
CREATE TABLE gear_maps (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	room TEXT NOT NULL,
	width INTEGER NOT NULL,
	height INTEGER NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE UNIQUE INDEX gear_maps_room ON gear_maps (room) WHERE archived_at IS NULL;

CREATE TABLE gear_map_boxes (
	id TEXT PRIMARY KEY,
	map_id TEXT NOT NULL REFERENCES gear_maps (id),
	gear_id TEXT NOT NULL DEFAULT '',
	label TEXT NOT NULL DEFAULT '',
	x INTEGER NOT NULL,
	y INTEGER NOT NULL,
	w INTEGER NOT NULL,
	h INTEGER NOT NULL,
	archived_at TEXT
);
CREATE INDEX gear_map_boxes_map ON gear_map_boxes (map_id, archived_at);
CREATE INDEX gear_map_boxes_gear ON gear_map_boxes (gear_id) WHERE gear_id <> '';

CREATE TABLE gear_map_lines (
	id TEXT PRIMARY KEY,
	map_id TEXT NOT NULL REFERENCES gear_maps (id),
	from_box TEXT NOT NULL,
	to_box TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('audio', 'video', 'network', 'power', 'other')),
	label TEXT NOT NULL DEFAULT '',
	archived_at TEXT
);
CREATE INDEX gear_map_lines_map ON gear_map_lines (map_id, archived_at);

-- One photo per gear item: `media:<id>` from the media library, or empty (the kind's icon shows).
-- Signed-in only; a gear photo shows equipment, never people.
ALTER TABLE gear ADD COLUMN photo TEXT NOT NULL DEFAULT '';
