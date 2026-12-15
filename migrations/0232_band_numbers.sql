-- The band's numbers live on the service types (docs/FLEXIBLE-SERVICES-PLAN.md step 9): each old
-- band template becomes `type_jobs` rows for the Worship jobs, under the type keys `trad` and
-- `cont`, plus `special` for special services (not a service type: they have no row of their own).
-- `optional` is a seat that is nice to have. `band_templates` is left as it was and no longer read.
ALTER TABLE type_jobs ADD COLUMN optional INTEGER NOT NULL DEFAULT 0;

-- What a leader saved for a kind of service.
INSERT INTO type_jobs (type, job, need, sort, optional, changed_at, changed_by)
SELECT kind, position_id, needed, 0, optional, updated_at, updated_by
FROM band_templates
WHERE archived_at IS NULL AND position_id IN (SELECT key FROM jobs WHERE team = 'worship');

-- Nothing saved for Contemporary: it had the built-in band.
WITH d (job, need, optional) AS (
	VALUES ('leader', 1, 0), ('lead-vocal', 1, 0), ('vocals', 2, 0), ('keys', 1, 0),
		('acoustic', 1, 0), ('electric', 1, 1), ('bass', 1, 0), ('drums', 1, 0)
)
INSERT INTO type_jobs (type, job, need, sort, optional, changed_at, changed_by)
SELECT 'cont', d.job, d.need, 0, d.optional, '2026-12-14T00:00:00.000Z', 'hub'
FROM d
WHERE NOT EXISTS (SELECT 1 FROM band_templates WHERE kind = 'cont' AND archived_at IS NULL)
	AND d.job IN (SELECT key FROM jobs WHERE team = 'worship');

-- A service added in the hub used the special services' band until now.
INSERT INTO type_jobs (type, job, need, sort, optional, changed_at, changed_by)
SELECT t.key, j.job, j.need, 0, j.optional, j.changed_at, j.changed_by
FROM service_types t JOIN type_jobs j ON j.type = 'special'
WHERE t.key LIKE 'svc%' AND j.job IN (SELECT key FROM jobs WHERE team = 'worship')
ON CONFLICT (type, job) DO NOTHING;

-- The usual call time and rehearsal words are per service type too: drop the three-kind CHECK.
CREATE TABLE band_kind_defaults_new (
	kind TEXT PRIMARY KEY,
	call_time TEXT NOT NULL DEFAULT '',
	rehearsal TEXT NOT NULL DEFAULT '',
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);
INSERT INTO band_kind_defaults_new (kind, call_time, rehearsal, updated_at, updated_by)
SELECT kind, call_time, rehearsal, updated_at, updated_by FROM band_kind_defaults;
INSERT INTO band_kind_defaults_new (kind, call_time, rehearsal, updated_at, updated_by)
SELECT t.key, d.call_time, d.rehearsal, d.updated_at, d.updated_by
FROM service_types t JOIN band_kind_defaults d ON d.kind = 'special'
WHERE t.key LIKE 'svc%';
DROP TABLE band_kind_defaults;
ALTER TABLE band_kind_defaults_new RENAME TO band_kind_defaults;

-- type_jobs is a shared table (SHARED_TABLES): a running Worker must drop its kept copy.
INSERT INTO data_version (name, v) VALUES ('type_jobs', 1) ON CONFLICT (name) DO UPDATE SET v = v + 1;
