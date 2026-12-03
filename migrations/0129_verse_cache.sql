-- The daily verse in the NIV, fetched from API.Bible (src/lib/server/bible-api.ts) while the
-- Worker secret BIBLE_API_KEY is set. A cache, not a record: one row per reference, refreshed
-- by the 5-minute pull, never older than 30 days (API.Bible's rule; older rows are removed and
-- never shown), and left out of backups (EPHEMERAL_TABLES) so no copy outlives that rule.
-- Holds only the Scripture text, its copyright line and the usage token: nothing about people.
CREATE TABLE verse_cache (
	ref TEXT PRIMARY KEY,
	bible_id TEXT NOT NULL,
	version TEXT NOT NULL,
	text TEXT NOT NULL,
	copyright TEXT NOT NULL,
	fums_token TEXT NOT NULL DEFAULT '',
	fetched_at TEXT NOT NULL
);
