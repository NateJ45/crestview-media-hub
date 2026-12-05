-- Under 18s (docs/REFERENCE.md "Under 18s"). App-owned: the rota sync never touches it and nothing here
-- goes to the Sheet. `person` is the rota name, as in the other "own row" tables. No date of
-- birth is stored: only the month in which the person turns 18. A row is never deleted: it is
-- ended (turned18: the month after they turn 18; removed: marked by mistake), which keeps the
-- guardian contact and the consent as an archive. Guardian columns are read only for
-- `minors.read`.
CREATE TABLE minors (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL COLLATE NOCASE,
	turns18 TEXT NOT NULL,
	guardian_name TEXT NOT NULL DEFAULT '',
	guardian_relationship TEXT NOT NULL DEFAULT '',
	guardian_phone TEXT NOT NULL DEFAULT '',
	guardian_email TEXT NOT NULL DEFAULT '',
	-- A stored preference only: nothing is sent.
	guardian_copy INTEGER NOT NULL DEFAULT 0,
	guardian_by TEXT NOT NULL DEFAULT '',
	guardian_at TEXT,
	-- Consent and the guardian's agreement to contact sharing: NULL = not recorded, 1 yes, 0 no.
	consent_team INTEGER,
	consent_team_by TEXT NOT NULL DEFAULT '',
	consent_team_at TEXT,
	consent_website INTEGER,
	consent_website_by TEXT NOT NULL DEFAULT '',
	consent_website_at TEXT,
	consent_social INTEGER,
	consent_social_by TEXT NOT NULL DEFAULT '',
	consent_social_at TEXT,
	sharing_agreed INTEGER,
	sharing_by TEXT NOT NULL DEFAULT '',
	sharing_at TEXT,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	ended_at TEXT,
	ended_by TEXT,
	ended_reason TEXT CHECK (ended_reason IN ('turned18', 'removed'))
);
CREATE UNIQUE INDEX minors_live ON minors (person) WHERE ended_at IS NULL;
