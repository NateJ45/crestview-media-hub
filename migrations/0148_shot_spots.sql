-- Shot spots (docs/CREATIVE-TOOLS-PLAN.md part 1). App-owned, nothing to the Sheet, nothing
-- emailed. A shots map is a gear_maps row of kind 'shots' (migration 0143); each of its boxes is
-- a spot or a keep-clear area, and what makes it one is here, keyed by the box id. Places only:
-- never a person's name, and never who must not appear.
CREATE TABLE shot_spots (
	box_id TEXT PRIMARY KEY,
	map_id TEXT NOT NULL REFERENCES gear_maps (id),
	type TEXT NOT NULL DEFAULT 'spot' CHECK (type IN ('spot', 'keep-clear')),
	job TEXT NOT NULL DEFAULT 'both' CHECK (job IN ('photo', 'video', 'both')),
	lens TEXT NOT NULL DEFAULT '',
	light TEXT NOT NULL DEFAULT '',
	note TEXT NOT NULL DEFAULT '',
	-- JSON array of up to three library ids; only public-ready ones are ever drawn.
	samples TEXT NOT NULL DEFAULT '[]',
	-- Comma list of SPOT_TAGS ids.
	tags TEXT NOT NULL DEFAULT '',
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
CREATE INDEX shot_spots_map ON shot_spots (map_id);

-- The spots a leader picked for a shoot ("Where to stand"). Archive, never delete.
CREATE TABLE shoot_spots (
	id TEXT PRIMARY KEY,
	shoot_id TEXT NOT NULL REFERENCES shoots (id),
	box_id TEXT NOT NULL,
	added_by TEXT NOT NULL,
	added_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE UNIQUE INDEX shoot_spots_live ON shoot_spots (shoot_id, box_id) WHERE archived_at IS NULL;
CREATE INDEX shoot_spots_box ON shoot_spots (box_id) WHERE archived_at IS NULL;
