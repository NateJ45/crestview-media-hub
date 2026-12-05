-- Team chat, build A1 (docs/CHAT-NEXT-PLAN.md section 1, docs/REFERENCE.md "Team chat"): chat settings, the
-- message bar, the picker, inline replies, spoilers and alt text. App-owned. People are personKey
-- values (rota names or guest:<id>), never emails. Nothing here is emailed, pushed or sent to the
-- Sheet; nothing is deleted (a favourite taken back keeps its row with `removed_at`).

-- A person's own chat choices, kept in the hub so they follow them to another device (never
-- localStorage; only the voice device ids stay on a device). One row, made on the first save.
CREATE TABLE chat_prefs (
	person TEXT PRIMARY KEY,
	-- Appearance: 'cozy' or 'compact' messages, faces on or off, 12 or 24 hour times.
	density TEXT NOT NULL DEFAULT 'cozy',
	avatars INTEGER NOT NULL DEFAULT 1,
	clock24 INTEGER NOT NULL DEFAULT 0,
	-- Accessibility: GIFs play by themselves (then rest after a few loops), and message spacing.
	gif_autoplay INTEGER NOT NULL DEFAULT 1,
	spacing TEXT NOT NULL DEFAULT 'standard',
	-- Privacy: who may START a direct message with me ('team' or 'leaders').
	dm_from TEXT NOT NULL DEFAULT 'team',
	-- Notifications (build B delivers them): the default level for team rooms and for DMs.
	room_level TEXT NOT NULL DEFAULT 'mentions',
	dm_level TEXT NOT NULL DEFAULT 'all',
	updated_at TEXT NOT NULL
);

-- Per room (or DM) notification choice: 'all', 'mentions' or 'nothing', and a mute until a time
-- ('forever' for "until I turn it back on"). Stored now; build B reads it when it delivers.
CREATE TABLE chat_room_prefs (
	person TEXT NOT NULL,
	room_id TEXT NOT NULL,
	level TEXT,
	mute_until TEXT,
	updated_at TEXT NOT NULL,
	PRIMARY KEY (person, room_id)
);

-- The words a person had started in a room, so another device opens with them. Cleared on send.
CREATE TABLE chat_drafts (
	person TEXT NOT NULL,
	room_id TEXT NOT NULL,
	body TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	PRIMARY KEY (person, room_id)
);

-- Favourite GIFs: `gif:<shelf id>` or `giphy:<ref>` (the same ref a posted Giphy GIF carries).
CREATE TABLE chat_gif_favs (
	person TEXT NOT NULL,
	ref TEXT NOT NULL,
	added_at TEXT NOT NULL,
	removed_at TEXT,
	PRIMARY KEY (person, ref)
);
CREATE INDEX chat_gif_favs_person ON chat_gif_favs (person, removed_at, added_at);

-- A picture's alt text in the writer's own words (never written by AI), and "tap to show".
ALTER TABLE chat_pictures ADD COLUMN alt TEXT NOT NULL DEFAULT '';
ALTER TABLE chat_pictures ADD COLUMN spoiler INTEGER NOT NULL DEFAULT 0;

-- An inline reply: the room message this one answers (same room). Threads keep `reply_to`.
ALTER TABLE chat_messages ADD COLUMN ref_id INTEGER;

-- Leaders' order for custom rooms in the rail (lower first, then by name).
ALTER TABLE chat_rooms ADD COLUMN sort INTEGER NOT NULL DEFAULT 0;
