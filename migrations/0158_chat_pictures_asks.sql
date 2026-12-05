-- Team chat step 5 (docs/CHAT-PLAN.md, docs/REFERENCE.md "Team chat"): pictures in rooms and "Ask the leaders".
-- App-owned. Nothing is deleted: a picture goes with its message (taken down or hidden, it is
-- served to leaders only). People are personKey values, never names or emails.

-- One picture on one message, stored in R2 under chat/pictures/ with its location stripped first.
-- The message's own words are its caption (empty: "Picture from <first name>"). `media_id` is set
-- when a leader moves the picture to the media library (a draft there; the library's release
-- rules apply from then on).
CREATE TABLE chat_pictures (
	id TEXT PRIMARY KEY,
	message_id INTEGER NOT NULL REFERENCES chat_messages (id),
	room_id TEXT NOT NULL REFERENCES chat_rooms (id),
	r2_key TEXT NOT NULL,
	mime TEXT NOT NULL,
	width INTEGER NOT NULL DEFAULT 0,
	height INTEGER NOT NULL DEFAULT 0,
	bytes INTEGER NOT NULL DEFAULT 0,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	media_id TEXT,
	moved_by TEXT,
	moved_at TEXT
);
CREATE UNIQUE INDEX chat_pictures_message ON chat_pictures (message_id);

-- "Ask the leaders": one room per asker (kind 'ask', an opaque id, created_by = the asker).
CREATE UNIQUE INDEX chat_rooms_ask ON chat_rooms (created_by) WHERE kind = 'ask';
