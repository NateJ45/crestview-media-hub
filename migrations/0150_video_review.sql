-- Video review (docs/VIDEO-REVIEW-PLAN.md, docs/REFERENCE.md "Video review"). An edited video is looked at
-- in the hub before it is posted. App-owned: nothing goes to the Sheet and nobody is emailed.
--
--  * video_reviews: one thing under review (a title and what to look for). Archived, never
--    deleted.
--  * video_versions: v1, v2... each a library video (media.id). `decision` is pending, approved
--    or changes, set by a leader; a new version starts pending. Archived, never deleted.
--  * video_comments: pinned to a moment (at_ms, optionally to end_ms), plain text, with replies
--    (parent_id), resolved by anyone on the review. `author` is a person key (a rota name or
--    guest:<id>), never typed into a form; author_first is the first name shown to others.
CREATE TABLE video_reviews (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	note TEXT NOT NULL DEFAULT '',
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);

CREATE TABLE video_versions (
	id TEXT PRIMARY KEY,
	review_id TEXT NOT NULL REFERENCES video_reviews(id),
	n INTEGER NOT NULL,
	media_id TEXT NOT NULL,
	note TEXT NOT NULL DEFAULT '',
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	decision TEXT NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending', 'approved', 'changes')),
	decided_by TEXT,
	decided_at TEXT,
	archived_at TEXT,
	UNIQUE (review_id, n)
);
CREATE INDEX video_versions_media ON video_versions (media_id);

CREATE TABLE video_comments (
	id TEXT PRIMARY KEY,
	version_id TEXT NOT NULL REFERENCES video_versions(id),
	parent_id TEXT,
	author TEXT NOT NULL,
	author_first TEXT NOT NULL,
	at_ms INTEGER,
	end_ms INTEGER,
	body TEXT NOT NULL,
	created_at TEXT NOT NULL,
	resolved_at TEXT,
	resolved_by TEXT,
	archived_at TEXT
);
CREATE INDEX video_comments_version ON video_comments (version_id, at_ms);
