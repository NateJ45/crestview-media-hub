-- Booth map plans (docs/BOOTH-MAP-PLAN.md slice 5). A plan is a named change to one map: planned
-- and retiring boxes and lines carry its id. App-owned, nothing to the Sheet, nobody emailed.
-- Archive, never delete. There is on purpose NO price or cost column: the shopping sheet is a link.
CREATE TABLE gear_plans (
	id TEXT PRIMARY KEY,
	map_id TEXT NOT NULL REFERENCES gear_maps (id),
	name TEXT NOT NULL,
	stage TEXT NOT NULL DEFAULT 'idea' CHECK (stage IN ('idea', 'agreed', 'ordered', 'installed', 'dropped')),
	notes TEXT NOT NULL DEFAULT '',
	sheet_url TEXT NOT NULL DEFAULT '',
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX gear_plans_map ON gear_plans (map_id) WHERE archived_at IS NULL;

-- "To check before ordering": a short list per plan. Ticking sets done_by and done_at; archive only.
CREATE TABLE gear_plan_checks (
	id TEXT PRIMARY KEY,
	plan_id TEXT NOT NULL REFERENCES gear_plans (id),
	text TEXT NOT NULL,
	done_by TEXT,
	done_at TEXT,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	archived_at TEXT
);
CREATE INDEX gear_plan_checks_plan ON gear_plan_checks (plan_id) WHERE archived_at IS NULL;

ALTER TABLE gear_map_boxes ADD COLUMN plan_id TEXT NOT NULL DEFAULT '';
ALTER TABLE gear_map_lines ADD COLUMN plan_id TEXT NOT NULL DEFAULT '';
