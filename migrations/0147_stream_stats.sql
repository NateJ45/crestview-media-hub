-- Stream report (README "Stream report"). App-owned: the rota sync never touches these, nothing
-- goes to the Sheet and nothing is emailed. Counts only: no viewer names, no comment text.
-- One row per service day, service label and platform. A person's typed number always stands:
-- a source only fills an empty field and only raises the peak.
CREATE TABLE stream_stats (
	date TEXT NOT NULL,
	service TEXT NOT NULL DEFAULT '',
	platform TEXT NOT NULL,
	peak_viewers INTEGER,
	views_24h INTEGER,
	views_7d INTEGER,
	avg_watch_seconds INTEGER,
	-- 'manual' (a leader typed it) or the adapter id ('youtube', 'subsplash')
	source TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT,
	PRIMARY KEY (date, service, platform)
);
CREATE INDEX stream_stats_date ON stream_stats (date);

-- Stream health lines for a day (stream stopped at 10:42, dropped frames), written only by the
-- booth bridge when it exists. A seam today: nothing writes here yet. Words and times only.
CREATE TABLE stream_health (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	date TEXT NOT NULL,
	at TEXT NOT NULL,
	kind TEXT NOT NULL,
	line TEXT NOT NULL
);
CREATE INDEX stream_health_date ON stream_health (date);
