-- Learning paths: who has done which step of a job's path. App-owned (never synced from the
-- Sheet). The paths themselves are `documents` of kind 'path' (one per job, slug = job).
-- A step taken back is marked undone, never deleted, so the history stays.
CREATE TABLE training_progress (
	id TEXT PRIMARY KEY,
	-- Rota name, as the Schedule and locals.rota use it.
	person TEXT NOT NULL,
	-- camera, sound, pro or stream.
	job TEXT NOT NULL,
	-- PathStep.id inside the job's path.
	step_id TEXT NOT NULL,
	-- guide, video, shadow, beside or alone (the step's kind when it was done).
	kind TEXT NOT NULL,
	-- The Sunday it happened, for the Sunday steps.
	sunday TEXT,
	note TEXT NOT NULL DEFAULT '',
	done_at TEXT NOT NULL,
	done_by TEXT NOT NULL,
	-- What the sign-off did to the Training tab: 'Trained', 'Training', 'unchanged' or 'failed'.
	sheet TEXT,
	undone_at TEXT,
	undone_by TEXT
);

CREATE INDEX training_progress_person ON training_progress (person, job);
