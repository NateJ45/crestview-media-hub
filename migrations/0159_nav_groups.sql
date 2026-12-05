-- Sidebar groups inside the Team area (docs/DESIGN.md "Frame", NAV_GROUPS in src/lib/team.ts).
-- One row per person per group they opened (1) or folded (0) by hand; no row means the default
-- (the group holding the current page, and Talk). App-owned: the rota sync never touches it and
-- the daily backup picks it up with no change. `person` is the personKey.
CREATE TABLE nav_groups (
	person TEXT NOT NULL,
	group_id TEXT NOT NULL,
	open INTEGER NOT NULL CHECK (open IN (0, 1)),
	updated_at TEXT NOT NULL,
	PRIMARY KEY (person, group_id)
);
