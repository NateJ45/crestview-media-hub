-- One small row per person whose email address the mail service reported as not reaching them
-- (a hard bounce, or a spam complaint). App-owned (src/lib/server/mail-events.ts, docs/REFERENCE.md
-- "Hub mail"). The kind and when only: never the address, subject or any message content.
CREATE TABLE mail_problems (
	person TEXT PRIMARY KEY,
	kind TEXT NOT NULL CHECK (kind IN ('bounced', 'complained')),
	first_seen TEXT NOT NULL,
	last_seen TEXT NOT NULL,
	cleared_at TEXT
);
