-- How often a feature is used, one counter per day and key, for /admin/report. App-owned: the
-- rota sync never touches it, and nothing here goes to the Sheet. COUNTS ONLY: no name, email,
-- person or session is stored, so a count can never be traced to anyone.
-- day = yyyy-MM-dd (church time zone), key = one of USAGE_KEYS in src/lib/server/usage.ts.
CREATE TABLE usage_counts (
	day TEXT NOT NULL,
	key TEXT NOT NULL,
	n INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, key)
);
