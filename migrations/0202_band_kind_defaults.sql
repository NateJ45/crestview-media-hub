-- The worship band desk (step 2): the usual call time and rehearsal words for each kind of band
-- service, copied onto a band service when it is first opened. App-owned, written only by
-- src/lib/server/band-rota.ts. One row per kind; no row = blank.
CREATE TABLE band_kind_defaults (
	kind TEXT PRIMARY KEY CHECK (kind IN ('cont', 'trad', 'special')),
	call_time TEXT NOT NULL DEFAULT '',
	rehearsal TEXT NOT NULL DEFAULT '',
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);
