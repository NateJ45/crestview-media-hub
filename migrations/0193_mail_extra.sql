-- Contract 1.17: Roster D "Gets rota" in the people mirror (NULL: an older script), and the
-- extra addresses a leader types for the month-ahead summary (Setup C12 today). App-owned; a
-- removed address is ended, never deleted.
ALTER TABLE people ADD COLUMN gets_rota INTEGER;

CREATE TABLE mail_extra (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	address TEXT NOT NULL,
	added_at TEXT NOT NULL,
	ended_at TEXT
);
