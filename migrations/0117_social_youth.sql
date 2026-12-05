-- The youth account on the social desk (docs/REFERENCE.md "Social desk", youth account). Everything here
-- is dormant until an admin turns on the hub setting "Youth account". App-owned: nothing goes
-- to the Sheet, nobody is emailed, nothing is deleted.
--
-- 1. Two more roles an admin can grant: `youthCreator` (students) and `youthApprover` (adults).
--    SQLite cannot change a CHECK in place, so role_grants is rebuilt with the wider list and
--    every row (live and revoked) is copied across unchanged, as 0112 did.
CREATE TABLE role_grants_new (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	subject TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('rota', 'email')),
	role TEXT NOT NULL CHECK (role IN ('editor', 'viewer', 'worship', 'worshipLead', 'creativeLead', 'youthCreator', 'youthApprover')),
	granted_by TEXT NOT NULL,
	granted_at TEXT NOT NULL,
	revoked_by TEXT,
	revoked_at TEXT,
	name TEXT
);

INSERT INTO role_grants_new (id, subject, kind, role, granted_by, granted_at, revoked_by, revoked_at, name)
	SELECT id, subject, kind, role, granted_by, granted_at, revoked_by, revoked_at, name FROM role_grants;

DROP TABLE role_grants;
ALTER TABLE role_grants_new RENAME TO role_grants;

CREATE UNIQUE INDEX role_grants_live ON role_grants (kind, subject, role) WHERE revoked_at IS NULL;

-- 2. social_posts gains an account (main or youth), TikTok as a platform, and the youth-only
--    columns: who asked for a check and when, who checked the people in the pictures, who
--    approved, the approver's "needs a change" note, and a take-down. Rebuilt for the wider
--    platform CHECK; every row is copied across as account 'main'. No table points at it.
CREATE TABLE social_posts_new (
	id TEXT PRIMARY KEY,
	week TEXT NOT NULL,
	day TEXT,
	format TEXT NOT NULL CHECK (format IN ('quote', 'clip', 'carousel', 'photo-dump', 'spotlight', 'event', 'other')),
	platform TEXT NOT NULL DEFAULT 'both' CHECK (platform IN ('instagram', 'facebook', 'tiktok', 'both')),
	title TEXT NOT NULL,
	state TEXT NOT NULL DEFAULT 'idea' CHECK (state IN ('idea', 'making', 'ready', 'posted')),
	maker TEXT,
	caption TEXT NOT NULL DEFAULT '',
	next_step TEXT NOT NULL DEFAULT '',
	media TEXT NOT NULL DEFAULT '[]',
	ticks TEXT NOT NULL DEFAULT '[]',
	clip_id TEXT,
	format_key TEXT,
	carried_from TEXT,
	posted_at TEXT,
	posted_by TEXT,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT,
	shoot_id TEXT,
	account TEXT NOT NULL DEFAULT 'main' CHECK (account IN ('main', 'youth')),
	check_asked_at TEXT,
	check_asked_by TEXT,
	people_checked_at TEXT,
	people_checked_by TEXT,
	approved_at TEXT,
	approved_by TEXT,
	change_note TEXT NOT NULL DEFAULT '',
	taken_down_at TEXT,
	taken_down_by TEXT,
	taken_down_reason TEXT
);

INSERT INTO social_posts_new (id, week, day, format, platform, title, state, maker, caption, next_step, media, ticks, clip_id, format_key, carried_from, posted_at, posted_by, created_by, created_at, updated_by, updated_at, archived_at, archived_by, shoot_id)
	SELECT id, week, day, format, platform, title, state, maker, caption, next_step, media, ticks, clip_id, format_key, carried_from, posted_at, posted_by, created_by, created_at, updated_by, updated_at, archived_at, archived_by, shoot_id FROM social_posts;

DROP TABLE social_posts;
ALTER TABLE social_posts_new RENAME TO social_posts;

CREATE INDEX social_posts_week ON social_posts (account, week) WHERE archived_at IS NULL;
