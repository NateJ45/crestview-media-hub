-- "Did this help?" on the search answer card, and questions it could not answer, so
-- coordinators can see which guides are missing or unclear (/admin/search, "Guide gaps").
-- App-owned: the rota sync never touches it. WORDS AND COUNTS ONLY, like search_misses: who
-- asked is never stored, Roster names are dropped before saving (src/lib/server/search/ask-feedback.ts).
-- day = yyyy-MM-dd (church time zone); words = the cleaned question, at most 60 letters.
-- devices = browsers saying it is the first time in two weeks they report these words (kept
-- in that browser only). guide = the slug of the guide the answer leaned on, '' for none.
CREATE TABLE ask_feedback (
	day TEXT NOT NULL,
	words TEXT NOT NULL,
	helped INTEGER NOT NULL DEFAULT 0,
	unhelpful INTEGER NOT NULL DEFAULT 0,
	unanswered INTEGER NOT NULL DEFAULT 0,
	told INTEGER NOT NULL DEFAULT 0,
	devices INTEGER NOT NULL DEFAULT 0,
	guide TEXT NOT NULL DEFAULT '',
	PRIMARY KEY (day, words)
);
