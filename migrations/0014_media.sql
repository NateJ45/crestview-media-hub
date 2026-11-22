-- The media library (/admin/media, src/lib/server/media.ts). App-owned: the rota sync never
-- touches it. Archive, never delete.
--
-- One row per picture. The files live in R2 (binding MEDIA) at media/<id>/<width>.jpg, one per
-- web size in `sizes` (resized in the browser before upload, so originals never reach the app).
-- A picture may appear on a public page only once `release_on_file` is 1 and `release_by` names
-- who approved it (photo releases in hand). focal_x / focal_y (0 to 1) keep the important part
-- in view when a slot crops the picture; crop (JSON {x, y, w, h}, fractions) is kept for slots
-- that trim the edges.
CREATE TABLE media (
	id TEXT PRIMARY KEY,
	status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
	name TEXT NOT NULL DEFAULT '',
	alt TEXT NOT NULL,
	caption TEXT NOT NULL DEFAULT '',
	credit TEXT NOT NULL DEFAULT '',
	mime TEXT NOT NULL DEFAULT 'image/jpeg',
	width INTEGER NOT NULL,
	height INTEGER NOT NULL,
	sizes TEXT NOT NULL DEFAULT '[]',
	bytes INTEGER NOT NULL DEFAULT 0,
	focal_x REAL NOT NULL DEFAULT 0.5,
	focal_y REAL NOT NULL DEFAULT 0.5,
	crop TEXT,
	release_on_file INTEGER NOT NULL DEFAULT 0,
	release_by TEXT NOT NULL DEFAULT '',
	release_at TEXT,
	created_at TEXT NOT NULL,
	created_by TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX media_status ON media (status, updated_at DESC);

-- Every change to a picture's words, focal point or release, newest last. `data` is the JSON of
-- the editable fields after the change, so any earlier state can be restored.
-- action: create | save | archive | unarchive | restore
CREATE TABLE media_revisions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	media_id TEXT NOT NULL,
	action TEXT NOT NULL,
	data TEXT NOT NULL,
	edited_by TEXT NOT NULL,
	edited_at TEXT NOT NULL
);
CREATE INDEX media_revisions_media ON media_revisions (media_id, id DESC);
