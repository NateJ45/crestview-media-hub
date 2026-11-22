-- "Can't make it" leading to a covered slot (Hub CMS 10). App-owned, like confirmations:
-- a sync never touches these tables, and nothing here is copied to the Sheet. The slot itself
-- is only ever filled through the Sheet's signed setSlot action (src/lib/server/requests.ts).

-- One row per job a volunteer gave up through "I can't make it" in the hub (the Sheet's
-- Swap Log keeps its own record). suggested = a rota name the volunteer says has already
-- agreed to cover, or ''. The note they typed goes to the Sheet only and is not kept here.
CREATE TABLE declines (
	id TEXT PRIMARY KEY,
	service_id TEXT NOT NULL,
	slot TEXT NOT NULL,
	person TEXT NOT NULL,
	suggested TEXT NOT NULL DEFAULT '',
	at TEXT NOT NULL
);

CREATE INDEX declines_slot ON declines (service_id, slot);
CREATE INDEX declines_at ON declines (at);

-- A coordinator asking one person, in the app, to take one open slot.
-- status: open (waiting), yes (they said yes and the Sheet took it), no (they said no),
-- expired (no answer by expires_at), taken (filled by someone else first),
-- withdrawn (the coordinator took the ask back), failed (the Sheet refused the yes).
-- 'answering' is a short claim while a yes is being written, so a double tap writes once.
CREATE TABLE slot_requests (
	id TEXT PRIMARY KEY,
	service_id TEXT NOT NULL,
	slot TEXT NOT NULL,
	-- Rota names.
	asked TEXT NOT NULL,
	asked_by TEXT NOT NULL,
	asked_at TEXT NOT NULL,
	expires_at TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'open',
	answered_at TEXT,
	-- Why it closed, in plain words for the coordinator (never contact details).
	outcome TEXT NOT NULL DEFAULT ''
);

-- One open request per slot at a time: a second coordinator's ask fails on this index.
CREATE UNIQUE INDEX slot_requests_one_open ON slot_requests (service_id, slot)
	WHERE status IN ('open', 'answering');
CREATE INDEX slot_requests_asked ON slot_requests (asked, status);
CREATE INDEX slot_requests_at ON slot_requests (asked_at);
