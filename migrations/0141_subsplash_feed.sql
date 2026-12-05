-- Subsplash on the Watch page (src/lib/server/subsplash.ts, docs/REFERENCE.md "Subsplash feed"): the latest
-- sermons and the next live streams, read by the 5-minute pull while the Worker secrets and the
-- Hub setting `subsplashFeed` are both on. A cache, not a record: each good read replaces the
-- rows, and it is left out of backups (EPHEMERAL_TABLES) because Subsplash holds the originals.
-- Holds only what Subsplash already shows the public: titles, dates, start times, picture and
-- page addresses. Nothing about people.
CREATE TABLE subsplash_items (
	kind TEXT NOT NULL CHECK (kind IN ('sermon', 'live')),
	id TEXT NOT NULL,
	position INTEGER NOT NULL,
	title TEXT NOT NULL,
	-- sermon: the day (yyyy-mm-dd); live: null
	day TEXT,
	-- live: the start (ISO, UTC); sermon: null
	starts_at TEXT,
	thumb TEXT,
	href TEXT,
	fetched_at TEXT NOT NULL,
	PRIMARY KEY (kind, id)
);

-- One row: when the pull last tried and last succeeded, and a one-word problem for Hub settings.
CREATE TABLE subsplash_state (
	id INTEGER PRIMARY KEY CHECK (id = 1),
	tried_at TEXT,
	ok_at TEXT,
	problem TEXT
);
