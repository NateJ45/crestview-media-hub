-- Faith on home (docs/CHAT-NEXT-PLAN.md section 6, 2026-12-05). One row per person who has chosen
-- an opt-in reading: M'Cheyne's plan, the Heidelberg Catechism's Lord's Day, the Daily Office offer.
-- Each is a switch the person turns on and off; no row, or a 0, means it is off. No streak, no
-- count of days read, no "missed": nothing here records that anyone read anything. App-owned: the
-- rota sync never touches it and the daily backup picks it up with no change. `person` is the
-- personKey (rota name, or guest:<id>).
CREATE TABLE faith_prefs (
	person TEXT PRIMARY KEY,
	mcheyne INTEGER NOT NULL DEFAULT 0 CHECK (mcheyne IN (0, 1)),
	heidelberg INTEGER NOT NULL DEFAULT 0 CHECK (heidelberg IN (0, 1)),
	office INTEGER NOT NULL DEFAULT 0 CHECK (office IN (0, 1)),
	updated_at TEXT NOT NULL
);
