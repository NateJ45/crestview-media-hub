-- Team news and the email templates' send history. App-owned: the rota sync never touches
-- these tables. Announcements themselves and the email templates are rows in `documents`
-- (kinds `announcement` and `email`, src/lib/announcements.ts and src/lib/email-templates.ts),
-- so they get drafts, revisions, restore and archive from the shared store.

-- When each person last opened Team news (/my/news): an item published after this shows
-- "New" on My Sundays. One row per rota name; only ever moves forward.
CREATE TABLE news_seen (
	rota TEXT PRIMARY KEY,
	seen_at TEXT NOT NULL
);

-- One row each time the Sheet's script asks the hub to build emails (POST /api/emails,
-- docs/sheet-contract.md "Emails"). Counts only, never who: kind, how many people, whether
-- it was a preview to the test address or a real send, and the subject line used.
-- Empty until the short emails are switched on (docs/SWITCH.md). Never deleted.
CREATE TABLE email_sends (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	kind TEXT NOT NULL,
	purpose TEXT NOT NULL CHECK (purpose IN ('preview', 'send')),
	people INTEGER NOT NULL,
	built INTEGER NOT NULL,
	subject TEXT NOT NULL,
	at TEXT NOT NULL
);
CREATE INDEX email_sends_at ON email_sends (at DESC);
