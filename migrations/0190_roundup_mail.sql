-- Weekly summary and news "Email now" (docs/REFERENCE.md "Member emails"). App-owned.
-- Which setting a waiting line belongs to, so one turned off since is left out of the summary.
ALTER TABLE member_mail ADD COLUMN setting TEXT NOT NULL DEFAULT '';
-- A leader's "Email now" on a published news item. Once per item; rows are never deleted.
CREATE TABLE news_email_now (
	slug TEXT PRIMARY KEY,
	by_person TEXT NOT NULL,
	at TEXT NOT NULL
);
