-- Rota tools (docs/REFERENCE.md "Swaps" and "Rota sync"). App-owned: a sync never touches these, nothing
-- here is copied to the Sheet except through a coordinator's setSlot, and nobody is emailed.

-- When the hub last read the Sheet successfully, whether or not anything had changed. The mirror's
-- meta.syncedAt says when the data last CHANGED; this says when it was last CHECKED.
CREATE TABLE pull_checks (
	-- Always 1: one row.
	id INTEGER PRIMARY KEY,
	checked_at TEXT NOT NULL
);

-- One row per offered swap. person offers their job (service_id, slot); asked is the one person
-- asked, or '' when it is open to everyone trained. taker and want_* are the other side, fixed at
-- the ask for one person and set on accepting an open one. All names are rota names.
--
-- status: open (waiting for an answer), agreed (waiting for a coordinator), approving (claimed
-- while the Sheet is written), done, declined, withdrawn, refused (a coordinator said no),
-- expired, stale (the rota changed first), half (the Sheet took one half and would not put it
-- back: fix by hand). Nothing is deleted.
CREATE TABLE swaps (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL,
	service_id TEXT NOT NULL,
	slot TEXT NOT NULL,
	asked TEXT NOT NULL DEFAULT '',
	taker TEXT NOT NULL DEFAULT '',
	want_service_id TEXT NOT NULL DEFAULT '',
	want_slot TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'open',
	created_at TEXT NOT NULL,
	expires_at TEXT NOT NULL,
	agreed_at TEXT,
	decided_at TEXT,
	decided_by TEXT NOT NULL DEFAULT '',
	-- Why it closed, in plain words (never contact details or away dates).
	outcome TEXT NOT NULL DEFAULT ''
);

-- One live swap per job, on either side of a trade.
CREATE UNIQUE INDEX swaps_one_live ON swaps (service_id, slot)
	WHERE status IN ('open', 'agreed', 'approving');
CREATE UNIQUE INDEX swaps_one_wanted ON swaps (want_service_id, want_slot)
	WHERE status IN ('agreed', 'approving');
CREATE INDEX swaps_status ON swaps (status, expires_at);

-- "Not for me" on an offer open to everyone, so it stops asking that person.
CREATE TABLE swap_passes (
	swap_id TEXT NOT NULL,
	person TEXT NOT NULL,
	at TEXT NOT NULL,
	PRIMARY KEY (swap_id, person)
);
