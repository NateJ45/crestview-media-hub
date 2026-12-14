-- Places and service types (docs/FLEXIBLE-SERVICES-PLAN.md step 1, docs/REFERENCE.md "Places and
-- services"). The rooms the church uses and the two services' own words are data leaders change,
-- not constants. Retired, never deleted. No person's own rows: both tables are shared-cached.
CREATE TABLE places (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	sort INTEGER NOT NULL DEFAULT 0,
	retired_at TEXT,
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL
);
INSERT INTO places (id, name, sort, changed_at, changed_by) VALUES
	('main', 'Main Sanctuary', 0, '2026-12-14T00:00:00.000Z', 'hub'),
	('middle', 'Middle Sanctuary', 1, '2026-12-14T00:00:00.000Z', 'hub');

-- `key` is permanent: code, stored rows and links mean a service by it (trad, cont), never by the
-- name. The names start as Setup's, so a rename made before this step is kept. Setup may list the
-- two in either order: whichever says Contemporary first is read as the Contemporary one.
CREATE TABLE service_types (
	key TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	place_id TEXT NOT NULL DEFAULT '',
	streamed INTEGER NOT NULL DEFAULT 0,
	sort INTEGER NOT NULL DEFAULT 0,
	retired_at TEXT,
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL
);
INSERT INTO service_types (key, name, place_id, streamed, sort, changed_at, changed_by)
WITH setup AS (
	SELECT
		(SELECT NULLIF(TRIM(value), '') FROM av_setup WHERE key = 'service1Name' AND archived_at IS NULL) AS a,
		(SELECT NULLIF(TRIM(value), '') FROM av_setup WHERE key = 'service2Name' AND archived_at IS NULL) AS b
), named AS (
	SELECT
		CASE WHEN a = 'Contemporary' OR b = 'Traditional' THEN b ELSE a END AS trad,
		CASE WHEN a = 'Contemporary' OR b = 'Traditional' THEN a ELSE b END AS cont
	FROM setup
)
SELECT 'trad', COALESCE(trad, 'Traditional'), 'main', 1, 0, '2026-12-14T00:00:00.000Z', 'hub' FROM named
UNION ALL
SELECT 'cont', COALESCE(cont, 'Contemporary'), 'middle', 0, 1, '2026-12-14T00:00:00.000Z', 'hub' FROM named;

-- Append only, like av_history: one row per changed field.
CREATE TABLE catalogue_history (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL,
	who TEXT NOT NULL,
	area TEXT NOT NULL CHECK (area IN ('places', 'types')),
	row_key TEXT NOT NULL,
	field TEXT NOT NULL,
	old_value TEXT,
	new_value TEXT
);
CREATE INDEX catalogue_history_row ON catalogue_history (area, row_key);

-- A special service's own place: a saved place (place_id) or words typed once (place_other).
-- Both empty: it meets where the service it borrows meets.
ALTER TABLE av_sundays ADD COLUMN place_id TEXT NOT NULL DEFAULT '';
ALTER TABLE av_sundays ADD COLUMN place_other TEXT NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN place_id TEXT NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN place_other TEXT NOT NULL DEFAULT '';
