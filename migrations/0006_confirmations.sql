-- "I'll be there": a volunteer's own yes for a Sunday they have a job on. App-owned like
-- checklist_ticks and audit, so a sync never touches it. Nothing here goes to the Sheet.
-- slots = the job slot keys (comma list) the person held when they said yes; a yes only
-- counts while those still match the row (see src/lib/server/confirmations.ts).
-- via = 'app' (the button) or 'link' (a later emailed link).
CREATE TABLE confirmations (
	person TEXT NOT NULL,
	service_id TEXT NOT NULL,
	slots TEXT NOT NULL,
	at TEXT NOT NULL,
	via TEXT NOT NULL DEFAULT 'app',
	PRIMARY KEY (person, service_id)
);
