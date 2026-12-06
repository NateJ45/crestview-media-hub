-- Shoot reminders (docs/SHOOT-DAY-PLAN.md part 7). App-owned: the rota sync never touches it,
-- nothing goes to the Sheet and no email is sent. Archive, never delete.
--
-- One row per person, shoot and step once it has been made (the unique index is the "once":
-- the pull's INSERT ... ON CONFLICT DO NOTHING in src/lib/server/shoot-reminders.ts). The words
-- are stored as sent so a later edit of the list never rewrites an old note. Delivery is the
-- For you model (kind shoot-reminder) and, with push on, a push.
CREATE TABLE shoot_reminders (
	id TEXT PRIMARY KEY,
	shoot_id TEXT NOT NULL REFERENCES shoots (id),
	person TEXT NOT NULL,
	step TEXT NOT NULL CHECK (step IN ('soon', 'prep', 'go', 'backup', 'upload', 'kit')),
	date TEXT NOT NULL,
	title TEXT NOT NULL,
	detail TEXT NOT NULL,
	href TEXT NOT NULL,
	created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX shoot_reminders_once ON shoot_reminders (shoot_id, person, step);
CREATE INDEX shoot_reminders_person ON shoot_reminders (person, date);

-- A person's own switch: off means no shoot reminders in the hub or on a phone. A row exists
-- only once they have chosen; no row means on.
CREATE TABLE shoot_reminder_prefs (
	person TEXT PRIMARY KEY,
	off INTEGER NOT NULL DEFAULT 0 CHECK (off IN (0, 1)),
	updated_at TEXT NOT NULL
);
