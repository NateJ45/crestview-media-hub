-- Away dates, hub first (docs/ROTA-MASTER-PLAN.md stage 4, docs/REFERENCE.md "Availability"). One row per
-- thing a person said: a single day (`date`: from_date = to_date), a stretch (`range`, both
-- ends), or "never the Nth Sunday" (`nth`, `week` 1 to 5; with no dates it is the standing wish,
-- with dates it only counts inside them). `person` is the rota name; `set_by` is who saved it
-- (`source`: the person, a coordinator, or copied in from the Sheet by a coordinator).
-- `sheet` records whether the Sheet's script took the write that followed: pending, sent,
-- refused (with the script's reason code in `sheet_reason`, never free text) or none (nothing
-- to send yet). Rows are ended (`ended_at`, `ended_by`), never deleted. App-owned: the rota
-- sync never touches it. The shape (dates on `date` and `range`, `week` only on `nth`) is kept by
-- addAway in src/lib/server/away-store.ts, the only writer. Read only while the Worker secret AWAY_HUB is exactly "on".
CREATE TABLE away_dates (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	person TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('date', 'range', 'nth')),
	from_date TEXT,
	to_date TEXT,
	week INTEGER CHECK (week BETWEEN 1 AND 5),
	set_by TEXT NOT NULL,
	set_at TEXT NOT NULL,
	source TEXT NOT NULL CHECK (source IN ('self', 'coordinator', 'sheet')),
	sheet TEXT NOT NULL DEFAULT 'pending' CHECK (sheet IN ('pending', 'sent', 'refused', 'none')),
	sheet_at TEXT,
	sheet_reason TEXT,
	ended_at TEXT,
	ended_by TEXT
);
CREATE INDEX away_dates_live ON away_dates (person) WHERE ended_at IS NULL;
CREATE INDEX away_dates_span ON away_dates (from_date, to_date) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX away_dates_one_date ON away_dates (person, from_date)
	WHERE ended_at IS NULL AND kind = 'date';
CREATE UNIQUE INDEX away_dates_one_wish ON away_dates (person, week)
	WHERE ended_at IS NULL AND kind = 'nth' AND from_date IS NULL;

-- The nightly comparison between the hub's away dates and the Sheet's: counts only, one row a
-- day, never a name (the names are worked out fresh on the coordinator page).
CREATE TABLE away_checks (
	day TEXT PRIMARY KEY,
	at TEXT NOT NULL,
	hub_only INTEGER NOT NULL,
	sheet_only INTEGER NOT NULL,
	wishes INTEGER NOT NULL
);
