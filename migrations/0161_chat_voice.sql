-- Voice rooms in team chat (docs/REFERENCE.md "Team chat", "Voice"; server/chat-voice.ts).
-- App-owned. Who is in a call lives in the realtime sidecar's room object only while they are in it;
-- nothing here names anyone in a call.

-- Participant-minutes and joins per calendar month (church time, 'YYYY-MM'): counts only.
CREATE TABLE IF NOT EXISTS voice_usage (
	month TEXT PRIMARY KEY,
	minutes INTEGER NOT NULL DEFAULT 0,
	joins INTEGER NOT NULL DEFAULT 0
);

-- A person's own voice choice that follows them between devices: open mic in Sunday crew rooms
-- (push to talk is the default there). Device ids, the talk key and sensitivity stay on the device.
CREATE TABLE IF NOT EXISTS voice_prefs (
	person TEXT PRIMARY KEY,
	open_mic INTEGER NOT NULL DEFAULT 0,
	updated_at TEXT NOT NULL
);
