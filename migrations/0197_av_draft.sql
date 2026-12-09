-- The Draft Rota in the hub (docs/ROTA-MASTER-PLAN.md section 3a, docs/REFERENCE.md "Draft rota
-- helper", 2026-12-09). App-owned, written only by src/lib/server/av-rota.ts. With the Worker
-- secret AV_IN_HUB on, the first pull copies the Sheet's Draft Rota tab in once
-- (`imported_at`), and from then on `setDraftCell` and `applyDraft` read and write these tables
-- and the pull lays them over the snapshot, so the `draft` mirror and every reader stay as they
-- are. The Sheet's tab is never read again. Archive, never delete. Names only, as on the rota.

-- One Draft Rota row, keyed by the Sheet's draft row id; `sort` keeps the Sheet's order.
CREATE TABLE av_draft (
	row_id TEXT PRIMARY KEY,
	sort INTEGER NOT NULL,
	date TEXT NOT NULL,
	special INTEGER NOT NULL DEFAULT 0,
	note TEXT NOT NULL DEFAULT '',
	trad_stream TEXT NOT NULL DEFAULT '',
	trad_sound TEXT NOT NULL DEFAULT '',
	trad_pro TEXT NOT NULL DEFAULT '',
	trad_camera TEXT NOT NULL DEFAULT '',
	cont_sound TEXT NOT NULL DEFAULT '',
	cont_pro TEXT NOT NULL DEFAULT '',
	photo TEXT,
	video TEXT,
	standby TEXT NOT NULL DEFAULT '',
	learning TEXT NOT NULL DEFAULT '',
	away TEXT NOT NULL DEFAULT '[]', -- JSON array of rota names, as the Sheet showed them
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	archived_at TEXT
);

-- The draft's side facts (one row): when it was made, "Apply until", the "Still open" list, and
-- when the one-time import ran (never again once set).
CREATE TABLE av_draft_meta (
	id INTEGER PRIMARY KEY, -- always 1
	filled_at TEXT,
	until TEXT,
	open TEXT NOT NULL DEFAULT '[]', -- JSON, the Sheet's "Still open after this draft" list
	imported_at TEXT NOT NULL
);

-- One row per changed draft cell (the Sheet's Change Log said "Draft: <job>").
CREATE TABLE av_draft_history (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL,
	who TEXT NOT NULL,
	row_id TEXT NOT NULL,
	field TEXT NOT NULL,
	old_value TEXT,
	new_value TEXT
);
CREATE INDEX av_draft_history_row ON av_draft_history (row_id);
