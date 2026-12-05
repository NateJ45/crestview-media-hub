-- Booth map upgrades (docs/BOOTH-MAP-PLAN.md "Upgrades and planning"). App-owned, nothing to the
-- Sheet. Still no columns for serial numbers, passwords, IP addresses or prices.

-- A map has a kind: 'signal' (the booth's signal path, built) or 'shots' (the Creative team's
-- photo and video spots, a later session). One live map per room AND kind.
ALTER TABLE gear_maps ADD COLUMN kind TEXT NOT NULL DEFAULT 'signal' CHECK (kind IN ('signal', 'shots'));
DROP INDEX gear_maps_room;
CREATE UNIQUE INDEX gear_maps_room_kind ON gear_maps (room, kind) WHERE archived_at IS NULL;

-- Boxes and lines can be planned or retiring (the "Today / With plans" switch).
ALTER TABLE gear_map_boxes ADD COLUMN status TEXT NOT NULL DEFAULT 'installed' CHECK (status IN ('installed', 'planned', 'retiring'));
ALTER TABLE gear_map_lines ADD COLUMN status TEXT NOT NULL DEFAULT 'installed' CHECK (status IN ('installed', 'planned', 'retiring'));

-- Where a cable plugs in, and what it is tagged: "Out 2, program" to "In 3", tag "white tag".
ALTER TABLE gear_map_lines ADD COLUMN from_port TEXT NOT NULL DEFAULT '';
ALTER TABLE gear_map_lines ADD COLUMN to_port TEXT NOT NULL DEFAULT '';
ALTER TABLE gear_map_lines ADD COLUMN tag TEXT NOT NULL DEFAULT '';

-- The year a piece of gear went in. A year only, never a price or a serial.
ALTER TABLE gear ADD COLUMN installed_year INTEGER;

-- A Feedback item can name the map it is about, and the box or line on it ("Suggest a change").
ALTER TABLE feedback ADD COLUMN map_id TEXT NOT NULL DEFAULT '';
ALTER TABLE feedback ADD COLUMN map_part TEXT NOT NULL DEFAULT '';
CREATE INDEX feedback_map ON feedback (map_id) WHERE map_id <> '';
