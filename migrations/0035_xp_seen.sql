-- The game layer (docs/DESIGN.md "Game layer"). XP, levels and badges are DERIVED from tables
-- that already exist and are never stored; this one small table holds only what the app must
-- remember about a person: the highest level and the badges they have already been shown a
-- "moment" for (so each is celebrated once, in D1 not localStorage), and their reward choice
-- (console accent and avatar frame). `person` is the personKey (rota name, or guest:<id>).
-- App-owned: the rota sync never touches it. Nothing here is ever lowered or deleted by the app.
CREATE TABLE xp_seen (
	person TEXT PRIMARY KEY,
	level INTEGER NOT NULL DEFAULT 1,
	badges TEXT NOT NULL DEFAULT '[]',
	accent TEXT NOT NULL DEFAULT '',
	frame TEXT NOT NULL DEFAULT 'segments',
	updated_at TEXT NOT NULL
);
