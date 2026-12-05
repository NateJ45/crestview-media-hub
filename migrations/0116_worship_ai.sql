-- The AI fallback reader for orders of worship (src/lib/server/worship-ai.ts, docs/REFERENCE.md "Worship
-- documents", docs/SWITCH.md). Both tables are app-owned: nothing goes to the Sheet.
-- Built switched off: worship_ai_settings starts empty, which means off.

-- The one switch (worship.ai, admins). Its own row, apart from the search AI switches.
CREATE TABLE worship_ai_settings (
	id INTEGER PRIMARY KEY, -- always 1
	mode TEXT NOT NULL DEFAULT 'off', -- 'on' or 'off'
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);

-- How many times a day the model was asked and how many reads were kept: a ceiling on use and
-- a number for the admin. Counts only: never a file, its words or who.
CREATE TABLE worship_ai_reads (
	day TEXT PRIMARY KEY, -- church time zone
	calls INTEGER NOT NULL DEFAULT 0,
	kept INTEGER NOT NULL DEFAULT 0
);
