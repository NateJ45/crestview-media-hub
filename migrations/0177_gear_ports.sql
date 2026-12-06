-- Device ports for the booth map (docs/BOOTH-MAP-PLAN.md "Phase 3"). App-owned: the rota sync
-- never touches this, nothing goes to the Sheet and no email is sent. A port is a name, a
-- direction and a signal kind on one gear item ("Ch 1", in, audio). Archive, never delete: a
-- whole-list save archives the ports left out. `gear.ports_at` is the stamp a save is guarded by.
-- There are on purpose NO columns for serial numbers, addresses, passwords or prices.
CREATE TABLE gear_ports (
	id TEXT PRIMARY KEY,
	gear_id TEXT NOT NULL REFERENCES gear (id),
	name TEXT NOT NULL,
	dir TEXT NOT NULL CHECK (dir IN ('in', 'out', 'both')),
	kind TEXT NOT NULL CHECK (kind IN ('audio', 'video', 'network', 'power', 'other')),
	sort INTEGER NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT
);
CREATE INDEX gear_ports_gear ON gear_ports (gear_id, archived_at, sort);

ALTER TABLE gear ADD COLUMN ports_at TEXT NOT NULL DEFAULT '';
