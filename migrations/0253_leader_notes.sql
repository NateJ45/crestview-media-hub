-- "Email my leader" (docs/REFERENCE.md "Email my leader"): one row a note, so a double press sends
-- once. `id` is made when the form opens. The words are never kept, and a row goes after 30 days.
CREATE TABLE leader_notes (
	id TEXT PRIMARY KEY,
	at TEXT NOT NULL,
	person TEXT NOT NULL,
	team TEXT NOT NULL,
	on_date TEXT NOT NULL
);
