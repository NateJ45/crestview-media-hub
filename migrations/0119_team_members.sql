-- Teams and levels (docs/TEAMS-PLAN.md, step 1). Who belongs to which team, stored: the
-- Creative and Youth and Worship members and leads. AV and Creative membership is also derived
-- from the Training tab and the schedule on every request (src/lib/teams.ts); a stored row can
-- add to that, never take it away. App-owned: the rota sync never touches it, and the daily
-- backup picks it up with no change. Nothing is deleted: revoking sets revoked_by/revoked_at.
--
-- Shaped like role_grants (0012): subject is a lower-case rota name (kind 'rota') or an
-- address (kind 'email', for someone off the Roster; matched by email only, as grants are).
-- AV has no lead level (the coordinators are AV's leads), so the table refuses it.
CREATE TABLE team_members (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	subject TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('rota', 'email')),
	team TEXT NOT NULL CHECK (team IN ('av', 'creative', 'youth', 'worship')),
	level TEXT NOT NULL CHECK (level IN ('member', 'lead')),
	source TEXT NOT NULL DEFAULT 'grant' CHECK (source IN ('grant', 'seed', 'migrated')),
	granted_by TEXT NOT NULL,
	granted_at TEXT NOT NULL,
	revoked_by TEXT,
	revoked_at TEXT,
	-- The name typed for someone off the Roster (kind 'email'); null otherwise.
	name TEXT,
	CHECK (NOT (team = 'av' AND level = 'lead'))
);

-- One live row per person per team (the level is changed on that row).
CREATE UNIQUE INDEX team_members_live ON team_members (kind, subject, team) WHERE revoked_at IS NULL;
