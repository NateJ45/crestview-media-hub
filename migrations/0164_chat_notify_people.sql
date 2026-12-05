-- Team chat, build B (docs/CHAT-NEXT-PLAN.md 1b, 1c and section 4 "With build B"): announcements,
-- saved messages, a custom status and muting a person for yourself. App-owned. People are
-- personKey values (rota names or guest:<id>), never emails. Nothing is deleted: a saved message
-- or a muted person taken back keeps its row with `removed_at`.

-- A leader's "Mark as announcement": the message stays where it was written; readers of that room
-- get a For you item and the home card. Which leader is the message's own writer or the audit row.
ALTER TABLE chat_messages ADD COLUMN announced_at TEXT;
CREATE INDEX chat_messages_announced ON chat_messages (announced_at) WHERE announced_at IS NOT NULL;

-- Saved messages: one person's own list. Read back only through accessForRoom (a room that has
-- closed to them drops its saved messages out of view, nothing is deleted).
CREATE TABLE chat_saved (
	person TEXT NOT NULL,
	message_id INTEGER NOT NULL,
	saved_at TEXT NOT NULL,
	removed_at TEXT,
	PRIMARY KEY (person, message_id)
);
CREATE INDEX chat_saved_person ON chat_saved (person, removed_at, saved_at);

-- A custom status in the person's own words (never away dates; the editor refuses dates).
ALTER TABLE chat_prefs ADD COLUMN status TEXT NOT NULL DEFAULT '';
ALTER TABLE chat_prefs ADD COLUMN status_at TEXT;

-- A short chime when something lands while the hub is open. Off unless the person turns it on.
ALTER TABLE chat_prefs ADD COLUMN sounds INTEGER NOT NULL DEFAULT 0;

-- Muting a person for yourself: their messages fold shut for you and never notify you. Leaders
-- still see everything and reports are unchanged. `muted` is a personKey.
CREATE TABLE chat_person_mutes (
	person TEXT NOT NULL,
	muted TEXT NOT NULL,
	at TEXT NOT NULL,
	removed_at TEXT,
	PRIMARY KEY (person, muted)
);
