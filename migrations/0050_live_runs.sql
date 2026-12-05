-- Live Sunday mode (docs/REFERENCE.md "Live Sunday mode"). App-owned: the rota sync never touches these,
-- nothing here goes to the Sheet, no email is sent, and nothing here changes the rota,
-- confirmations or training. Nothing is deleted.
--
-- One row per run of one service. "Not started" is the absence of a row. D1 is the truth: the
-- realtime sidecar only says "something changed". order_json is the planned order as it was at
-- Start, so a re-read order of worship cannot move the indexes under a running service.
-- current and standby are 0-based. rev goes up on every change. move_token makes a change and
-- its timeline rows one guarded batch. ends_at: when a forgotten run ends itself.
CREATE TABLE live_runs (
	id TEXT PRIMARY KEY,
	date TEXT NOT NULL,
	service TEXT NOT NULL CHECK (service IN ('Traditional', 'Contemporary')),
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
	report_at TEXT
);
-- Only one service is called at a time: startRun inserts WHERE NOT EXISTS a live row, which is
-- atomic in D1 (one writer). Not a unique index, so a backup restores in any order.
CREATE INDEX live_runs_state ON live_runs (state);
CREATE INDEX live_runs_date ON live_runs (date, started_at);

-- The real timeline: one row per visit to an item, so going back or jumping is kept.
CREATE TABLE live_visits (
	run_id TEXT NOT NULL REFERENCES live_runs (id),
	seq INTEGER NOT NULL,
	item INTEGER NOT NULL,
	started_at TEXT NOT NULL,
	left_at TEXT,
	PRIMARY KEY (run_id, seq)
);

-- Before the service: "I'm here", then "Station ready". One row per person per service.
CREATE TABLE live_preflight (
	date TEXT NOT NULL,
	service TEXT NOT NULL,
	person TEXT NOT NULL,
	here_at TEXT NOT NULL,
	ready_at TEXT,
	PRIMARY KEY (date, service, person)
);

-- "I have a problem", to the caller. One open flag per person per run.
CREATE TABLE live_flags (
	id TEXT PRIMARY KEY,
	run_id TEXT NOT NULL REFERENCES live_runs (id),
	person TEXT NOT NULL,
	job TEXT NOT NULL DEFAULT '',
	item INTEGER NOT NULL,
	at TEXT NOT NULL,
	cleared_at TEXT,
	cleared_by TEXT
);
CREATE UNIQUE INDEX live_flags_one_open ON live_flags (run_id, person) WHERE cleared_at IS NULL;
