-- The job catalogue (docs/FLEXIBLE-SERVICES-PLAN.md step 2): each team's jobs as rows, leaders
-- change them in Rota setup > Jobs. `key` is permanent and what code and stored rows mean a job
-- by (stream, sound, pro, camera, photo, video); the name is only words. The band's seats stay
-- in band_positions, which Band setup already edits. Nothing is deleted: a job is retired.
CREATE TABLE jobs (
	key TEXT PRIMARY KEY,
	team TEXT NOT NULL,
	name TEXT NOT NULL,
	sort INTEGER NOT NULL DEFAULT 0,
	hue TEXT NOT NULL,
	icon TEXT NOT NULL,
	arrive_minutes INTEGER NOT NULL CHECK (arrive_minutes BETWEEN 0 AND 240),
	day_wide INTEGER NOT NULL DEFAULT 0 CHECK (day_wide IN (0, 1)),
	retired_at TEXT,
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL DEFAULT '',
	changed_by TEXT NOT NULL DEFAULT ''
);

INSERT INTO jobs (key, team, name, sort, hue, icon, arrive_minutes, day_wide) VALUES
	('sound', 'av', 'Sound', 0, 'sound', 'mic', 60, 0),
	('pro', 'av', 'ProPresenter', 1, 'pp', 'slides', 45, 0),
	('stream', 'av', 'Stream', 2, 'stream', 'live', 45, 0),
	('camera', 'av', 'Camera', 3, 'cam', 'camera', 30, 0),
	('photo', 'creative', 'Photo', 0, 'photo', 'image', 30, 1),
	('video', 'creative', 'Video', 1, 'video', 'video', 30, 1);

CREATE TABLE job_history (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL,
	who TEXT NOT NULL,
	job_key TEXT NOT NULL,
	field TEXT NOT NULL,
	old_value TEXT,
	new_value TEXT
);
