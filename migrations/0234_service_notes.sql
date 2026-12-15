-- The service page's per-team words for one service (docs/SERVICE-PAGE-PLAN.md section 3 "New tables",
-- slice 3): a short note and a "be there by" time for a team. `service_id` is the rota row's id (a date
-- can hold more than one row, so never key by date). The band's call time stays in
-- `band_services.call_time`; this table never copies it. Written only by src/lib/server/service-notes.ts,
-- one guarded UPDATE on `version`. Archive, never delete; names never go in a row.
CREATE TABLE service_notes (
	service_id TEXT NOT NULL,
	team TEXT NOT NULL CHECK (team IN ('av', 'creative', 'worship')),
	note TEXT NOT NULL DEFAULT '',
	call_time TEXT NOT NULL DEFAULT '',
	version INTEGER NOT NULL DEFAULT 1,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	PRIMARY KEY (service_id, team)
);
