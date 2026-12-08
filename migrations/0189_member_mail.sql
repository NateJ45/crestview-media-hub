-- Member emails (docs/EMAIL-PLAN.md, docs/REFERENCE.md "Member emails"). App-owned. One row per
-- email the hub claimed for a person: the primary key is what makes each go once. `person` is the
-- rota name in lower case. `state`: 'sending', 'sent', 'failed' (tried again, up to 3 times) or
-- 'digest' (waiting for the weekly email, with its short `title`, `line` and `path`). `capped` = 1
-- counts toward the person's daily cap, shared with phone notifications.
CREATE TABLE member_mail (
	kind TEXT NOT NULL,
	ref TEXT NOT NULL,
	person TEXT NOT NULL,
	state TEXT NOT NULL,
	tries INTEGER NOT NULL DEFAULT 1,
	capped INTEGER NOT NULL DEFAULT 0,
	day TEXT NOT NULL,
	created_at TEXT NOT NULL,
	title TEXT NOT NULL DEFAULT '',
	line TEXT NOT NULL DEFAULT '',
	path TEXT NOT NULL DEFAULT '',
	PRIMARY KEY (kind, ref, person)
);
CREATE INDEX member_mail_day ON member_mail (day, person);
