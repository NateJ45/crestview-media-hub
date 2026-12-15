-- Flexible services step 6 (docs/FLEXIBLE-SERVICES-PLAN.md, docs/REFERENCE.md "Service types"):
-- a service added in the hub keeps its own start time. The first two keep Setup's ('' here).
-- One added column: no row changes.
ALTER TABLE service_types ADD COLUMN time TEXT NOT NULL DEFAULT '';
