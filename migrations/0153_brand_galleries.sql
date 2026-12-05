-- Brand kit files and shared galleries (docs/REFERENCE.md "Brand kit" and "Galleries").
-- App-owned: nothing goes to the Sheet and nobody is emailed. Archive, never delete.
-- No table here holds a person: `by` columns are Roster/person keys, never shown to viewers.

-- Files uploaded for the brand kit (logos, templates, example pictures). R2 `brand/<id>/<name>`.
CREATE TABLE brand_files (
	id          TEXT PRIMARY KEY,
	name        TEXT NOT NULL,
	mime        TEXT NOT NULL,
	bytes       INTEGER NOT NULL,
	file_key    TEXT NOT NULL,
	status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
	created_at  TEXT NOT NULL,
	created_by  TEXT NOT NULL,
	archived_at TEXT
);

-- A named set of library pictures a leader shares with church staff and chosen teams.
CREATE TABLE galleries (
	id          TEXT PRIMARY KEY,
	title       TEXT NOT NULL,
	note        TEXT NOT NULL DEFAULT '',
	status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
	share_staff INTEGER NOT NULL DEFAULT 0,
	teams       TEXT NOT NULL DEFAULT '[]',
	downloads   INTEGER NOT NULL DEFAULT 0,
	created_at  TEXT NOT NULL,
	created_by  TEXT NOT NULL,
	updated_at  TEXT NOT NULL,
	updated_by  TEXT NOT NULL,
	archived_at TEXT
);

-- The pictures in a gallery, in order. A picture is read live from the library at view time, so
-- one that is later held, withdrawn or archived drops out by itself.
CREATE TABLE gallery_items (
	gallery_id TEXT NOT NULL REFERENCES galleries (id),
	media_id   TEXT NOT NULL,
	position   INTEGER NOT NULL,
	added_at   TEXT NOT NULL,
	PRIMARY KEY (gallery_id, media_id)
);
CREATE INDEX gallery_items_order ON gallery_items (gallery_id, position);

-- Expiring links for someone outside the hub (/g-share/<token>): view and download only. The
-- salt is per link and never in the address; revoking sets revoked_at and the link answers 404.
CREATE TABLE gallery_links (
	id         TEXT PRIMARY KEY,
	gallery_id TEXT NOT NULL REFERENCES galleries (id),
	salt       TEXT NOT NULL,
	label      TEXT NOT NULL DEFAULT '',
	expires_at TEXT NOT NULL,
	created_at TEXT NOT NULL,
	created_by TEXT NOT NULL,
	revoked_at TEXT
);
CREATE INDEX gallery_links_gallery ON gallery_links (gallery_id);
