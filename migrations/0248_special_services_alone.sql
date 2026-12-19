-- A special service stands alone: its own live run and its own files, never borrowed from
-- Contemporary or Traditional (docs/FEATURE-RULES.md "Live Sunday mode" and "Worship documents").
--
-- `live_runs` only allowed the words Traditional and Contemporary in `service`. SQLite cannot drop a
-- CHECK, so the table is made again without it, and so are the three tables that point at it. Same
-- names, same columns, same order, one new column at the end (`title`), so the code that is live
-- while this runs still works. Every old row is kept, and the copy is compared before anything old
-- is dropped: a difference stops the migration, and nothing of it is kept.
-- `live_preflight` has no such CHECK and is left alone.

CREATE TABLE live_runs_new (
	id TEXT PRIMARY KEY,
	date TEXT NOT NULL,
	service TEXT NOT NULL, -- a service's id, or 'special' (then `service_id` says which)
	service_id TEXT NOT NULL DEFAULT '',
	state TEXT NOT NULL CHECK (state IN ('live', 'ended')),
	order_json TEXT NOT NULL,
	current INTEGER NOT NULL,
	standby INTEGER,
	rev INTEGER NOT NULL DEFAULT 1,
	move_token TEXT NOT NULL DEFAULT '',
	started_by TEXT NOT NULL,
	started_at TEXT NOT NULL,
	caller TEXT NOT NULL,
	caller_seen_at TEXT NOT NULL,
	ends_at TEXT NOT NULL,
	ended_at TEXT,
	ended_by TEXT,
	end_reason TEXT CHECK (end_reason IN ('last', 'ended', 'stale')),
	takeovers TEXT NOT NULL DEFAULT '[]',
	report_good TEXT NOT NULL DEFAULT '',
	report_bad TEXT NOT NULL DEFAULT '',
	report_fix TEXT NOT NULL DEFAULT '',
	report_by TEXT,
	report_at TEXT,
	title TEXT NOT NULL DEFAULT '' -- a special service's own name; '' = the service's
);
INSERT INTO live_runs_new (id, date, service, service_id, state, order_json, current, standby, rev,
	move_token, started_by, started_at, caller, caller_seen_at, ends_at, ended_at, ended_by, end_reason,
	takeovers, report_good, report_bad, report_fix, report_by, report_at)
SELECT id, date, service, service_id, state, order_json, current, standby, rev,
	move_token, started_by, started_at, caller, caller_seen_at, ends_at, ended_at, ended_by, end_reason,
	takeovers, report_good, report_bad, report_fix, report_by, report_at FROM live_runs;

CREATE TABLE live_visits_new (
	run_id TEXT NOT NULL REFERENCES live_runs_new (id),
	seq INTEGER NOT NULL,
	item INTEGER NOT NULL,
	started_at TEXT NOT NULL,
	left_at TEXT,
	PRIMARY KEY (run_id, seq)
);
INSERT INTO live_visits_new (run_id, seq, item, started_at, left_at)
SELECT run_id, seq, item, started_at, left_at FROM live_visits;

CREATE TABLE live_flags_new (
	id TEXT PRIMARY KEY,
	run_id TEXT NOT NULL REFERENCES live_runs_new (id),
	person TEXT NOT NULL,
	job TEXT NOT NULL DEFAULT '',
	item INTEGER NOT NULL,
	at TEXT NOT NULL,
	cleared_at TEXT,
	cleared_by TEXT
);
INSERT INTO live_flags_new (id, run_id, person, job, item, at, cleared_at, cleared_by)
SELECT id, run_id, person, job, item, at, cleared_at, cleared_by FROM live_flags;

CREATE TABLE live_presence_new (
	run_id TEXT NOT NULL REFERENCES live_runs_new (id),
	person TEXT NOT NULL,
	seen_at TEXT NOT NULL,
	PRIMARY KEY (run_id, person)
);
INSERT INTO live_presence_new (run_id, person, seen_at)
SELECT run_id, person, seen_at FROM live_presence;

-- The copy must hold every old row exactly, or this fails here and the old tables stay.
CREATE TABLE live_copy_check (what TEXT NOT NULL, ok INTEGER NOT NULL CHECK (ok = 1));
INSERT INTO live_copy_check
SELECT 'runs', (SELECT COUNT(*) FROM live_runs) = (SELECT COUNT(*) FROM live_runs_new)
	AND NOT EXISTS (SELECT *, '' FROM live_runs EXCEPT SELECT * FROM live_runs_new);
INSERT INTO live_copy_check
SELECT 'visits', (SELECT COUNT(*) FROM live_visits) = (SELECT COUNT(*) FROM live_visits_new)
	AND NOT EXISTS (SELECT * FROM live_visits EXCEPT SELECT * FROM live_visits_new);
INSERT INTO live_copy_check
SELECT 'flags', (SELECT COUNT(*) FROM live_flags) = (SELECT COUNT(*) FROM live_flags_new)
	AND NOT EXISTS (SELECT * FROM live_flags EXCEPT SELECT * FROM live_flags_new);
INSERT INTO live_copy_check
SELECT 'presence', (SELECT COUNT(*) FROM live_presence) = (SELECT COUNT(*) FROM live_presence_new)
	AND NOT EXISTS (SELECT * FROM live_presence EXCEPT SELECT * FROM live_presence_new);
DROP TABLE live_copy_check;

-- The tables that point at the runs go first, so nothing is ever left pointing at nothing.
DROP TABLE live_visits;
DROP TABLE live_flags;
DROP TABLE live_presence;
DROP TABLE live_runs;
ALTER TABLE live_runs_new RENAME TO live_runs;
ALTER TABLE live_visits_new RENAME TO live_visits;
ALTER TABLE live_flags_new RENAME TO live_flags;
ALTER TABLE live_presence_new RENAME TO live_presence;

CREATE INDEX live_runs_state ON live_runs (state);
CREATE INDEX live_runs_date ON live_runs (date, started_at);
CREATE UNIQUE INDEX live_flags_one_open ON live_flags (run_id, person) WHERE cleared_at IS NULL;

-- Which service a file is for, when it is for one the two readers cannot name: `<row id>|special`,
-- or `<row id>|<service id>` for a service added in the hub. '' = by date and `service`, as before.
ALTER TABLE worship_docs ADD COLUMN target TEXT NOT NULL DEFAULT '';
