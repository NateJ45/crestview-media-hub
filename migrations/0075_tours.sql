-- Tours and tips (docs/REFERENCE.md "Tours and tips"). App-owned: the rota sync never replaces it, nothing
-- goes to the Sheet and nothing is emailed. Only ever added to. `person` is the viewer's key
-- (personKey). Rows for a tour or tip say what happened to one version of it; rows with
-- item 'switch' say the person turned tips and tours off or on (the newest one counts).
CREATE TABLE tour_marks (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	person TEXT NOT NULL,
	item TEXT NOT NULL, -- 'tour:<id>', 'tip:<id>' or 'switch'
	version INTEGER NOT NULL DEFAULT 0,
	outcome TEXT NOT NULL CHECK (outcome IN ('shown', 'finished', 'skipped', 'dismissed', 'off', 'on')),
	at TEXT NOT NULL
);
CREATE UNIQUE INDEX tour_marks_once ON tour_marks (person, item, version, outcome) WHERE item <> 'switch';
CREATE INDEX tour_marks_person ON tour_marks (person, id);
