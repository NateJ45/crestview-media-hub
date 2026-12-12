-- Jobs that pass between two people (2026-12-11, docs/flow-audit/PLAN.md package 7, docs/REFERENCE.md
-- "Shoot board" and "Media requests"). App-owned: nothing goes to the Sheet, nobody is emailed.
--
-- "Ask someone" on a shoot: a leader (shoots.manage) asks one Creative person to take a spot,
-- like a cover ask. The person answers from For you or the Shoots page; a yes takes the spot
-- through the shoot board's own guarded claim, a no (or no answer in 48 hours) goes back to the
-- leader who asked. Rota names only. Archive, never delete: a closed ask keeps its row.
CREATE TABLE shoot_asks (
	id TEXT PRIMARY KEY,
	shoot_id TEXT NOT NULL,
	-- Rota names.
	asked TEXT NOT NULL,
	asked_by TEXT NOT NULL,
	-- photo or video: the spot the yes takes.
	job TEXT NOT NULL,
	asked_at TEXT NOT NULL,
	expires_at TEXT NOT NULL,
	-- open, answering (a yes being written), yes, no, expired, taken (no spot left), withdrawn.
	status TEXT NOT NULL DEFAULT 'open',
	answered_at TEXT
);
CREATE UNIQUE INDEX shoot_asks_one_open ON shoot_asks (shoot_id, asked)
	WHERE status IN ('open', 'answering');
CREATE INDEX shoot_asks_asked ON shoot_asks (asked, status);
CREATE INDEX shoot_asks_by ON shoot_asks (asked_by, answered_at);

-- When a leader last gave a request to someone ("Given to me", and the For you item that tells
-- them). Set only when the person changes; cleared with them.
ALTER TABLE media_requests ADD COLUMN assigned_at TEXT;
