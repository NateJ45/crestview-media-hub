-- The newcomer path (src/lib/server/newcomer.ts, docs/REFERENCE.md "Newcomer path"). App-owned: the rota
-- sync never touches these and nothing here goes to the Sheet. Nothing is deleted.
-- Numbered 0038 in wave one (it was 0040 on its own branch).

-- Who the hub has seen as new: when it first did, and whether they put the welcome away.
CREATE TABLE newcomer_welcome (
	person TEXT PRIMARY KEY,
	first_seen TEXT NOT NULL,
	dismissed_at TEXT
);

-- A planned first (shadow) Sunday and who they sit with. One live plan per person; a change
-- ends the old row and adds a new one. feel (1 to 5) and how_note are the newcomer's own
-- "How was it?", read by coordinators only.
CREATE TABLE shadow_plans (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL,
	date TEXT NOT NULL,
	job TEXT NOT NULL,
	buddy TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	created_by TEXT NOT NULL,
	ended_at TEXT,
	ended_by TEXT,
	feel INTEGER CHECK (feel BETWEEN 1 AND 5),
	how_note TEXT NOT NULL DEFAULT '',
	how_at TEXT
);
CREATE UNIQUE INDEX shadow_plans_live ON shadow_plans (person) WHERE ended_at IS NULL;
CREATE INDEX shadow_plans_buddy ON shadow_plans (buddy, date) WHERE ended_at IS NULL;
