-- The notification centre (/my/for-you and the bell). Everything here is app-owned: the rota
-- sync never replaces these tables, nothing goes to the Sheet and nothing is emailed.
-- `person` is the viewer's key (personKey): the rota name, or "guest:<sign-in id>".

-- The only notifications that cannot be derived from other tables: what the 5-minute pull saw
-- change. kind 'sunday' = a change to one person's own jobs or times; kind 'service' = new
-- Sundays on the rota, person '*' (the whole team). Words are about the reader only: never
-- another volunteer's name. `ref` = the Schedule row id, `date` = the Sunday. Rows older
-- than 90 days are pruned by the pull (src/lib/server/schedule-notices.ts).
CREATE TABLE notifications (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('sunday', 'service')),
	date TEXT NOT NULL,
	ref TEXT NOT NULL DEFAULT '',
	title TEXT NOT NULL,
	detail TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL
);
CREATE INDEX notifications_person ON notifications (person, created_at);

-- One item read by one person (opening it, or "Mark all read"). item = the item's key.
CREATE TABLE notification_reads (
	person TEXT NOT NULL,
	item TEXT NOT NULL,
	at TEXT NOT NULL,
	PRIMARY KEY (person, item)
);

-- Settings, per group. hub 0 hides a group's quieter items (never anything that needs an
-- answer). email is a stored wish only: nothing reads it to send anything.
CREATE TABLE notification_prefs (
	person TEXT NOT NULL,
	grp TEXT NOT NULL CHECK (grp IN ('schedule', 'requests', 'updates', 'meetings')),
	hub INTEGER NOT NULL DEFAULT 1 CHECK (hub IN (0, 1)),
	email INTEGER NOT NULL DEFAULT 0 CHECK (email IN (0, 1)),
	updated_at TEXT NOT NULL,
	PRIMARY KEY (person, grp)
);

-- "I'll be there / Can't" for a meeting (documents kind 'meeting'). D1 only.
CREATE TABLE meeting_rsvps (
	meeting TEXT NOT NULL,
	person TEXT NOT NULL,
	answer TEXT NOT NULL CHECK (answer IN ('yes', 'no')),
	at TEXT NOT NULL,
	PRIMARY KEY (meeting, person)
);
