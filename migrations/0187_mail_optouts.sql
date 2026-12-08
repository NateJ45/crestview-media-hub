-- "Stop these emails" (docs/REFERENCE.md "Hub mail", 2026-12-08). App-owned. One row per person and
-- kind of email they stopped: the Friday reminder ('friday'), the Creative shoot-week email
-- ('shoot-week') and the Creative leader alerts ('creative-alerts'). `person` is the rota name in
-- lower case, or the address for someone off the Roster. Starting again sets `undone_at`; nothing
-- is deleted. Sign-in and enquiry emails can never be stopped and have no row.
CREATE TABLE mail_optouts (
	person TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('friday', 'shoot-week', 'creative-alerts')),
	at TEXT NOT NULL,
	undone_at TEXT,
	PRIMARY KEY (person, kind)
);
