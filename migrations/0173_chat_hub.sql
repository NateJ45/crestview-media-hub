-- Chat build C (docs/CHAT-NEXT-PLAN.md sections 2, 2b, 2c, 4 and 7; README "Team chat"): rooms that
-- make themselves, hub lines, the Hub bot, and the Slack-style tools. App-owned: the rota mirror
-- never touches these. Nothing is deleted: rows are archived, revoked, cancelled or ended. People
-- are personKey values, never names or emails. Only server/chat.ts and server/chat-hub.ts read them.

-- One row per hub line ever posted, keyed on the thing's id and version: the guarded insert that
-- makes "once per thing" true. The link is a hub path drawn beside the line.
CREATE TABLE chat_hub_lines (
	key TEXT PRIMARY KEY,
	kind TEXT NOT NULL,
	room_id TEXT NOT NULL,
	message_id INTEGER,
	href TEXT NOT NULL DEFAULT '',
	at TEXT NOT NULL
);
CREATE INDEX chat_hub_lines_message ON chat_hub_lines (message_id);

-- Line kinds a leader switched off (leader settings). A row with off = 1 stops that kind.
CREATE TABLE chat_line_kinds (
	kind TEXT PRIMARY KEY,
	off INTEGER NOT NULL DEFAULT 0,
	by TEXT NOT NULL,
	at TEXT NOT NULL
);

-- "I've read this" on a room's welcome and rules card, per person.
CREATE TABLE chat_welcome_seen (
	room_id TEXT NOT NULL,
	person TEXT NOT NULL,
	at TEXT NOT NULL,
	PRIMARY KEY (room_id, person)
);

-- help-desk ("Ask the team"): a root message's tag and its Answered mark.
CREATE TABLE chat_forum (
	message_id INTEGER PRIMARY KEY,
	tag TEXT NOT NULL DEFAULT '',
	answered_at TEXT,
	answered_by TEXT
);

-- Per-room rules a room's manager sets: slow mode, leaders-only posting, frozen.
CREATE TABLE chat_room_rules (
	room_id TEXT PRIMARY KEY,
	slow INTEGER NOT NULL DEFAULT 0,
	leaders_only INTEGER NOT NULL DEFAULT 0,
	frozen_at TEXT,
	by TEXT NOT NULL,
	at TEXT NOT NULL
);

-- A strip of links under a room's header.
CREATE TABLE chat_bookmarks (
	id TEXT PRIMARY KEY,
	room_id TEXT NOT NULL,
	label TEXT NOT NULL,
	href TEXT NOT NULL,
	sort INTEGER NOT NULL DEFAULT 0,
	by TEXT NOT NULL,
	at TEXT NOT NULL,
	archived_at TEXT
);
CREATE INDEX chat_bookmarks_room ON chat_bookmarks (room_id, sort);

-- Incoming webhooks: the token is shown once; only its salted SHA-256 is kept.
CREATE TABLE chat_hooks (
	id TEXT PRIMARY KEY,
	room_id TEXT NOT NULL,
	label TEXT NOT NULL,
	salt TEXT NOT NULL,
	hash TEXT NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	revoked_at TEXT,
	last_at TEXT,
	uses INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX chat_hooks_room ON chat_hooks (room_id);
-- Each accepted webhook post, for the hourly limit (counts only, no words).
CREATE TABLE chat_hook_uses (
	hook_id TEXT NOT NULL,
	at TEXT NOT NULL
);
CREATE INDEX chat_hook_uses_at ON chat_hook_uses (hook_id, at);

-- Workflows: a trigger and an action as data, run by the pull.
CREATE TABLE chat_workflows (
	id TEXT PRIMARY KEY,
	room_id TEXT NOT NULL,
	trigger_kind TEXT NOT NULL,
	trigger_value TEXT NOT NULL,
	action_kind TEXT NOT NULL,
	words TEXT NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	archived_at TEXT,
	last_key TEXT NOT NULL DEFAULT ''
);

-- Scheduled sends (leaders): posted by the pull under the leader's own name.
CREATE TABLE chat_scheduled (
	id TEXT PRIMARY KEY,
	room_id TEXT NOT NULL,
	author TEXT NOT NULL,
	body TEXT NOT NULL,
	send_at TEXT NOT NULL,
	created_at TEXT NOT NULL,
	sent_at TEXT,
	message_id INTEGER,
	cancelled_at TEXT
);
CREATE INDEX chat_scheduled_due ON chat_scheduled (send_at) WHERE sent_at IS NULL AND cancelled_at IS NULL;

-- /remind me: a line only the person sees, in the room, once its time comes.
CREATE TABLE chat_reminders (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL,
	room_id TEXT NOT NULL,
	body TEXT NOT NULL,
	due_at TEXT NOT NULL,
	created_at TEXT NOT NULL,
	done_at TEXT
);
CREATE INDEX chat_reminders_person ON chat_reminders (person, room_id, due_at);

-- Edits: the words before each edit, for chat.oversee only.
CREATE TABLE chat_edits (
	message_id INTEGER NOT NULL,
	old_body TEXT NOT NULL,
	at TEXT NOT NULL
);
CREATE INDEX chat_edits_message ON chat_edits (message_id);

-- Meet someone (opt-in, adults only): who opted in, and each month's pairs.
CREATE TABLE chat_meet (
	person TEXT PRIMARY KEY,
	opted_in INTEGER NOT NULL DEFAULT 0,
	at TEXT NOT NULL
);
CREATE TABLE chat_meet_pairs (
	month TEXT NOT NULL,
	a TEXT NOT NULL,
	b TEXT NOT NULL,
	room_id TEXT,
	at TEXT NOT NULL,
	PRIMARY KEY (month, a)
);
