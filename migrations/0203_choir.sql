-- The choir list (docs/REFERENCE.md "Choir"). App-owned: the rota sync never empties it and the
-- daily backup picks it up with no change. Only src/lib/server/choir.ts writes it. The choir has no
-- rota: this is only who is in it, so the choir emails know who to reach. `person` is a Roster rota
-- name or `guest:<sign-in id>` (a worship person off the Roster); never an email address or a
-- phone. Taken off = archived_at set, never deleted; adding again revives the row. Audit rows
-- carry the person key only.
CREATE TABLE choir_members (
	person TEXT PRIMARY KEY,
	since TEXT NOT NULL,
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);
