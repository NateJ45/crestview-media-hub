-- Searches that found nothing, for /admin/report ("what guides are missing"). App-owned: the
-- rota sync never touches it. WORDS AND COUNTS ONLY: who searched is never stored, and words
-- that are someone's name on the Roster are taken out before saving (src/lib/server/search-misses.ts).
-- day = yyyy-MM-dd (church time zone); words = the cleaned query, lower case, at most 60 letters.
CREATE TABLE search_misses (
	day TEXT NOT NULL,
	words TEXT NOT NULL,
	n INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, words)
);
