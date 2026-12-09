-- The Sheet's Monday jobs, done by the hub (AV rota step A6, docs/REFERENCE.md "Housekeeping").
-- One row a church Monday and mode: 'report' while AV_IN_HUB is off (what it would change),
-- 'write' while it is on (what it did). Counts only, never a name. The primary key is what makes
-- the job run once. App-owned, backed up by itself.
CREATE TABLE rota_housekeeping (
	week_of TEXT NOT NULL,
	mode TEXT NOT NULL CHECK (mode IN ('report', 'write')),
	state TEXT NOT NULL CHECK (state IN ('running', 'done', 'failed')),
	ran_at TEXT NOT NULL,
	sundays INTEGER NOT NULL DEFAULT 0,
	specials INTEGER NOT NULL DEFAULT 0,
	times INTEGER NOT NULL DEFAULT 0,
	leavers INTEGER NOT NULL DEFAULT 0,
	training INTEGER NOT NULL DEFAULT 0,
	table_problems INTEGER NOT NULL DEFAULT 0,
	names INTEGER NOT NULL DEFAULT 0,
	emails INTEGER NOT NULL DEFAULT 0,
	wrong_job INTEGER NOT NULL DEFAULT 0,
	no_time INTEGER NOT NULL DEFAULT 0,
	open_jobs INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (week_of, mode)
);
