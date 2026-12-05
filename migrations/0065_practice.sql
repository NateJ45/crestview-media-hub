-- Practice drills (docs/REFERENCE.md "Practice"). App-owned: the rota sync never touches them, nothing goes
-- to the Sheet and nobody is emailed. `person` is the personKey (rota name, or guest:<id>).
-- Only ever added to: best only rises, plays only counts up, the first-pass and clean dates are
-- set once. There is no streak, no daily goal and nothing that expires.
CREATE TABLE practice_results (
	person TEXT NOT NULL,
	drill TEXT NOT NULL,
	best INTEGER NOT NULL,
	last INTEGER NOT NULL,
	plays INTEGER NOT NULL,
	first_pass_at TEXT,
	clean_at TEXT,
	last_at TEXT NOT NULL,
	PRIMARY KEY (person, drill)
);

-- Rounds finished in one week (the Monday date), only so the small weekly practice XP can be
-- capped. A week with no row simply earned nothing; it is never shown.
CREATE TABLE practice_weeks (
	person TEXT NOT NULL,
	week TEXT NOT NULL,
	rounds INTEGER NOT NULL,
	PRIMARY KEY (person, week)
);
