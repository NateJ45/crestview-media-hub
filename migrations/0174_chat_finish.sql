-- Team chat build E (docs/CHAT-NEXT-PLAN.md sections 4 and 7, docs/REFERENCE.md "Build E"): file names
-- in search, and a pinned canvas per room. App-owned; only src/lib/server/chat.ts and
-- src/lib/server/chat-canvas.ts touch these tables. Nothing is deleted.

-- Search finds a chat file by its name (docs/SEARCH.md "Chat messages"). Same topic mechanism as
-- migration 0157: a file arriving on a message, or being archived, marks the 'chat' topic stale
-- so the index rebuilds before the next search reads it.
CREATE TRIGGER search_chat_files_ai AFTER INSERT ON chat_files BEGIN
	INSERT INTO search_changes (topic) VALUES ('chat') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_chat_files_au AFTER UPDATE OF message_id, archived_at, name ON chat_files BEGIN
	INSERT INTO search_changes (topic) VALUES ('chat') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;

-- A room's canvas: one pinned page of Markdown (the guides' dialect, drawn from the parsed
-- AST, never {@html}). `rev` guards a save against a stale page. Archived, never deleted.
CREATE TABLE chat_canvases (
	room_id TEXT PRIMARY KEY REFERENCES chat_rooms (id),
	title TEXT NOT NULL DEFAULT '',
	body TEXT NOT NULL DEFAULT '',
	rev INTEGER NOT NULL DEFAULT 1,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);

-- Every saved version of a canvas, for the leaders who oversee chat.
CREATE TABLE chat_canvas_revisions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	room_id TEXT NOT NULL,
	rev INTEGER NOT NULL,
	title TEXT NOT NULL,
	body TEXT NOT NULL,
	by TEXT NOT NULL,
	at TEXT NOT NULL
);
CREATE INDEX chat_canvas_revisions_room ON chat_canvas_revisions (room_id, rev);
