-- The band practice page (docs/REFERENCE.md "Worship band rota", "Practice page"). App-owned.
-- A setlist row gains the key the song is originally recorded in and plain arrangement notes (a
-- song map such as "V1, C, V2, C, B, C x2": section labels only, never lyrics or chords).
-- `band_playlists` holds one Spotify playlist link per service, written only by
-- src/lib/server/band-setlist.ts; a cleared link is archived, never deleted.
-- `choir_sundays` holds a choir member's own "Can you sing?" for one Sunday date, written only by
-- src/lib/server/choir.ts.
ALTER TABLE band_setlist ADD COLUMN orig_key TEXT NOT NULL DEFAULT '';
ALTER TABLE band_setlist ADD COLUMN notes TEXT NOT NULL DEFAULT '';

CREATE TABLE band_playlists (
	service_key TEXT PRIMARY KEY,
	url TEXT NOT NULL,
	archived_at TEXT,
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);

CREATE TABLE choir_sundays (
	date TEXT NOT NULL,
	person TEXT NOT NULL,
	answer TEXT NOT NULL CHECK (answer IN ('yes', 'no')),
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	PRIMARY KEY (date, person)
);
