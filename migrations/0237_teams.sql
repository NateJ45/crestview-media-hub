-- The teams, as data (docs/TEAMS-AS-DATA-AUDIT.md Part 3, slice 2). This migration only CREATES a
-- table and seeds four rows with today's words; it reads and changes no other table. A team's key
-- is permanent (`av`, `creative`, `worship`, `youth`); everything else is words a leader may change.
-- `name` is the short name (TEAM_LABELS), `workspace_name` the switcher's ("AV Team", empty = use
-- `name`), `tone` a colour token and `icon` an icon name as the public Teams block uses them.
-- Retire, never delete: `retired_at` / `retired_by` (nothing reads them yet).
CREATE TABLE IF NOT EXISTS teams (
	key TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	workspace_name TEXT NOT NULL DEFAULT '',
	line TEXT NOT NULL DEFAULT '',
	tone TEXT NOT NULL DEFAULT '',
	icon TEXT NOT NULL DEFAULT '',
	sort INTEGER NOT NULL DEFAULT 0,
	listed INTEGER NOT NULL DEFAULT 0,
	retired_at TEXT,
	retired_by TEXT,
	changed_at TEXT NOT NULL DEFAULT '',
	changed_by TEXT NOT NULL DEFAULT ''
);

-- OR IGNORE: a second run adds nothing.
INSERT OR IGNORE INTO teams (key, name, workspace_name, line, tone, icon, sort, listed) VALUES
	('av', 'AV', 'AV Team', 'Sound, slides, the live stream and the cameras', 'sound', 'jobs', 10, 1),
	('creative', 'Creative', 'Creative', 'Photos and short films of church life', 'video', 'camera', 20, 1),
	('worship', 'Worship', 'Worship band', 'Sing or play in the band, or join the choir', 'worship', 'music', 30, 1),
	('youth', 'Youth social', '', '', '', '', 40, 0);

-- teams is a shared table (SHARED_TABLES): a running Worker must drop any kept copy.
INSERT INTO data_version (name, v) VALUES ('teams', 1) ON CONFLICT (name) DO UPDATE SET v = v + 1;
