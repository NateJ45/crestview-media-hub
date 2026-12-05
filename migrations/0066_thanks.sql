-- Coordinator thanks (docs/REFERENCE.md "Thanks"). App-owned: nothing goes to the Sheet, nothing is emailed.
-- Private to the receiver and coordinators. Archived, never deleted. `to_person` is the rota name.
CREATE TABLE thanks (
	id TEXT PRIMARY KEY,
	to_person TEXT NOT NULL,
	from_person TEXT NOT NULL,
	reason TEXT NOT NULL,
	note TEXT NOT NULL DEFAULT '',
	-- The Sunday it is about (yyyy-MM-dd), '' when it is not about one day.
	service_date TEXT NOT NULL DEFAULT '',
	-- The church's day it was given, for the per-coordinator daily limit.
	given_on TEXT NOT NULL,
	created_at TEXT NOT NULL,
	-- When the receiver's gentle moment was shown and closed (once).
	seen_at TEXT,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX thanks_to ON thanks (to_person, created_at);
CREATE INDEX thanks_given ON thanks (from_person, given_on);
-- The same coordinator cannot thank the same person for the same thing twice (unless archived).
CREATE UNIQUE INDEX thanks_once ON thanks (from_person, to_person, reason, service_date, given_on)
	WHERE archived_at IS NULL;
