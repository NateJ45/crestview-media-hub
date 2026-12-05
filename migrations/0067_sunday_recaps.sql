-- The Sunday recap (docs/REFERENCE.md "Sunday recap"). App-owned, one row per Sunday. `data` is the facts
-- gathered from the hub's own tables (JSON); the coordinator's words, the typed viewer number and
-- the publishing mark survive a refresh. Never written by a public request, never deleted.
CREATE TABLE sunday_recaps (
	date TEXT PRIMARY KEY,
	data TEXT NOT NULL,
	generated_at TEXT NOT NULL,
	generated_by TEXT NOT NULL,
	words TEXT NOT NULL DEFAULT '',
	viewers INTEGER,
	edited_at TEXT,
	edited_by TEXT,
	news_slug TEXT NOT NULL DEFAULT '',
	published_at TEXT
);
