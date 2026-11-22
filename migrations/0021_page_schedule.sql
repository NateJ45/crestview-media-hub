-- "Publish later" for the public pages (/admin/pages/<slug>), handled by
-- src/lib/server/page-schedule.ts. App-owned: the rota sync never touches it.
--
-- Each row is one planned publish. title and meta are the page's working copy exactly as it
-- was when the time was picked, so later edits never sneak out with it. publish_at is UTC.
-- The 5-minute pull (/api/pull) runs runDuePageSchedules: it re-checks the content and that
-- the person who planned it may still publish that page, then sets done_at, with problem
-- filled in when it could not publish. Cancelling sets cancelled_at. Never deleted.
-- One pending row per page: a new plan cancels the old one first.
CREATE TABLE page_schedule (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	document_id TEXT NOT NULL REFERENCES documents (id),
	title TEXT NOT NULL,
	meta TEXT NOT NULL,
	publish_at TEXT NOT NULL,
	created_by TEXT NOT NULL,
	-- The planner's sign-in email, so the runner can check their capability again.
	created_email TEXT NOT NULL,
	created_at TEXT NOT NULL,
	done_at TEXT,
	cancelled_at TEXT,
	problem TEXT
);

CREATE UNIQUE INDEX page_schedule_one_pending ON page_schedule (document_id)
WHERE
	done_at IS NULL
	AND cancelled_at IS NULL;

CREATE INDEX page_schedule_due ON page_schedule (publish_at)
WHERE
	done_at IS NULL
	AND cancelled_at IS NULL;
