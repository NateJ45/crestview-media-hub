-- A service's title, a clear and a delete (docs/REFERENCE.md "Title, clear and delete"): what each
-- one was before, so Undo brings it back. Nothing is removed by any of them. `date_changes` also
-- gains two values of `field`, with no change to the table: `off` (a regular service deleted from one
-- date) and `title` (its title there; `type` is the row's id for a special service).
CREATE TABLE service_acts (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL,
	who TEXT NOT NULL,
	on_date TEXT NOT NULL,
	service_id TEXT NOT NULL, -- the rota row
	type TEXT NOT NULL DEFAULT '', -- the service type's key on that row, or '' for a special service
	kind TEXT NOT NULL CHECK (kind IN ('title', 'clear', 'delete')),
	words TEXT NOT NULL, -- for the history
	was TEXT NOT NULL, -- JSON
	undone_at TEXT,
	undone_by TEXT
);
CREATE INDEX service_acts_date ON service_acts (on_date);
