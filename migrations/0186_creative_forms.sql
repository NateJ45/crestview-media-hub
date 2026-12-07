-- Check-in and training answers from Creative-only people while the hub keeps the Creative rota
-- (docs/CREATIVE-SPLIT-PLAN.md step 8, docs/REFERENCE.md "Creative rota in the hub", 2026-12-06).
-- With CREATIVE_IN_HUB on the Sheet's script refuses checkIn and trainingUpdate for someone it
-- no longer lists, so the hub keeps their answers here for the Creative leads instead. App-owned.
-- `body` is JSON: check-in = services, often, contact, note; training = photo, video, note. Never
-- a phone number or away dates (those stay with Mark away and the directory). Seen, never deleted.
CREATE TABLE creative_forms (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	person TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('check-in', 'training')),
	body TEXT NOT NULL,
	created_at TEXT NOT NULL,
	seen_at TEXT,
	seen_by TEXT
);
CREATE INDEX creative_forms_open ON creative_forms (seen_at, created_at);
