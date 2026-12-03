-- The youth account's "OK to post" list (README "Social desk", youth account). App-owned:
-- nothing goes to the Sheet, nothing is emailed, nothing is deleted.
--
-- A young person who is not a hub user, cleared to be recognisable in a youth post because a
-- guardian's permission is on file in the youth leader's own records. Only a first name and a
-- hub-made reference (`id`, written on the paper form) are kept: never a surname, contact
-- details or a date of birth. Who recorded it and when; ended (permission taken back, left, a
-- mistake), never deleted. Read only through src/lib/server/youth-ok.ts.
CREATE TABLE youth_ok (
	id TEXT PRIMARY KEY,
	first_name TEXT NOT NULL,
	recorded_by TEXT NOT NULL,
	recorded_at TEXT NOT NULL,
	ended_by TEXT,
	ended_at TEXT,
	ended_reason TEXT CHECK (ended_reason IS NULL OR ended_reason IN ('withdrawn', 'left', 'mistake'))
);

-- Who an approver says can be recognised in a youth post. A link is removed (removed_at), never
-- deleted. A youth post with a link to an ended entry is not safe to post.
CREATE TABLE youth_ok_posts (
	post_id TEXT NOT NULL,
	ok_id TEXT NOT NULL,
	added_by TEXT NOT NULL,
	added_at TEXT NOT NULL,
	removed_by TEXT,
	removed_at TEXT
);
CREATE UNIQUE INDEX youth_ok_posts_live ON youth_ok_posts (post_id, ok_id) WHERE removed_at IS NULL;
CREATE INDEX youth_ok_posts_ok ON youth_ok_posts (ok_id) WHERE removed_at IS NULL;
