-- The events rota (src/lib/server/events.ts, docs/REFERENCE.md "Events rota"): anything the Sunday grid
-- cannot hold, on any date and time, with any crew shape, for one team. App-owned: the rota
-- sync never touches these tables, nothing here goes to the Sheet and nobody is emailed.
-- Archive, never delete (events.status, event_roles.archived_at, event_assignments.archived_at).
CREATE TABLE events (
	id TEXT PRIMARY KEY,
	team TEXT NOT NULL CHECK (team IN ('av', 'creative', 'youth', 'worship')),
	title TEXT NOT NULL,
	date TEXT NOT NULL,
	start TEXT NOT NULL,
	end_time TEXT,
	place TEXT NOT NULL DEFAULT '',
	notes TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'archived')),
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
CREATE INDEX events_date ON events (date);

-- The places an event needs: a name ("Sound", "Keys", "Second camera"), how many, and
-- optionally a Training tab job (camera, sound, pro, stream, photo, video) so only someone
-- Trained for it may take it themselves. Ids are permanent; a role taken off is archived.
CREATE TABLE event_roles (
	id TEXT PRIMARY KEY,
	event_id TEXT NOT NULL REFERENCES events (id),
	name TEXT NOT NULL,
	needs INTEGER NOT NULL CHECK (needs BETWEEN 1 AND 12),
	job_key TEXT CHECK (job_key IN ('camera', 'sound', 'pro', 'stream', 'photo', 'video')),
	position INTEGER NOT NULL DEFAULT 0,
	archived_at TEXT
);
CREATE INDEX event_roles_event ON event_roles (event_id) WHERE archived_at IS NULL;

-- Who is on an event: one row per person per role. source says how they got there (took an
-- open place themselves, or a lead or coordinator put them in; `added_by` is that person). Giving a
-- place back or being taken off sets archived_at; the row stays.
CREATE TABLE event_assignments (
	id TEXT PRIMARY KEY,
	event_id TEXT NOT NULL REFERENCES events (id),
	role_id TEXT NOT NULL REFERENCES event_roles (id),
	person TEXT NOT NULL,
	source TEXT NOT NULL CHECK (source IN ('taken', 'assigned')),
	added_by TEXT NOT NULL,
	at TEXT NOT NULL,
	archived_at TEXT
);
CREATE UNIQUE INDEX event_assignments_live ON event_assignments (role_id, person) WHERE archived_at IS NULL;
CREATE INDEX event_assignments_person ON event_assignments (person) WHERE archived_at IS NULL;
CREATE INDEX event_assignments_event ON event_assignments (event_id) WHERE archived_at IS NULL;
