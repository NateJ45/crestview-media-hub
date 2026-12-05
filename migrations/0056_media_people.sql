-- Who is in a library picture or video (docs/REFERENCE.md "Under 18s"). App-owned. `person` is the rota
-- name. A link is never deleted, only removed (removed_at). A picture with a linked person who
-- was under 18 when it was added is held from public pages until their website consent is
-- yes, or (once they are 18) a coordinator records that they agreed themselves (adult_ok_*).
CREATE TABLE media_people (
	media_id TEXT NOT NULL,
	person TEXT NOT NULL COLLATE NOCASE,
	added_by TEXT NOT NULL,
	added_at TEXT NOT NULL,
	removed_by TEXT,
	removed_at TEXT,
	adult_ok_by TEXT,
	adult_ok_at TEXT
);
CREATE UNIQUE INDEX media_people_live ON media_people (media_id, person) WHERE removed_at IS NULL;
