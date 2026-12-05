-- Shared read cache stamps (2026-12-04, docs/PERFORMANCE.md "Shared cache"). One row per table
-- whose reads may be kept in a Worker's memory between requests; `v` goes up in the same batch
-- (or right after the write) that changes the table, so a Worker holding an older copy sees a
-- different number and reads again. A migration that changes rows in one of those tables
-- (documents and the Sheet mirror) must also bump its row:
--   INSERT INTO data_version (name, v) VALUES ('documents', 1) ON CONFLICT (name) DO UPDATE SET v = v + 1;
CREATE TABLE IF NOT EXISTS data_version (
	name TEXT PRIMARY KEY,
	v INTEGER NOT NULL DEFAULT 0
);
