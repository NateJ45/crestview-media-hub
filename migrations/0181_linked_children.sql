-- Linked children and guardians (docs/GUARDIANS-PLAN.md, Sheet contract 1.12).
-- people.guardian: Roster column T "Guardian" (a rota name, or an email address for a guardian who
-- is not on the team; '' = none). The sync replaces `people` on every pull.
ALTER TABLE people ADD COLUMN guardian TEXT NOT NULL DEFAULT '';

-- App-owned: the rota sync never touches it. Archive-style: a link is ended, never deleted.
-- `child` is the Roster rota name, empty while the link is only an ask (the leader picks the
-- Roster row when they OK it). guardian_rota is a rota name, or '' with guardian_email set for a
-- guardian who is not on the team. asked_name is what the guardian typed, for leaders only.
CREATE TABLE guardian_links (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	child TEXT NOT NULL DEFAULT '',
	guardian_rota TEXT NOT NULL DEFAULT '',
	guardian_email TEXT NOT NULL DEFAULT '',
	state TEXT NOT NULL DEFAULT 'asked', -- 'asked' | 'linked' | 'ended'
	asked_name TEXT NOT NULL DEFAULT '',
	jobs TEXT NOT NULL DEFAULT '',
	asked_by TEXT NOT NULL DEFAULT '',
	asked_at TEXT NOT NULL,
	ok_by TEXT,
	ok_at TEXT,
	ended_by TEXT,
	ended_at TEXT
);
-- One live link per child and guardian pair; one open ask per guardian and typed name.
CREATE UNIQUE INDEX guardian_links_live
	ON guardian_links (child, guardian_rota, guardian_email) WHERE state = 'linked';
CREATE UNIQUE INDEX guardian_links_open_ask
	ON guardian_links (guardian_rota, guardian_email, asked_name) WHERE state = 'asked';
CREATE INDEX guardian_links_guardian ON guardian_links (guardian_rota, guardian_email, state);
CREATE INDEX guardian_links_child ON guardian_links (child, state);

-- The session's "looking at" choice: a rota name, or NULL. Set only by POST /my/acting.
ALTER TABLE "session" ADD COLUMN "acting_for" TEXT;

-- Who actually pressed it when a guardian acts for a child (an id or rota name, never an address).
ALTER TABLE audit ADD COLUMN actor TEXT;
