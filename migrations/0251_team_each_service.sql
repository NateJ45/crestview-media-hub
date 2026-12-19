-- "Different people at each service", one choice per team (Planning Center plan, step 10).
-- On (1): each service of a day is filled by itself. Off (0): the same people do the whole day.
-- This only adds a column and says what each team already does, so nothing changes on screen:
-- a team whose jobs are all "one person for the whole day" starts off, every other team starts on.
-- It changes no date, no person and no job. The old Worker never reads the column.
ALTER TABLE teams ADD COLUMN each_service INTEGER NOT NULL DEFAULT 1;

UPDATE teams SET each_service = 0
WHERE key IN (SELECT team FROM jobs WHERE retired_at IS NULL GROUP BY team HAVING min(day_wide) = 1);

-- teams is a shared table (SHARED_TABLES): a running Worker must drop any kept copy.
INSERT INTO data_version (name, v) VALUES ('teams', 1) ON CONFLICT (name) DO UPDATE SET v = v + 1;
