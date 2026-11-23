-- "Get set up" on My Sundays (src/lib/server/first-run.ts): which first-run steps a person has
-- done, and whether they put the card away. App-owned: the rota sync never touches it and
-- nothing here goes to the Sheet. One row per rota name; steps only ever get added.
-- done = JSON array of step ids ("calendar", "appearance", "learn", "home-screen").
CREATE TABLE first_run (
	rota TEXT PRIMARY KEY,
	done TEXT NOT NULL DEFAULT '[]',
	dismissed_at TEXT,
	updated_at TEXT NOT NULL
);
