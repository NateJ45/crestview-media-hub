-- What each service type needs (docs/FLEXIBLE-SERVICES-PLAN.md step 3, docs/REFERENCE.md "Service
-- types"): for a type, which jobs and how many people. Read when a new date is made; dates already
-- on the rota never change. Rows are never deleted: need 0 means not on this type. A whole-Sunday
-- job (Photo, Video) belongs to the day, so it has no row here. Church settings, shared-cached.
CREATE TABLE type_jobs (
	type TEXT NOT NULL,
	job TEXT NOT NULL,
	need INTEGER NOT NULL CHECK (need BETWEEN 0 AND 9),
	sort INTEGER NOT NULL DEFAULT 0,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	PRIMARY KEY (type, job)
);
INSERT INTO type_jobs (type, job, need, sort, changed_at, changed_by) VALUES
	('trad', 'stream', 1, 0, '2026-12-14T00:00:00.000Z', 'hub'),
	('trad', 'sound', 1, 1, '2026-12-14T00:00:00.000Z', 'hub'),
	('trad', 'pro', 1, 2, '2026-12-14T00:00:00.000Z', 'hub'),
	('trad', 'camera', 1, 3, '2026-12-14T00:00:00.000Z', 'hub'),
	('cont', 'sound', 1, 0, '2026-12-14T00:00:00.000Z', 'hub'),
	('cont', 'pro', 1, 1, '2026-12-14T00:00:00.000Z', 'hub');
