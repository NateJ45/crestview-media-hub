-- "Ask in turn": the hub asks the people who could cover an open job one after another, so a
-- coordinator does not press "Ask" for each. App-owned: a sync never touches it, nothing goes
-- to the Sheet (a yes still fills the slot through the existing ask's setSlot) and nobody is
-- emailed. Rows are ended, never deleted.
-- status: running, filled (someone said yes), exhausted (the list ran out), taken (the job was
-- filled another way), stopped (a coordinator stopped it, or took its ask back), over (the
-- service is over), stuck (a yes the Sheet refused: the coordinator finishes it by hand).
-- step: how many people have been asked so far. Every move is one guarded write that names the
-- step it is leaving, so a retry never skips a person or asks two at once.
CREATE TABLE cover_cascades (
	id TEXT PRIMARY KEY,
	service_id TEXT NOT NULL,
	slot TEXT NOT NULL,
	-- Rota name of the coordinator who started it: every ask is theirs (asked_by).
	started_by TEXT NOT NULL,
	started_at TEXT NOT NULL,
	-- Hours each person gets, from the hub setting when it started.
	wait_hours INTEGER NOT NULL DEFAULT 24,
	status TEXT NOT NULL DEFAULT 'running',
	step INTEGER NOT NULL DEFAULT 0,
	-- Rota name being asked at this step ('' before the first ask).
	current TEXT NOT NULL DEFAULT '',
	ended_at TEXT,
	-- Why it ended, in plain words for the coordinator (never contact details).
	outcome TEXT NOT NULL DEFAULT ''
);

-- One running cascade per slot.
CREATE UNIQUE INDEX cover_cascades_one_running ON cover_cascades (service_id, slot)
	WHERE status = 'running';
CREATE INDEX cover_cascades_slot ON cover_cascades (service_id, slot, started_at);

-- An ask made by a cascade says which one and which step. One ask per step.
ALTER TABLE slot_requests ADD COLUMN cascade_id TEXT;
ALTER TABLE slot_requests ADD COLUMN cascade_step INTEGER;
CREATE UNIQUE INDEX slot_requests_cascade_step ON slot_requests (cascade_id, cascade_step)
	WHERE cascade_id IS NOT NULL;

-- A failed email to the coordinators about a new enquiry is tried again from the 5-minute pull,
-- a bounded number of times (enquiry-notify.ts). Counts the retries only.
ALTER TABLE enquiries ADD COLUMN notify_tries INTEGER NOT NULL DEFAULT 0;
