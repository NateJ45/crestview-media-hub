-- Assigned learning (docs/REFERENCE.md "Assigned learning"): a leader gives a course, a guide, a job path
-- or a link from the training links to one or more people. One row per person per assignment;
-- `batch` ties the rows of one assignment together. App-owned: nothing goes to the Sheet or the
-- Training tab, nothing is emailed or pushed, and a row is ended (`ended_at`), never deleted.
-- Progress is NOT stored here: it is read from course_progress, reading_progress and
-- training_progress. Only a link, which the hub cannot see being read, keeps a tick of its own
-- (`link_done_at`), set by the person.
CREATE TABLE learning_assigned (
	id TEXT PRIMARY KEY,
	batch TEXT NOT NULL,
	-- course, guide, path or link.
	kind TEXT NOT NULL,
	-- Course slug, guide slug, training job key, or the link's https address.
	ref TEXT NOT NULL,
	-- The title as it was when assigned (a link's own title; the rest are read live).
	title TEXT NOT NULL,
	-- Rota name of the person it was given to (personKey).
	person TEXT NOT NULL,
	-- Rota name of the leader who gave it.
	by_person TEXT NOT NULL,
	note TEXT NOT NULL DEFAULT '',
	-- A gentle "by" date (yyyy-MM-dd) or ''.
	due_on TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	-- Links only: when the person ticked it.
	link_done_at TEXT,
	ended_at TEXT,
	ended_by TEXT
);
-- A person holds one live assignment of a thing at a time; ending it frees the slot.
CREATE UNIQUE INDEX learning_assigned_live ON learning_assigned (person, kind, ref)
	WHERE ended_at IS NULL;
CREATE INDEX learning_assigned_person ON learning_assigned (person, created_at);
