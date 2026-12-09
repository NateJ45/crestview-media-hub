-- AV rota step A4 (docs/ROTA-MASTER-PLAN.md section 3a, docs/REFERENCE.md "AV rota in the hub"):
-- who may sign in, from the hub. Only src/lib/server/av-access.ts touches these tables.

-- Setup C10 (the AV leaders) as a hub list, by Roster name. While AV_IN_HUB is off the pull copies
-- it from the snapshot; once on, only admins change it on the Roles screen (audited by id).
-- Archive, never delete: one live row per name.
CREATE TABLE av_leaders (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	rota TEXT NOT NULL,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	archived_at TEXT
);
CREATE UNIQUE INDEX av_leaders_live ON av_leaders (lower(rota)) WHERE archived_at IS NULL;

-- One row (id 1). `hub_on`: the last pull saw AV_IN_HUB on, so sign-in reads the hub list and the
-- av_people statuses. The sign-in comparison, counts only, never a name: `checked` names compared
-- (every Roster row and every C10 name), `differ` how many gave a different answer from D1 than
-- from the snapshot. `clean_since`: the first of the unbroken run with no differences.
CREATE TABLE av_access (
	id INTEGER PRIMARY KEY,
	hub_on INTEGER NOT NULL DEFAULT 0,
	checked_at TEXT NOT NULL,
	checked INTEGER NOT NULL DEFAULT 0,
	differ INTEGER NOT NULL DEFAULT 0,
	clean_since TEXT
);
