-- Teams in SQL (docs/TEAMS-AS-DATA-AUDIT.md Part 3, slice 5). Two tables are rebuilt so a team made
-- in the hub can be stored in them: SQLite cannot change a CHECK, so each is copied, dropped and
-- renamed with EVERY row kept (same ids, same values). The team key is checked by the code against the
-- `teams` table instead of by a fixed list in SQL. Nothing is deleted.
--   team_members: no team list, and AV may now hold a `lead` row (the AV leaders are stored here too).
--   nav_team:     no team list.
-- NOT rebuilt here: `events` (its CHECK stays four teams). Its two child tables point at it, and the
-- local D1 simulator fails the drop even with deferred foreign keys, so a rebuild cannot be proved
-- safe before it deploys; it waits for a way to prove it (docs/TEAMS-AS-DATA-AUDIT.md).
-- Then the AV leaders (av_leaders, still the list sign-in reads) are COPIED into team_members as
-- team 'av', level 'lead', source 'migrated'. av_leaders is not touched: both are written and compared for a week, then av_leaders is archived (a later pull request).

CREATE TABLE team_members_new (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	subject TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('rota', 'email')),
	team TEXT NOT NULL,
	level TEXT NOT NULL CHECK (level IN ('member', 'lead')),
	source TEXT NOT NULL DEFAULT 'grant' CHECK (source IN ('grant', 'seed', 'migrated')),
	granted_by TEXT NOT NULL,
	granted_at TEXT NOT NULL,
	revoked_by TEXT,
	revoked_at TEXT,
	-- The name typed for someone off the Roster (kind 'email'); null otherwise.
	name TEXT
);
INSERT INTO team_members_new (id, subject, kind, team, level, source, granted_by, granted_at, revoked_by, revoked_at, name)
	SELECT id, subject, kind, team, level, source, granted_by, granted_at, revoked_by, revoked_at, name FROM team_members;
DROP TABLE team_members;
ALTER TABLE team_members_new RENAME TO team_members;
CREATE UNIQUE INDEX team_members_live ON team_members (kind, subject, team) WHERE revoked_at IS NULL;

CREATE TABLE nav_team_new (
	person TEXT PRIMARY KEY,
	team TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
INSERT INTO nav_team_new (person, team, updated_at) SELECT person, team, updated_at FROM nav_team;
DROP TABLE nav_team;
ALTER TABLE nav_team_new RENAME TO nav_team;

-- The AV leaders, copied (a second run copies nothing: the live unique index and NOT EXISTS).
INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at, name)
	SELECT lower(rota), 'rota', 'av', 'lead', 'migrated', 'migration', changed_at, NULL
	FROM av_leaders l
	WHERE archived_at IS NULL
	  AND NOT EXISTS (SELECT 1 FROM team_members m WHERE m.kind = 'rota' AND m.subject = lower(l.rota)
	                  AND m.team = 'av' AND m.revoked_at IS NULL);

