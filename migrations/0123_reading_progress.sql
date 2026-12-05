-- Reading progress (docs/REFERENCE.md "Reading progress"): how far each person has read each guide or
-- course lesson (both are wiki pages), and where they were, so the page can offer "Pick up
-- where you left off". `person` is personKey(locals). `percent` is the furthest point reached
-- (0 to 100) and only ever goes up; `at_block` is the index of the block at the top of the
-- screen last time (it survives text size and layout changes); `read_at` is set once, the
-- first time the page is read to the end, and never cleared. App-owned: the rota sync never
-- touches it and the daily backup picks it up with no change. Nothing goes to the Sheet and
-- nothing is deleted.
CREATE TABLE reading_progress (
	person TEXT NOT NULL,
	page_id TEXT NOT NULL,
	percent INTEGER NOT NULL DEFAULT 0,
	at_block INTEGER NOT NULL DEFAULT 0,
	updated_at TEXT NOT NULL,
	read_at TEXT,
	PRIMARY KEY (person, page_id)
);

CREATE INDEX reading_progress_recent ON reading_progress (person, updated_at);
