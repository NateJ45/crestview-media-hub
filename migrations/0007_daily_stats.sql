-- One row per day of counts for the coordinators' /admin/report page. App-owned: the rota
-- sync never touches it, and nothing here goes to the Sheet. Counts only, never names.
-- day = yyyy-MM-dd (church time zone), data = versioned JSON from src/lib/server/stats.ts,
-- at = when the row was last written (ISO). The same day is replaced, so the last run wins.
CREATE TABLE daily_stats (
	day TEXT PRIMARY KEY,
	data TEXT NOT NULL,
	at TEXT NOT NULL
);
