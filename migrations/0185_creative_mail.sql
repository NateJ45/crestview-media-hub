-- Creative emails from the hub (docs/CREATIVE-SPLIT-PLAN.md step 6, docs/REFERENCE.md "Creative
-- emails", 2026-12-06). App-owned. One row per thing and reader, so each email goes once: kind
-- 'week' (ref = the Wednesday), 'cant', 'away', 'fault' (ref = the thing's id), and one 'since' row
-- written the first time the switch is on. Nothing is written while CREATIVE_EMAILS is off. No
-- subject or body is kept. Never deleted.
CREATE TABLE creative_mail (
	kind TEXT NOT NULL,
	ref TEXT NOT NULL,
	person TEXT NOT NULL,
	state TEXT NOT NULL CHECK (state IN ('sending', 'sent', 'failed', 'seen')),
	tries INTEGER NOT NULL DEFAULT 0,
	tried_at TEXT NOT NULL,
	created_at TEXT NOT NULL,
	PRIMARY KEY (kind, ref, person)
);
