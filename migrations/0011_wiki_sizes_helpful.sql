-- Guides, 2026-11-22: picture sizes and "Did this guide help?" counts. App-owned, like 0008.

-- Each picture's size in pixels, read from its bytes when it is stored (and filled in for the
-- pictures already here by scripts/wiki-asset-sizes.mjs). The reader sets width and height on
-- the <img>, so a page does not jump as its pictures load. NULL = not known (an odd file).
ALTER TABLE wiki_assets ADD COLUMN width INTEGER;
ALTER TABLE wiki_assets ADD COLUMN height INTEGER;

-- "Did this guide help?" answers, counted per guide per day. COUNTS ONLY: no name, person,
-- session or free text. day = yyyy-MM-dd (church time zone), answer = 'yes' or 'no'.
CREATE TABLE wiki_helpful (
	day TEXT NOT NULL,
	page_id TEXT NOT NULL,
	answer TEXT NOT NULL CHECK (answer IN ('yes', 'no')),
	n INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, page_id, answer)
);

-- The repeat-tap guard: one answer per network per guide per day. key is a hash of the day,
-- the guide and the network address (never the address itself); rows older than today are
-- cleared on the next answer, so this never builds up a history.
CREATE TABLE wiki_helpful_seen (
	day TEXT NOT NULL,
	key TEXT NOT NULL,
	PRIMARY KEY (day, key)
);
