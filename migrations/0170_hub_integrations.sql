-- Outside tools and church integrations that post nothing themselves (docs/CHAT-NEXT-PLAN.md
-- section 7, README "Hub integrations"). App-owned: nothing here goes to the Sheet, nothing is
-- emailed or pushed, and no row holds a person's name, slide words, lyrics or a secret.

-- One switch per service, all off until an admin turns one on (integrations.manage).
CREATE TABLE service_switches (
	key TEXT PRIMARY KEY,
	enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
	updated_by TEXT,
	updated_at TEXT
);

-- The outbox: each producer writes one row per thing worth a line (`key` is unique, so a thing
-- is told once). The chat build drains it with postHubLine and stamps `taken_at`.
CREATE TABLE hub_events (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	key TEXT NOT NULL UNIQUE,
	kind TEXT NOT NULL,
	room TEXT NOT NULL,
	subject TEXT NOT NULL DEFAULT '',
	text TEXT NOT NULL,
	href TEXT NOT NULL DEFAULT '',
	at TEXT NOT NULL,
	taken_at TEXT
);
CREATE INDEX hub_events_open ON hub_events (taken_at, id);

-- Small producer memory (when it last looked, a peak so far, whether a site was down).
CREATE TABLE hub_state (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL,
	at TEXT NOT NULL
);

-- The playlist ProPresenter has loaded: its name and its presentations' titles, never slide words.
CREATE TABLE booth_playlist (
	id INTEGER PRIMARY KEY,
	name TEXT NOT NULL,
	items TEXT NOT NULL,
	at TEXT NOT NULL
);
