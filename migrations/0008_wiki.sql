-- The team wiki. App-owned: the rota sync never touches these tables and nothing here goes
-- to the Sheet. A page's slug is a stable lowercase path set at creation and never changed by
-- a rename or a move, so links in emails keep working. The tree is parent_id + position.
-- Archiving sets archived_at (pages are never hard deleted). updated_by / edited_by hold the
-- person's rota display name, or 'Import' for the first load from the team's guides.
CREATE TABLE wiki_pages (
	id TEXT PRIMARY KEY,
	slug TEXT NOT NULL UNIQUE,
	parent_id TEXT,
	position INTEGER NOT NULL DEFAULT 0,
	title TEXT NOT NULL,
	summary TEXT NOT NULL DEFAULT '',
	area TEXT NOT NULL DEFAULT '',
	jobs TEXT NOT NULL DEFAULT '[]', -- JSON array of job keys
	symptoms TEXT NOT NULL DEFAULT '[]', -- JSON array of "what it looks like" phrases
	ask TEXT NOT NULL DEFAULT '', -- who to ask when the guide does not solve it
	body TEXT NOT NULL DEFAULT '', -- Markdown, parsed by src/lib/wiki/markdown.ts
	archived_at TEXT,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);
CREATE INDEX wiki_pages_parent ON wiki_pages (parent_id, position);

-- Every save (and every restore) writes the new state here, newest id first.
CREATE TABLE wiki_revisions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	page_id TEXT NOT NULL,
	title TEXT NOT NULL,
	summary TEXT NOT NULL,
	body TEXT NOT NULL,
	meta TEXT NOT NULL DEFAULT '{}', -- JSON: area, jobs, symptoms, ask, parent_id, position
	note TEXT NOT NULL DEFAULT '',
	edited_by TEXT NOT NULL,
	edited_at TEXT NOT NULL
);
CREATE INDEX wiki_revisions_page ON wiki_revisions (page_id, id DESC);

-- Uploaded images. id is the first 24 hex characters of the SHA-256 of the bytes, so the
-- same picture is stored once. Served from /wiki/asset/<id>.
CREATE TABLE wiki_assets (
	id TEXT PRIMARY KEY,
	name TEXT,
	mime TEXT NOT NULL,
	bytes BLOB NOT NULL,
	size INTEGER NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL
);
