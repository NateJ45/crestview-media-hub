-- Band seats are the Worship team's jobs (docs/FLEXIBLE-SERVICES-PLAN.md step 9). Each position
-- becomes a `jobs` row under its own id, so every band seat, skill, offer and history row still
-- points at the same thing. `part` is what the band needs to know about a seat: someone who leads,
-- a voice or an instrument. `band_positions` is left as it was and is no longer read.
ALTER TABLE jobs ADD COLUMN part TEXT NOT NULL DEFAULT '';

-- The built-in positions, each as a leader left it (renamed, moved or put away).
WITH d (id, name, kind, sort) AS (
	VALUES
		('leader', 'Worship leader', 'lead', 10),
		('lead-vocal', 'Lead vocal', 'voice', 20),
		('vocals', 'Vocals', 'voice', 30),
		('keys', 'Piano/Keys', 'instrument', 40),
		('acoustic', 'Acoustic guitar', 'instrument', 50),
		('electric', 'Electric guitar', 'instrument', 60),
		('bass', 'Bass', 'instrument', 70),
		('drums', 'Drums', 'instrument', 80),
		('organ', 'Organ', 'instrument', 90),
		('other', 'Other instrument', 'instrument', 100)
)
INSERT INTO jobs (key, team, name, sort, hue, icon, arrive_minutes, day_wide, retired_at, part,
                  changed_at, changed_by)
SELECT d.id, 'worship', COALESCE(p.name, d.name), COALESCE(p.sort, d.sort), '', 'music', 0, 0,
       p.archived_at, COALESCE(p.kind, d.kind), COALESCE(p.updated_at, ''),
       COALESCE(p.updated_by, '')
FROM d LEFT JOIN band_positions p ON p.id = d.id;

-- The positions leaders added.
INSERT INTO jobs (key, team, name, sort, hue, icon, arrive_minutes, day_wide, retired_at, part,
                  changed_at, changed_by)
SELECT id, 'worship', name, sort, '', 'music', 0, 0, archived_at, kind, updated_at, updated_by
FROM band_positions
WHERE id NOT IN (SELECT key FROM jobs);

-- jobs is a shared table (SHARED_TABLES): a running Worker must drop its kept copy.
INSERT INTO data_version (name, v) VALUES ('jobs', 1) ON CONFLICT (name) DO UPDATE SET v = v + 1;
