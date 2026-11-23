-- "I can do this": a volunteer offering to take an open job they are trained for (My Sundays,
-- "Open jobs you're trained for"). App-owned, like slot_requests: a sync never touches it and
-- nothing here is copied to the Sheet. A coordinator puts them in from /admin through the
-- Sheet's signed setSlot with expected '' (src/lib/server/slot-offers.ts). Nobody is emailed.
--
-- status: open (waiting for a coordinator), accepted (a coordinator put them in and the Sheet
-- took it), withdrawn (the volunteer took the offer back), stale (the slot was filled some
-- other way first). Nothing is deleted.
CREATE TABLE slot_offers (
	id TEXT PRIMARY KEY,
	service_id TEXT NOT NULL,
	slot TEXT NOT NULL,
	-- Rota name of the volunteer offering.
	person TEXT NOT NULL,
	created_at TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'open',
	decided_at TEXT,
	-- Rota name of the coordinator who put them in, or the volunteer who withdrew.
	decided_by TEXT NOT NULL DEFAULT ''
);

-- One open offer per slot and person: a second tap fails on this index.
CREATE UNIQUE INDEX slot_offers_one_open ON slot_offers (service_id, slot, person)
	WHERE status = 'open';
CREATE INDEX slot_offers_status ON slot_offers (status, service_id);
