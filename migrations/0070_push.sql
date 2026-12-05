-- Install and push (docs/REFERENCE.md "Install and push"). All app-owned: the rota sync never replaces
-- these, nothing goes to the Sheet and nothing is emailed. Built switched off: push_settings
-- starts empty, which means 'off'. `person` is the viewer's key (personKey).

-- One row per device that asked for notifications. The endpoint and keys are secrets of a
-- sort: never log them, never show them. `session_id` ties the device to a sign-in, so
-- signing out removes it.
CREATE TABLE push_subscriptions (
	id TEXT PRIMARY KEY, -- SHA-256 of the endpoint (hex)
	person TEXT NOT NULL,
	user_id TEXT NOT NULL,
	session_id TEXT NOT NULL,
	endpoint TEXT NOT NULL UNIQUE,
	p256dh TEXT NOT NULL,
	auth TEXT NOT NULL,
	label TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	checked_at TEXT NOT NULL DEFAULT '',
	last_success_at TEXT,
	failure_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX push_subscriptions_person ON push_subscriptions (person);

-- Items already dealt with for a person (pushed, or already waiting when they switched push
-- on): nothing is pushed twice. sent = 1 once a notification carried it.
CREATE TABLE push_items (
	person TEXT NOT NULL,
	item TEXT NOT NULL,
	at TEXT NOT NULL,
	sent INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (person, item)
);

-- One row per notification sent, for the daily cap and the coordinators' counts.
CREATE TABLE push_sends (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL,
	day TEXT NOT NULL, -- church time zone
	sent_at TEXT NOT NULL,
	opened_at TEXT
);
CREATE INDEX push_sends_person ON push_sends (person, day);

-- The admin's switch (/admin/setup). One row at most. 'test' sends only to test_person.
CREATE TABLE push_settings (
	id INTEGER PRIMARY KEY, -- always 1
	mode TEXT NOT NULL CHECK (mode IN ('off', 'test', 'on')),
	test_person TEXT NOT NULL DEFAULT '',
	updated_at TEXT NOT NULL,
	updated_by TEXT NOT NULL
);

-- Who has opened the hub from their home screen: counted, never listed.
CREATE TABLE app_installs (
	person TEXT PRIMARY KEY,
	platform TEXT NOT NULL DEFAULT '',
	first_seen TEXT NOT NULL,
	last_seen TEXT NOT NULL
);

-- "Push to this phone", beside "Show in the hub" and "Also email me".
ALTER TABLE notification_prefs ADD COLUMN push INTEGER NOT NULL DEFAULT 1 CHECK (push IN (0, 1));
