-- The social desk, part 1 (docs/SOCIAL-PLAN.md, docs/REFERENCE.md "Social desk").
--
-- 1. One more role an admin can grant: `creativeLead` (the person who posts to Instagram and
--    Facebook). SQLite cannot change a CHECK in place, so role_grants is rebuilt with the wider
--    list and every row (live and revoked) is copied across unchanged, as 0034 did.
CREATE TABLE role_grants_new (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	subject TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('rota', 'email')),
	role TEXT NOT NULL CHECK (role IN ('editor', 'viewer', 'worship', 'worshipLead', 'creativeLead')),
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

-- 2. Post cards on the week planner (src/lib/server/social.ts). App-owned: the rota sync never
--    touches it, nothing goes to the Sheet, nobody is emailed. Archive, never delete.
--    week is the Monday (ISO date) of the board the card sits on; day is the planned day in
--    that week, or NULL for "any day". state moves Idea, Being made, Ready to post, Posted by
--    buttons; Ready needs every media item cleared for public use. maker is a rota name (the
--    person who said "I'll make it"), never typed into a form. media and ticks are JSON
--    arrays of media library ids and checklist step ids. clip_id and format_key leave room for
--    the sermon clip picker and the format library (later pieces of the plan).
CREATE TABLE social_posts (
	id TEXT PRIMARY KEY,
	week TEXT NOT NULL,
	day TEXT,
	format TEXT NOT NULL CHECK (format IN ('quote', 'clip', 'carousel', 'photo-dump', 'spotlight', 'event', 'other')),
	platform TEXT NOT NULL DEFAULT 'both' CHECK (platform IN ('instagram', 'facebook', 'both')),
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
	archived_by TEXT
);
CREATE INDEX social_posts_week ON social_posts (week) WHERE archived_at IS NULL;
