-- Leader email holds (docs/REFERENCE.md "Hub mail", "Leader email holds"). App-owned. A leader
-- turns a kind of automatic email off for someone on a team they lead; a hold wins over the
-- person's own choice in email_prefs. `person` is the same key as email_prefs (the rota name in
-- lower case, or the address for someone off the Roster). `kind` is an email setting or 'all'
-- (every email a person could turn off). Rows are never deleted: lifting a hold sets cleared_at.
CREATE TABLE email_holds (
	person TEXT NOT NULL,
	kind TEXT NOT NULL,
	set_by TEXT NOT NULL,
	set_at TEXT NOT NULL,
	cleared_at TEXT,
	PRIMARY KEY (person, kind)
);
