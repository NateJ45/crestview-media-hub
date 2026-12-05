-- The hub's Feedback sheet (src/lib/server/feedback.ts, docs/REFERENCE.md "Feedback"). App-owned: the
-- rota sync never touches it, nothing is emailed or sent anywhere, and rows are archived,
-- never deleted. person is the person key (rota name, or guest:<sign-in id>).
CREATE TABLE feedback (
	id TEXT PRIMARY KEY,
	created_at TEXT NOT NULL,
	person TEXT NOT NULL,
	name TEXT NOT NULL,
	doing TEXT NOT NULL DEFAULT '',
	message TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('broke', 'confusing', 'idea')),
	path TEXT NOT NULL DEFAULT '',
	sunday INTEGER NOT NULL DEFAULT 0,
	state TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'noted', 'done')),
	state_at TEXT,
	state_by TEXT,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX feedback_person ON feedback (person, created_at);
CREATE INDEX feedback_state ON feedback (state) WHERE archived_at IS NULL;
