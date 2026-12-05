-- Team chat: direct messages, presence, and room topics (docs/CHAT-PLAN.md "DMs and presence
-- choices", docs/REFERENCE.md "Team chat"). App-owned. Nothing is deleted: leaving a conversation sets
-- `left_at`. People are personKey values (rota names), never emails.

-- A room's topic line (team, custom and Leaders rooms; people who may manage the room set it).
ALTER TABLE chat_rooms ADD COLUMN topic TEXT NOT NULL DEFAULT '';
-- A 1:1 direct message's pair key (the two people, sorted), so the same two people reuse one
-- conversation. Null for every other room, group DMs included.
ALTER TABLE chat_rooms ADD COLUMN dm_key TEXT;
CREATE UNIQUE INDEX chat_rooms_dm_key ON chat_rooms (dm_key) WHERE dm_key IS NOT NULL;

-- Who is in a direct message (kind 'dm'). Chosen, so stored. A person who leaves keeps the row
-- with `left_at`; coming back clears it.
CREATE TABLE chat_dm_members (
	room_id TEXT NOT NULL REFERENCES chat_rooms (id),
	person TEXT NOT NULL,
	joined_at TEXT NOT NULL,
	left_at TEXT,
	PRIMARY KEY (room_id, person)
);
CREATE INDEX chat_dm_members_person ON chat_dm_members (person, left_at);

-- Presence: the last heartbeat from an open hub tab and the last time it saw input. Online,
-- idle or offline is worked out from these; no screen ever shows the times. `invisible` is the
-- person's own choice to show as offline.
CREATE TABLE chat_presence (
	person TEXT PRIMARY KEY,
	seen_at TEXT,
	active_at TEXT,
	invisible INTEGER NOT NULL DEFAULT 0
);
