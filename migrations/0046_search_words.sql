-- Search vocabulary, the misses loop and the switched-off AI features (docs/SEARCH.md).
-- All app-owned (backed up) except search_vectors, which is rebuilt from search_units.

-- Words that mean the same thing. `words` is a comma list; any one of them finds the others.
-- room / job narrow the extra matches to that room or job ('' = everywhere). Archive, never delete.
CREATE TABLE search_synonyms (
	id TEXT PRIMARY KEY,
	words TEXT NOT NULL,
	room TEXT NOT NULL DEFAULT '',
	job TEXT NOT NULL DEFAULT '',
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT
);
INSERT INTO search_synonyms (id, words, job, updated_by, updated_at) VALUES
	('desk', 'board, desk, mixer, console, sound desk', 'sound', 'Seed', '2026-11-29T00:00:00.000Z'),
	('slides', 'slides, lyrics, ProPresenter, pro presenter, PP', 'pp', 'Seed', '2026-11-29T00:00:00.000Z'),
	('stream', 'stream, livestream, live stream, broadcast, online', 'stream', 'Seed', '2026-11-29T00:00:00.000Z'),
	('mic', 'mic, microphone', 'sound', 'Seed', '2026-11-29T00:00:00.000Z'),
	('screen', 'projector, screen, display', '', 'Seed', '2026-11-29T00:00:00.000Z'),
	('camera', 'camera, PTZ, cam', 'camera', 'Seed', '2026-11-29T00:00:00.000Z'),
	('noise', 'buzz, buzzing, hum, humming, hiss', 'sound', 'Seed', '2026-11-29T00:00:00.000Z'),
	('feedback', 'feedback, squeal, squealing, howl, whistling, screech', 'sound', 'Seed', '2026-11-29T00:00:00.000Z'),
	('frozen', 'frozen, freeze, stuck, hung', '', 'Seed', '2026-11-29T00:00:00.000Z'),
	('blank', 'blank, black, dark', '', 'Seed', '2026-11-29T00:00:00.000Z');

-- How many devices reported a miss for the first time in two weeks (the browser says so; who
-- is never stored). n stays the number of searches.
ALTER TABLE search_misses ADD COLUMN devices INTEGER NOT NULL DEFAULT 0;

-- Searches that found something, and how often a result was opened. Words and counts only,
-- Roster names dropped, never who. target is the opened row's uid, '' for a person or a Sunday.
CREATE TABLE search_stats (
	day TEXT NOT NULL,
	words TEXT NOT NULL,
	searches INTEGER NOT NULL DEFAULT 0,
	opens INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, words)
);
CREATE TABLE search_opens (
	day TEXT NOT NULL,
	words TEXT NOT NULL,
	target TEXT NOT NULL,
	n INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, words, target)
);

-- A coordinator's answer to a miss: pin a page to those words, or mark them dealt with.
-- norm = the stemmed words, sorted.
CREATE TABLE search_miss_done (
	norm TEXT PRIMARY KEY,
	how TEXT NOT NULL CHECK (how IN ('pin', 'word', 'guide', 'ignore')),
	ref TEXT NOT NULL DEFAULT '',
	done_by TEXT NOT NULL,
	done_at TEXT NOT NULL
);

-- Switches for the AI features. Absent or not 'on' = off.
CREATE TABLE search_settings (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
-- Counts of AI use per day. Never a question, never who.
CREATE TABLE search_ai_counts (
	day TEXT NOT NULL,
	feature TEXT NOT NULL,
	n INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, feature)
);
-- Meaning-based search: one vector per unit. Derived, not backed up.
CREATE TABLE search_vectors (
	uid TEXT PRIMARY KEY,
	hash TEXT NOT NULL,
	model TEXT NOT NULL,
	vec TEXT NOT NULL
);
-- Text read out of pictures and scans by a model, until a person confirms it.
CREATE TABLE search_reads (
	id TEXT PRIMARY KEY,
	source TEXT NOT NULL,
	ref TEXT NOT NULL,
	title TEXT NOT NULL,
	href TEXT NOT NULL,
	cap TEXT NOT NULL,
	state TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'read', 'confirmed', 'failed', 'dropped')),
	text TEXT NOT NULL DEFAULT '',
	tries INTEGER NOT NULL DEFAULT 0,
	updated_at TEXT NOT NULL,
	confirmed_by TEXT
);

CREATE TRIGGER search_reads_au AFTER UPDATE ON search_reads BEGIN
	INSERT INTO search_changes (topic) VALUES ('reads') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
