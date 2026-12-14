-- Flexible services step 5 (docs/FLEXIBLE-SERVICES-PLAN.md, docs/REFERENCE.md "Seats", 2026-12-14):
-- any number of jobs and seats. The master already holds them (`assignments`, one row per seat);
-- this adds the two places that still had a fixed shape. Both are additions: no row changes.

-- The rota mirror: seats past the six old jobs, as {"trad:camera:2": "Sam", ...}. A seat marked
-- not needed is left out. Readers merge it with the columns (src/lib/server/db.ts).
ALTER TABLE services ADD COLUMN seats TEXT NOT NULL DEFAULT '{}';

-- Who can do a job added in the hub. The four AV marks stay in av_training, Photo and Video in
-- creative_marks. One row per job per person, by full name; never deleted.
CREATE TABLE job_marks (
	job TEXT NOT NULL,
	name TEXT NOT NULL,
	value TEXT NOT NULL,
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	PRIMARY KEY (job, name)
);
