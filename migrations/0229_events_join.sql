-- Flexible services step 8 (docs/FLEXIBLE-SERVICES-PLAN.md): events use the same team job lists and
-- places as the Sunday rota. Additions only, no row changes.
--
-- `job` is the catalogue job a role is tied to (any `jobs.key`); the old `job_key` column can only
-- hold the six first jobs (its CHECK), so it is kept as their copy and readers take
-- COALESCE(job, job_key). Rebuilding the table would mean moving a table `event_assignments` points at.
ALTER TABLE event_roles ADD COLUMN job TEXT;

-- A saved place (`places.id`), or '' for none or somewhere typed once (`events.place`, the words).
ALTER TABLE events ADD COLUMN place_id TEXT NOT NULL DEFAULT '';
