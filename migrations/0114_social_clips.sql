-- The social desk, part 2 (docs/SOCIAL-PLAN.md step 2, docs/REFERENCE.md "Social desk"): the sermon clip
-- picker and the link from a post to the shoot board. App-owned: the rota sync never touches
-- these, nothing goes to the Sheet, nobody is emailed. Archive, never delete.
--
-- social_sermons: one row per week board (week = that board's Monday). The link is the stream
-- recording (https only); the title is optional words for the panel.
CREATE TABLE social_sermons (
	week TEXT PRIMARY KEY,
	link TEXT NOT NULL,
	title TEXT NOT NULL DEFAULT '',
	set_by TEXT NOT NULL,
	set_at TEXT NOT NULL
);

-- social_clips: marks on a week's sermon (start and end in whole seconds, and the line that
-- hooks). ok_by and ok_at are the preacher's OK, given by someone with `clips.approve`.
-- post_id is the post card made from the mark; one mark makes at most one post.
CREATE TABLE social_clips (
	id TEXT PRIMARY KEY,
	week TEXT NOT NULL,
	start_s INTEGER NOT NULL,
	end_s INTEGER NOT NULL CHECK (end_s > start_s),
	hook TEXT NOT NULL,
	note TEXT NOT NULL DEFAULT '',
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	ok_by TEXT,
	ok_at TEXT,
	post_id TEXT,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX social_clips_week ON social_clips (week) WHERE archived_at IS NULL;

-- A post can ask for a shoot: the shoot it drafted on the shoot board (linked once).
ALTER TABLE social_posts ADD COLUMN shoot_id TEXT;
