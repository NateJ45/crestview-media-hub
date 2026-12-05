-- Kit bag (docs/CREATIVE-TOOLS-PLAN.md part 3, docs/REFERENCE.md "Gear, faults and panic cards"). App-owned:
-- the rota sync never touches it, nothing goes to the Sheet and no email or push is sent.
-- Archive, never delete: a loan is closed with returned_at, and archived_at hides a mistake.
-- Photo and video gear only (checked in code). One open loan per item (the partial index): taking
-- is one guarded INSERT, so two people reaching for the same camera cannot both have it.
CREATE TABLE gear_loans (
	id TEXT PRIMARY KEY,
	gear_id TEXT NOT NULL REFERENCES gear (id),
	person TEXT NOT NULL,
	shoot_id TEXT NOT NULL DEFAULT '',
	taken_at TEXT NOT NULL,
	due_on TEXT NOT NULL,
	returned_at TEXT,
	returned_by TEXT NOT NULL DEFAULT '',
	note TEXT NOT NULL DEFAULT '',
	archived_at TEXT
);
CREATE UNIQUE INDEX gear_loans_one_open ON gear_loans (gear_id)
	WHERE returned_at IS NULL AND archived_at IS NULL;
CREATE INDEX gear_loans_person ON gear_loans (person) WHERE returned_at IS NULL;
CREATE INDEX gear_loans_due ON gear_loans (due_on) WHERE returned_at IS NULL AND archived_at IS NULL;
