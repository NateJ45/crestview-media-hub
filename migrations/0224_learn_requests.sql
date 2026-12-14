-- "Learn a job on a Sunday" (docs/REFERENCE.md "Asking to learn a job"): a person asks to learn a
-- job on a date, and that job's team leader approves (which writes the date's learner seat) or
-- says not this time. A person's own rows, so never a shared-cache table.
CREATE TABLE learn_requests (
	id TEXT PRIMARY KEY,
	service_id TEXT NOT NULL,
	job TEXT NOT NULL,
	person TEXT NOT NULL,
	created_at TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'declined', 'withdrawn')),
	decided_at TEXT,
	decided_by TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX learn_requests_open ON learn_requests (service_id, person) WHERE status = 'open';
CREATE INDEX learn_requests_status ON learn_requests (status, service_id);
