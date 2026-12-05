-- Live captions (src/lib/server/captions.ts, docs/CAPTIONS-PLAN.md, docs/SWITCH.md). All app-owned:
-- nothing goes to the Sheet. Built switched off: caption_settings starts empty, which means off.
-- No audio is ever stored. caption_lines is a short buffer that is emptied when a run ends.

-- The one switch (captions.switch, admins) and the salt that signs the watch and OBS links.
CREATE TABLE caption_settings (
	id INTEGER PRIMARY KEY, -- always 1
	mode TEXT NOT NULL DEFAULT 'off', -- 'on' or 'off'
	link_salt TEXT NOT NULL DEFAULT '',
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);

-- One row per run. started_by is the person key, never shown to viewers.
CREATE TABLE caption_runs (
	id TEXT PRIMARY KEY,
	label TEXT NOT NULL DEFAULT '',
	started_at TEXT NOT NULL,
	started_by TEXT NOT NULL,
	ended_at TEXT,
	keep INTEGER NOT NULL DEFAULT 0, -- a leader pressed "Keep the transcript" for this run
	chunks INTEGER NOT NULL DEFAULT 0, -- pieces of audio accepted (the per-run limit)
	last_ok_at TEXT, -- the last piece the model read
	last_at TEXT, -- the last piece accepted, for the spacing limit
	paused TEXT -- a calm reason captions are paused right now, or NULL
);
-- One live run at a time.
CREATE UNIQUE INDEX caption_one_live ON caption_runs ((1)) WHERE ended_at IS NULL;

-- The rolling buffer viewers read. Trimmed while running, deleted when the run ends.
CREATE TABLE caption_lines (
	run_id TEXT NOT NULL,
	n INTEGER NOT NULL,
	at TEXT NOT NULL,
	text TEXT NOT NULL,
	PRIMARY KEY (run_id, n)
);

-- Model calls a day (church day): a ceiling on use of the free allowance. Counts only.
CREATE TABLE caption_reads (
	day TEXT PRIMARY KEY,
	calls INTEGER NOT NULL DEFAULT 0
);

-- A transcript a leader chose to keep. Leaders only (captions.transcripts); archive, never delete.
CREATE TABLE caption_transcripts (
	id TEXT PRIMARY KEY,
	run_id TEXT NOT NULL,
	label TEXT NOT NULL DEFAULT '',
	started_at TEXT NOT NULL,
	ended_at TEXT NOT NULL,
	text TEXT NOT NULL,
	created_by TEXT NOT NULL,
	archived_at TEXT
);
