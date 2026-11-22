-- Editable content of any kind (public pages, checklists, announcements, email templates...),
-- edited in the shared block editor (src/lib/editor) and handled by src/lib/server/documents.ts.
-- App-owned: the rota sync never touches it. Archive, never delete.
--
-- Each row holds a working copy (title, body, meta) that editors save as often as they like,
-- and, once published, the live copy (published_*) that readers see. Publishing copies the
-- working copy over; saving never changes what readers see. status:
--   draft      never published (readers see nothing)
--   published  has a live copy (the working copy may hold unpublished changes)
--   archived   hidden from readers and lists; kept with all its revisions
-- slug is permanent within its kind (links and emails point at it).
-- body is Markdown in the editor's dialect (src/lib/editor/markdown.ts); meta is JSON whose
-- shape belongs to the kind.
CREATE TABLE documents (
	id TEXT PRIMARY KEY,
	kind TEXT NOT NULL,
	slug TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
	title TEXT NOT NULL,
	body TEXT NOT NULL DEFAULT '',
	meta TEXT NOT NULL DEFAULT '{}',
	published_title TEXT,
	published_body TEXT,
	published_meta TEXT,
	published_at TEXT,
	published_by TEXT,
	created_at TEXT NOT NULL,
	created_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT,
	UNIQUE (kind, slug)
);
CREATE INDEX documents_kind ON documents (kind, status, updated_at DESC);

-- Every save, publish, restore, archive and unarchive, newest last. Restoring copies an old
-- revision into the working copy as a new revision, so nothing is ever overwritten.
-- action: create | save | publish | restore | archive | unarchive
CREATE TABLE document_revisions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	document_id TEXT NOT NULL,
	action TEXT NOT NULL,
	title TEXT NOT NULL,
	body TEXT NOT NULL,
	meta TEXT NOT NULL DEFAULT '{}',
	note TEXT NOT NULL DEFAULT '',
	edited_by TEXT NOT NULL,
	edited_at TEXT NOT NULL
);
CREATE INDEX document_revisions_doc ON document_revisions (document_id, id DESC);
