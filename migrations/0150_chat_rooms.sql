-- Team chat step 2 (docs/CHAT-PLAN.md): team rooms, mentions, pins, recent emoji and the GIF
-- shelf's sizes. App-owned like 0144. Nothing is deleted: pinning and unpinning are audited, a
-- mention row stays as the record of the notice.

-- Pinned messages, per room (a leader or the team's lead pins). Null = not pinned.
ALTER TABLE chat_messages ADD COLUMN pinned_at TEXT;
ALTER TABLE chat_messages ADD COLUMN pinned_by TEXT;
CREATE INDEX chat_messages_reply ON chat_messages (reply_to) WHERE reply_to IS NOT NULL;

-- One row per person named with @First in a message they can read. Written only by postMessage.
CREATE TABLE chat_mentions (
	message_id INTEGER NOT NULL REFERENCES chat_messages (id),
	person TEXT NOT NULL,
	room_id TEXT NOT NULL REFERENCES chat_rooms (id),
	at TEXT NOT NULL,
	PRIMARY KEY (message_id, person)
);
CREATE INDEX chat_mentions_person ON chat_mentions (person, at);

-- Each person's recently used emoji for the picker (D1, never localStorage). Kept short.
CREATE TABLE chat_emoji_recent (
	person TEXT NOT NULL,
	emoji TEXT NOT NULL,
	uses INTEGER NOT NULL DEFAULT 1,
	used_at TEXT NOT NULL,
	PRIMARY KEY (person, emoji)
);

-- The GIF shelf: the size and one loop's length, read from the file at upload, so a GIF can stop
-- after a few loops and keep its box before it loads.
ALTER TABLE chat_gifs ADD COLUMN width INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_gifs ADD COLUMN height INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_gifs ADD COLUMN loop_ms INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_gifs ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_emoji ADD COLUMN mime TEXT NOT NULL DEFAULT 'image/png';
ALTER TABLE chat_gifs ADD COLUMN mime TEXT NOT NULL DEFAULT 'image/gif';
