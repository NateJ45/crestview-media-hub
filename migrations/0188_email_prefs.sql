-- Email settings per person (docs/EMAIL-PLAN.md, docs/REFERENCE.md "Hub mail"). App-owned. One row
-- per person and setting they changed: no row means the setting's default (src/lib/email-settings.ts).
-- `person` is the rota name in lower case, or the address for someone off the Roster. It replaces
-- `mail_optouts` (0187), whose live rows are copied here; that table is kept and no longer written.
CREATE TABLE email_prefs (
	person TEXT NOT NULL,
	kind TEXT NOT NULL,
	choice TEXT NOT NULL CHECK (choice IN ('instant', 'weekly', 'off')),
	updated_at TEXT NOT NULL,
	PRIMARY KEY (person, kind)
);

INSERT INTO email_prefs (person, kind, choice, updated_at)
SELECT person,
	CASE kind WHEN 'friday' THEN 'sunday' WHEN 'shoot-week' THEN 'week' ELSE 'leaders' END,
	'off', at
FROM mail_optouts WHERE undone_at IS NULL;
