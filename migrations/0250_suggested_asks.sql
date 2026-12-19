-- Asking the person somebody suggested (docs/REFERENCE.md "Asking the person suggested"). Only adds
-- a table and columns that may be empty, so the code that is live while this runs still works; no
-- row is changed.
--
-- What the form said before the press: 2 = that the person suggested would be asked, told who
-- suggested them, and that the reason goes in the leaders' email. NULL = a page from before that, so
-- nothing it did not say is done with what it sent.
ALTER TABLE declines ADD COLUMN told INTEGER;
ALTER TABLE band_declines ADD COLUMN told INTEGER;
ALTER TABLE choir_sundays ADD COLUMN told INTEGER;

-- An ask the hub made because this person suggested them, NULL for one a leader made.
ALTER TABLE slot_requests ADD COLUMN suggested_by TEXT;

-- The same ask for a band place or a choir Sunday, which have no rota slot of AV's kind. `status` as
-- in slot_requests. Once only: one person is asked once for one place, whoever suggests them.
CREATE TABLE worship_asks (
	id TEXT PRIMARY KEY,
	kind TEXT NOT NULL CHECK (kind IN ('band', 'choir')),
	-- The band service's key (its row and service), or the choir's date.
	ref TEXT NOT NULL,
	date TEXT NOT NULL,
	position_id TEXT NOT NULL DEFAULT '',
	suggested_by TEXT NOT NULL,
	asked TEXT NOT NULL COLLATE NOCASE,
	asked_at TEXT NOT NULL,
	expires_at TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'open',
	answered_at TEXT,
	outcome TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX worship_asks_once ON worship_asks (kind, ref, position_id, asked);
CREATE INDEX worship_asks_open ON worship_asks (status, date);
