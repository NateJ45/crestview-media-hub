-- "Flag as out of date": a volunteer tells the coordinators a document in the library looks
-- wrong or old. App-owned, like slot_offers: a sync never touches it, nothing goes to the Sheet
-- and nobody is emailed. It shows in the coordinators' "Needs you" and on the library's admin
-- page until a coordinator answers it.
--
-- status: open (waiting) or checked (a coordinator looked: it is still right, or they fixed
-- it). Nothing is deleted. The latest answer date is the "Checked" date shown on the document.
CREATE TABLE library_flags (
	id TEXT PRIMARY KEY,
	doc_id TEXT NOT NULL,
	-- Who flagged it (the person key), never shown to other volunteers.
	person TEXT NOT NULL,
	-- What looked wrong, in the person's words (optional, short).
	note TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'open',
	decided_at TEXT,
	decided_by TEXT NOT NULL DEFAULT ''
);

-- One open flag per document and person: a second tap does nothing.
CREATE UNIQUE INDEX library_flags_one_open ON library_flags (doc_id, person)
	WHERE status = 'open';
CREATE INDEX library_flags_status ON library_flags (status, doc_id);
