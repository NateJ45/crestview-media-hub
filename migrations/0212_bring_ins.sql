-- Bringing a new person in (flow audit package 6, 2026-12-11): a worship leader's "Bring them in" on
-- a Joined sign-up gives the worship role at once and waits here for the band or choir place until
-- the person has signed in (their sign-in id is the place's key). One row per enquiry; `placed_at`
-- is set when the place is made. The address is the one on the enquiry (or typed by the leader for a
-- phone sign-up), kept only to match their first sign-in.
CREATE TABLE IF NOT EXISTS bring_ins (
	enquiry_id INTEGER PRIMARY KEY,
	email TEXT NOT NULL,
	place TEXT NOT NULL CHECK (place IN ('band', 'choir', 'both')),
	created_at TEXT NOT NULL,
	created_by TEXT NOT NULL,
	placed_at TEXT,
	placed_as TEXT
);
CREATE INDEX IF NOT EXISTS bring_ins_email ON bring_ins (email) WHERE placed_at IS NULL;
