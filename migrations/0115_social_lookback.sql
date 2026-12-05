-- The social desk's month look-back (docs/SOCIAL-PLAN.md, docs/REFERENCE.md "Social desk"). App-owned: the
-- rota sync never touches these, nothing goes to the Sheet, nobody is emailed. The poster types
-- the numbers by hand from Meta's own insights; the hub never calls Meta. Views are the main
-- number (there is no likes column on purpose). Only `social.manage` ever reads the numbers.
-- Archive, never delete.
--
-- social_months: one row per month ('YYYY-MM', checked in code), the month's average views per day (NULL until
-- entered) and a short note.
CREATE TABLE social_months (
	month TEXT PRIMARY KEY,
	views_per_day INTEGER CHECK (views_per_day IS NULL OR views_per_day >= 0),
	note TEXT NOT NULL DEFAULT '',
	set_by TEXT NOT NULL,
	set_at TEXT NOT NULL
);

-- social_highlights: the month's best posts, typed by hand. `repost` = 1 puts the title (never
-- the numbers) on the planner's "Worth reposting" panel. post_id optionally points at a card.
CREATE TABLE social_highlights (
	id TEXT PRIMARY KEY,
	month TEXT NOT NULL,
	title TEXT NOT NULL,
	platform TEXT NOT NULL DEFAULT 'both' CHECK (platform IN ('instagram', 'facebook', 'both')),
	posted_on TEXT,
	views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
	note TEXT NOT NULL DEFAULT '',
	repost INTEGER NOT NULL DEFAULT 0 CHECK (repost IN (0, 1)),
	post_id TEXT,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	archived_at TEXT,
	archived_by TEXT
);
CREATE INDEX social_highlights_month ON social_highlights (month) WHERE archived_at IS NULL;
CREATE INDEX social_highlights_repost ON social_highlights (repost) WHERE archived_at IS NULL AND repost = 1;
