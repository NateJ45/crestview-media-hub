-- Sunday content prep (docs/PREP-PLAN.md, docs/REFERENCE.md "Sunday prep"). App-owned: the rota sync never
-- touches these, nothing goes to the Sheet and nobody is emailed or pushed. Archive, never delete.
-- Preachers are first names only; there is on purpose no column for an email or a phone.

-- Sermon series: the dates, who preaches, when the art is due and the finished artwork.
CREATE TABLE prep_series (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	first_sunday TEXT NOT NULL,
	last_sunday TEXT NOT NULL,
	preachers TEXT NOT NULL DEFAULT '',
	art_due TEXT NOT NULL DEFAULT '',
	art_status TEXT NOT NULL DEFAULT 'not-started',
	art_media TEXT NOT NULL DEFAULT '',
	art_no_people INTEGER NOT NULL DEFAULT 0,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX prep_series_dates ON prep_series (first_sunday) WHERE archived_at IS NULL;

-- What we need for a Sunday: one row per thing, per Sunday and (optionally) service.
CREATE TABLE prep_needs (
	id TEXT PRIMARY KEY,
	sunday TEXT NOT NULL,
	service TEXT NOT NULL DEFAULT '',
	what TEXT NOT NULL,
	from_who TEXT NOT NULL DEFAULT '',
	due_at TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'waiting',
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX prep_needs_sunday ON prep_needs (sunday) WHERE archived_at IS NULL;

-- The announcement loop: slides and clips from the library, shown in order between their dates.
CREATE TABLE prep_slides (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	kind TEXT NOT NULL DEFAULT 'slide',
	media TEXT NOT NULL,
	no_people INTEGER NOT NULL DEFAULT 0,
	starts_on TEXT NOT NULL,
	ends_on TEXT NOT NULL DEFAULT '',
	position INTEGER NOT NULL DEFAULT 0,
	seconds INTEGER NOT NULL DEFAULT 10,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX prep_slides_live ON prep_slides (position) WHERE archived_at IS NULL;
