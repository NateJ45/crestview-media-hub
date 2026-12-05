-- The document library (docs/REFERENCE.md "Document library"). App-owned: the rota sync never touches it,
-- nothing goes to the Sheet and nothing is emailed. Archive, never delete.
-- Files live in R2 (binding MEDIA) under library/<id>/<random>/<name>; a replaced file stays.
-- body is the text of the document, read from the file or typed in; pages are split by a form
-- feed so a search can open a PDF at the right page. visibility 'coordinators' rows must never
-- reach a volunteer: every read goes through src/lib/server/library.ts.
CREATE TABLE library_items (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	kind TEXT NOT NULL,
	room TEXT NOT NULL DEFAULT '',
	jobs TEXT NOT NULL DEFAULT '[]',
	-- yyyy, yyyy-mm or yyyy-mm-dd: the date the document is from, as far as anyone knows.
	dated TEXT NOT NULL DEFAULT '',
	-- A role or a first name, never a full name or contact details.
	source TEXT NOT NULL DEFAULT '',
	summary TEXT NOT NULL DEFAULT '',
	body TEXT NOT NULL DEFAULT '',
	body_from TEXT NOT NULL DEFAULT '' CHECK (body_from IN ('', 'file', 'typed')),
	link TEXT NOT NULL DEFAULT '',
	model TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'current' CHECK (status IN ('current', 'superseded', 'historical')),
	superseded_by TEXT,
	visibility TEXT NOT NULL DEFAULT 'team' CHECK (visibility IN ('team', 'coordinators')),
	gear TEXT NOT NULL DEFAULT '[]',
	guides TEXT NOT NULL DEFAULT '[]',
	file_key TEXT NOT NULL DEFAULT '',
	file_name TEXT NOT NULL DEFAULT '',
	file_type TEXT NOT NULL DEFAULT '',
	file_size INTEGER NOT NULL DEFAULT 0,
	pages INTEGER NOT NULL DEFAULT 0,
	-- Set by scripts/library-import.mjs so running it twice adds nothing.
	import_key TEXT UNIQUE,
	created_at TEXT NOT NULL,
	created_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX library_live ON library_items (archived_at, visibility, kind);

-- Full-text search. The triggers keep it in step with every write, whoever makes it (the app,
-- the import script, a backup restore). The backup skips virtual tables: restoring
-- library_items rebuilds this.
CREATE VIRTUAL TABLE library_fts USING fts5(
	item_id UNINDEXED,
	title,
	summary,
	body,
	extra,
	tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TRIGGER library_fts_insert AFTER INSERT ON library_items BEGIN
	DELETE FROM library_fts WHERE item_id = new.id;
	INSERT INTO library_fts (item_id, title, summary, body, extra)
	VALUES (new.id, new.title, new.summary, new.body, new.model || ' ' || new.source || ' ' || new.file_name);
END;

CREATE TRIGGER library_fts_update AFTER UPDATE OF title, summary, body, model, source, file_name ON library_items BEGIN
	DELETE FROM library_fts WHERE item_id = old.id;
	INSERT INTO library_fts (item_id, title, summary, body, extra)
	VALUES (new.id, new.title, new.summary, new.body, new.model || ' ' || new.source || ' ' || new.file_name);
END;

CREATE TRIGGER library_fts_delete AFTER DELETE ON library_items BEGIN
	DELETE FROM library_fts WHERE item_id = old.id;
END;
