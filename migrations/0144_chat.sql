-- Team chat (docs/CHAT-PLAN.md, docs/REFERENCE.md "Team chat"). App-owned: the rota mirror never touches it.
-- Every table is made now so later steps (team rooms, Sunday rooms, reports, pictures) add no
-- schema clash; step 1 uses rooms (kind 'thread'), messages and reads. Nothing is ever deleted:
-- a message is taken down by its writer (taken_down_at) or hidden by a leader (hidden_at), and a
-- room is archived. People are personKey values, never names or emails.

CREATE TABLE chat_rooms (
	id TEXT PRIMARY KEY,
	-- team, custom, sunday, thread (leaders and ask-the-leaders arrive as new kinds later)
	kind TEXT NOT NULL,
	-- A thread is "about" one thing: shoot, event (more later). Its readers are the readers of that thing.
	subject_kind TEXT,
	subject_id TEXT,
	title TEXT NOT NULL DEFAULT '',
	-- Team rooms belong to a team id (teams.ts); null otherwise.
	team TEXT,
	-- Bumped on every change a screen should hear about; the socket carries only this number.
	rev INTEGER NOT NULL DEFAULT 0,
	created_by TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	archived_at TEXT
);
CREATE UNIQUE INDEX chat_rooms_subject ON chat_rooms (subject_kind, subject_id)
	WHERE subject_kind IS NOT NULL;

CREATE TABLE chat_messages (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	room_id TEXT NOT NULL REFERENCES chat_rooms (id),
	author TEXT NOT NULL,
	body TEXT NOT NULL,
	reply_to INTEGER REFERENCES chat_messages (id),
	at TEXT NOT NULL,
	edited_at TEXT,
	-- The writer took it down: gone for the team, kept for leaders (chat.oversee).
	taken_down_at TEXT,
	hidden_at TEXT,
	hidden_by TEXT
);
CREATE INDEX chat_messages_room ON chat_messages (room_id, id);
CREATE INDEX chat_messages_author_at ON chat_messages (author, at);

CREATE TABLE chat_reactions (
	message_id INTEGER NOT NULL REFERENCES chat_messages (id),
	person TEXT NOT NULL,
	emoji TEXT NOT NULL,
	at TEXT NOT NULL,
	removed_at TEXT,
	PRIMARY KEY (message_id, person, emoji)
);

-- Last message each person has read in a room. Only ever moves forward.
CREATE TABLE chat_reads (
	room_id TEXT NOT NULL REFERENCES chat_rooms (id),
	person TEXT NOT NULL,
	last_id INTEGER NOT NULL DEFAULT 0,
	at TEXT NOT NULL,
	PRIMARY KEY (room_id, person)
);

CREATE TABLE chat_reports (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	message_id INTEGER NOT NULL REFERENCES chat_messages (id),
	reporter TEXT NOT NULL,
	reason TEXT NOT NULL DEFAULT '',
	at TEXT NOT NULL,
	resolved_at TEXT,
	resolved_by TEXT
);
CREATE INDEX chat_reports_open ON chat_reports (resolved_at);

-- Team emoji and the team GIF shelf: files live in R2 under chat/, never public.
CREATE TABLE chat_emoji (
	id TEXT PRIMARY KEY,
	code TEXT NOT NULL UNIQUE,
	label TEXT NOT NULL,
	r2_key TEXT NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	archived_at TEXT
);

CREATE TABLE chat_gifs (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	r2_key TEXT NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	archived_at TEXT
);
