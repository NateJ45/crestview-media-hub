-- Shoot day (docs/SHOOT-DAY-PLAN.md parts 1 to 4). App-owned: the rota sync never touches it,
-- nothing goes to the Sheet and no email is sent. Archive, never delete.
--
-- Shared shot ticks: one row per shoot and shot key while it is ticked. A person holding a live
-- claim on the shoot ticks (the guarded INSERT is in src/lib/server/shot-ticks.ts) and unticking
-- sets archived_at, so the crew sees what is already got. item_key is the hash from
-- src/lib/shot-list.ts: a reworded shot starts unticked.
CREATE TABLE shoot_shot_ticks (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	shoot_id TEXT NOT NULL REFERENCES shoots (id),
	item_key TEXT NOT NULL,
	person TEXT NOT NULL,
	ticked_at TEXT NOT NULL,
	archived_at TEXT
);
CREATE UNIQUE INDEX shoot_shot_ticks_live ON shoot_shot_ticks (shoot_id, item_key) WHERE archived_at IS NULL;
CREATE INDEX shoot_shot_ticks_shoot ON shoot_shot_ticks (shoot_id);

-- When the pictures are due: an optional date (the form suggests the day plus 3). A passed date
-- is only ever "Was due", never red.
ALTER TABLE shoots ADD COLUMN upload_by TEXT;

-- The tricky bits of the shoot: a comma list of keys from SITUATIONS in src/lib/shot-list.ts.
ALTER TABLE shoots ADD COLUMN situations TEXT NOT NULL DEFAULT '';
