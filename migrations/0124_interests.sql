-- "I'm interested" (docs/TEAMS-PLAN.md "Try something new", step 4c). One row when a team
-- member presses it on an invitation on home: `key` is a job (sound, pp, stream, cam, photo,
-- video) or `social`. `withdrawn_at` is set when they take it back; `handled_at` and
-- `handled_by` when a coordinator has been in touch. Nothing is ever deleted, nothing is
-- emailed and nothing goes to the Sheet. `person` is personKey(locals); one LIVE row per
-- person and key (the partial unique index). App-owned: the rota sync never touches it.
CREATE TABLE interests (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	person TEXT NOT NULL,
	key TEXT NOT NULL,
	at TEXT NOT NULL,
	withdrawn_at TEXT,
	handled_at TEXT,
	handled_by TEXT
);
CREATE UNIQUE INDEX interests_one_live ON interests (person, key) WHERE withdrawn_at IS NULL;
CREATE INDEX interests_open ON interests (at) WHERE withdrawn_at IS NULL AND handled_at IS NULL;
