-- Chat parity package 4 (2026-12-12): a person's own choices and marks, all in D1.
-- chat_prefs: the emoji skin tone (0 none, 1 to 5), link previews on or off, when a room counts
-- as read ('open' or 'end'), the member list open or shut, "pause notifications" until a time,
-- and a status emoji with the moment it clears. chat_presence: Do not disturb.
ALTER TABLE chat_prefs ADD COLUMN skin_tone INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_prefs ADD COLUMN link_previews INTEGER NOT NULL DEFAULT 1;
ALTER TABLE chat_prefs ADD COLUMN read_when TEXT NOT NULL DEFAULT 'open';
ALTER TABLE chat_prefs ADD COLUMN members_open INTEGER NOT NULL DEFAULT 1;
ALTER TABLE chat_prefs ADD COLUMN paused_until TEXT;
ALTER TABLE chat_prefs ADD COLUMN status_emoji TEXT NOT NULL DEFAULT '';
ALTER TABLE chat_prefs ADD COLUMN status_until TEXT;
ALTER TABLE chat_presence ADD COLUMN dnd INTEGER NOT NULL DEFAULT 0;

-- Following a reply thread. A person follows a thread they started or replied to unless they
-- unfollow ("following" 0); "read_id" is the newest reply they have seen. Their own view only.
CREATE TABLE chat_thread_follows (
	person TEXT NOT NULL,
	root_id INTEGER NOT NULL REFERENCES chat_messages (id),
	following INTEGER NOT NULL DEFAULT 1,
	read_id INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (person, root_id)
);

-- A mention or reply marked read from the Mentions page (their own view only; it changes no count).
CREATE TABLE chat_mention_reads (
	person TEXT NOT NULL,
	message_id INTEGER NOT NULL REFERENCES chat_messages (id),
	at TEXT NOT NULL,
	PRIMARY KEY (person, message_id)
);
