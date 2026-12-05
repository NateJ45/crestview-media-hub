-- Team chat build A2 (docs/CHAT-NEXT-PLAN.md 1d and section 4, docs/REFERENCE.md "Team chat"): files, voice
-- messages, link previews, polls and event cards. App-owned; only src/lib/server/chat.ts touches
-- these tables. Nothing is deleted: files go with their message (archived, never removed), votes
-- and answers are taken back (removed_at). People are personKey values, never names or emails.

-- One file on one message (up to 10 a message). Uploaded first for a room the person may post in
-- (message_id NULL until the message is sent; an unsent file is never served), bytes in R2 under
-- chat/files/ with pictures and video stripped of location first. `kind` is picture, video,
-- audio, voice, document or archive. A voice message's transcript is written only when someone
-- asks for it (Whisper through the Workers AI binding), never in a DM.
CREATE TABLE chat_files (
	id TEXT PRIMARY KEY,
	room_id TEXT NOT NULL,
	message_id INTEGER REFERENCES chat_messages (id),
	position INTEGER NOT NULL DEFAULT 0,
	kind TEXT NOT NULL,
	mime TEXT NOT NULL,
	name TEXT NOT NULL,
	bytes INTEGER NOT NULL,
	width INTEGER NOT NULL DEFAULT 0,
	height INTEGER NOT NULL DEFAULT 0,
	duration_ms INTEGER NOT NULL DEFAULT 0,
	r2_key TEXT NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	transcript TEXT,
	transcript_at TEXT,
	archived_at TEXT
);
CREATE INDEX chat_files_message ON chat_files (message_id);
CREATE INDEX chat_files_person ON chat_files (created_by, created_at);

-- Whisper transcripts asked for, per church day: a count only.
CREATE TABLE chat_transcript_days (
	day TEXT PRIMARY KEY,
	calls INTEGER NOT NULL DEFAULT 0
);

-- A fetched page's card, once per address. The picture is the hub's own copy in R2
-- (chat/previews/). `ok` = 0 when the fetch found nothing worth showing (no card is drawn).
CREATE TABLE chat_previews (
	id TEXT PRIMARY KEY,
	url TEXT NOT NULL UNIQUE,
	ok INTEGER NOT NULL DEFAULT 0,
	site TEXT NOT NULL DEFAULT '',
	title TEXT NOT NULL DEFAULT '',
	description TEXT NOT NULL DEFAULT '',
	thumb_key TEXT,
	thumb_mime TEXT,
	fetched_at TEXT NOT NULL
);

-- Which link a message previews: `web` (an https address, card in chat_previews) or `hub` (a hub
-- path, drawn from the hub's own data for readers who can open it). The writer can take it off.
CREATE TABLE chat_message_previews (
	message_id INTEGER PRIMARY KEY REFERENCES chat_messages (id),
	kind TEXT NOT NULL,
	url TEXT NOT NULL,
	removed_at TEXT
);

-- A poll: the message's words are the question.
CREATE TABLE chat_polls (
	message_id INTEGER PRIMARY KEY REFERENCES chat_messages (id),
	room_id TEXT NOT NULL,
	closes_at TEXT NOT NULL,
	hide_results INTEGER NOT NULL DEFAULT 0,
	suggest INTEGER NOT NULL DEFAULT 0,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	closed_at TEXT
);
CREATE INDEX chat_polls_room ON chat_polls (room_id, created_at);

CREATE TABLE chat_poll_options (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	message_id INTEGER NOT NULL REFERENCES chat_messages (id),
	label TEXT NOT NULL,
	added_by TEXT NOT NULL,
	added_at TEXT NOT NULL
);
CREATE INDEX chat_poll_options_message ON chat_poll_options (message_id);

-- One live vote a person a poll; a change or a take-back keeps the old row (removed_at).
CREATE TABLE chat_poll_votes (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	message_id INTEGER NOT NULL,
	option_id INTEGER NOT NULL,
	person TEXT NOT NULL,
	at TEXT NOT NULL,
	removed_at TEXT
);
CREATE UNIQUE INDEX chat_poll_votes_one ON chat_poll_votes (message_id, person)
	WHERE removed_at IS NULL;

-- An event card: the message points at an event or a shoot. Yes is a place on that board (its own
-- paths); Maybe and No are kept here.
CREATE TABLE chat_cards (
	message_id INTEGER PRIMARY KEY REFERENCES chat_messages (id),
	kind TEXT NOT NULL,
	subject_id TEXT NOT NULL
);
CREATE TABLE chat_card_answers (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	message_id INTEGER NOT NULL,
	person TEXT NOT NULL,
	answer TEXT NOT NULL,
	at TEXT NOT NULL,
	removed_at TEXT
);
CREATE UNIQUE INDEX chat_card_answers_one ON chat_card_answers (message_id, person)
	WHERE removed_at IS NULL;
