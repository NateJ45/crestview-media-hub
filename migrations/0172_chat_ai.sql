-- Chat AI helpers (server/chat-ai.ts, docs/REFERENCE.md "Team chat", "AI helpers"): counts only.
-- `who` = '*' is the hub's spend that day in tenths of a cent (the daily cost ceiling); any other
-- value is a one-way hash of the day and a person (never a name or key), counting that person's
-- requests that day. Rows older than two days are deleted by the next request. No prompt, no
-- answer and no room is ever stored here.
CREATE TABLE IF NOT EXISTS chat_ai_counts (
	day TEXT NOT NULL,
	who TEXT NOT NULL,
	n INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, who)
);
