-- This week's worship documents (src/lib/server/worship-docs.ts). App-owned: the rota sync never
-- touches it. Archive, never delete.
--
-- The worship planner emails the orders of worship and the Traditional blocking chart every
-- Wednesday. The rota Apps Script reads them from Gmail and sends each attachment, signed, to
-- POST /api/worship-docs. Only the file and what it belongs to are kept: never the email body,
-- the sender's phone number or the recipient list. Files live in R2 (binding MEDIA) at
-- worship/<id>.
--
-- sunday: yyyy-MM-dd. service: Traditional | Contemporary. kind: order | blocking | other.
-- parsed: JSON read from a Word file (the order's items, or the blocking chart's rows), or null
-- when the file could not be read (a PDF, or a Word file of another shape).
-- message_id + file_name is the source: sending the same attachment again replaces the row.
CREATE TABLE worship_docs (
	id TEXT PRIMARY KEY,
	status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
	sunday TEXT NOT NULL,
	service TEXT NOT NULL CHECK (service IN ('Traditional', 'Contemporary')),
	kind TEXT NOT NULL CHECK (kind IN ('order', 'blocking', 'other')),
	file_name TEXT NOT NULL,
	mime TEXT NOT NULL,
	bytes INTEGER NOT NULL,
	sha256 TEXT NOT NULL,
	parsed TEXT,
	received_at TEXT NOT NULL,
	message_id TEXT NOT NULL,
	imported_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE UNIQUE INDEX worship_docs_source ON worship_docs (message_id, file_name);
CREATE INDEX worship_docs_sunday ON worship_docs (sunday, status);
