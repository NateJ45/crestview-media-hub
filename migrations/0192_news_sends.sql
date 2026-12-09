-- Team news sent to the team (docs/REFERENCE.md "Team news and email words"). App-owned: nothing
-- to the Sheet, archive style (rows are never deleted). One row per post, written once by the
-- leader's "Email and push this to the team" tick or the "Send to the team" button. It holds the
-- post's slug, who pressed it (a rota name), when, whether phones are told too, and how many people
-- the audience was at that moment (a count, never who). `done_at` is set by the 5-minute pull when a
-- full pass left nobody to email. Who got which email is `member_mail` (kind `news`, keyed by
-- person key and slug, never an address).
CREATE TABLE news_sends (
	slug TEXT PRIMARY KEY,
	by_person TEXT NOT NULL,
	at TEXT NOT NULL,
	push INTEGER NOT NULL DEFAULT 1,
	recipients INTEGER NOT NULL DEFAULT 0,
	done_at TEXT
);
-- An older "Email now" press counts as sent (nothing more to do for it).
INSERT OR IGNORE INTO news_sends (slug, by_person, at, push, recipients, done_at)
	SELECT slug, by_person, at, 0, 0, at FROM news_email_now;
