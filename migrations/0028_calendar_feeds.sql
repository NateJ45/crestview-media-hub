-- The personal calendar feed (/cal/<token>.ics, src/lib/server/calendar-feed.ts). App-owned: the
-- rota sync never touches it. One row per rota name: a random salt that is part of what the
-- feed link signs. "Reset the link" replaces the salt, so every older link stops working at
-- once. Nothing else about the person is kept here.
CREATE TABLE calendar_feeds (
	rota TEXT PRIMARY KEY,
	salt TEXT NOT NULL,
	created_at TEXT NOT NULL
);
