-- Member profiles (docs/REFERENCE.md "Profiles and team directory"): what a team member chose to say about
-- themselves. App-owned: the rota sync never touches it and nothing here goes to the Sheet.
-- `person` is the same key as other "my own" rows (the rota name). Contact switches are OFF
-- unless the person turns them on. The email shown comes from the Roster; the hub holds no
-- Roster phone numbers, so `phone` is only what the person typed about themselves.
-- The *_hidden columns are a coordinator's archive-style hide (audited, nothing deleted).
CREATE TABLE profiles (
	person TEXT PRIMARY KEY,
	display_name TEXT NOT NULL DEFAULT '',
	pronouns TEXT NOT NULL DEFAULT '',
	bio TEXT NOT NULL DEFAULT '',
	does TEXT NOT NULL DEFAULT '',
	fact TEXT NOT NULL DEFAULT '',
	phone TEXT NOT NULL DEFAULT '',
	show_email INTEGER NOT NULL DEFAULT 0,
	show_phone INTEGER NOT NULL DEFAULT 0,
	avatar_kind TEXT NOT NULL DEFAULT '' CHECK (avatar_kind IN ('', 'initial', 'emblem', 'photo')),
	avatar_ref TEXT NOT NULL DEFAULT '',
	avatar_tone TEXT NOT NULL DEFAULT '',
	avatar_mime TEXT NOT NULL DEFAULT '',
	picture_hidden_at TEXT,
	picture_hidden_by TEXT,
	text_hidden_at TEXT,
	text_hidden_by TEXT,
	nudged_at TEXT,
	updated_at TEXT NOT NULL
);
