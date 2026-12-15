-- Flexible services step 7 (docs/FLEXIBLE-SERVICES-PLAN.md, docs/REFERENCE.md "Repeating
-- services"): a service can come round on a rule. Additions only: no rota row changes.

-- A service added in the hub: which Sundays it is on ('weekly', 'fortnightly', 'monthly:1,3'),
-- counted from `repeat_from` ('' = every Sunday it has been on).
ALTER TABLE service_types ADD COLUMN repeat_rule TEXT NOT NULL DEFAULT 'weekly';
ALTER TABLE service_types ADD COLUMN repeat_from TEXT NOT NULL DEFAULT '';

-- A special service that comes round: the hub adds its dates to the Schedule. Church settings,
-- no person's own rows. `counts` is JSON, job key to people.
CREATE TABLE repeats (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	type TEXT NOT NULL,
	times TEXT NOT NULL DEFAULT '',
	place_id TEXT NOT NULL DEFAULT '',
	place_other TEXT NOT NULL DEFAULT '',
	counts TEXT NOT NULL,
	rule TEXT NOT NULL,
	starts_on TEXT NOT NULL,
	until_on TEXT NOT NULL DEFAULT '',
	stopped_at TEXT,
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL
);

-- Each date a repeat has put on the Schedule, so a date taken off is never made again.
CREATE TABLE repeat_dates (
	repeat_id TEXT NOT NULL,
	on_date TEXT NOT NULL,
	service_id TEXT NOT NULL,
	PRIMARY KEY (repeat_id, on_date, service_id)
);
