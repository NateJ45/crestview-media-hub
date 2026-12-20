-- Music for a song or a service (docs/FEATURE-RULES.md "Music files"): charts, lyrics, recordings
-- and links a worship leader adds. Written only by src/lib/server/music-store.ts and music-sends.ts.
-- Kept apart from service_orders on purpose: adding a file never changes an order, its history or
-- its alerts. Not in SHARED_TABLES: private to people with a reason to open them. Archive, never delete.

-- One file (kept in R2 under music/) or one link. `songs` is the JSON list of song names it belongs
-- to, as matching keys (music.ts `songKeysOf`), so it is offered when the song is picked again.
CREATE TABLE music_files (
  id TEXT PRIMARY KEY,
  songs TEXT NOT NULL DEFAULT '[]',
  song TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL,
  part TEXT NOT NULL DEFAULT '',
  song_key TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  r2_key TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  added_by TEXT NOT NULL,
  added_at TEXT NOT NULL,
  -- Not offered again; where it is already used it stays.
  retired_at TEXT
);

-- Where a file is used: one item of one service's order, or the whole service (item_id '').
CREATE TABLE music_uses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id TEXT NOT NULL REFERENCES music_files (id),
  service_id TEXT NOT NULL,
  service TEXT NOT NULL,
  item_id TEXT NOT NULL DEFAULT '',
  added_by TEXT NOT NULL,
  added_at TEXT NOT NULL,
  ended_at TEXT
);
CREATE UNIQUE INDEX music_uses_once
  ON music_uses (file_id, service_id, service, item_id) WHERE ended_at IS NULL;
CREATE INDEX music_uses_service ON music_uses (service_id) WHERE ended_at IS NULL;

-- One press of "Send the music" by a leader, with the same rules as service_order_sends: the pull
-- emails only what a press stored, once for the same music (`sig`), and stops what it may not send.
-- `songs` is exactly what goes in the email. `people` are person keys, never addresses.
CREATE TABLE music_sends (
  id TEXT PRIMARY KEY,
  service_id TEXT NOT NULL,
  service TEXT NOT NULL,
  date TEXT NOT NULL,
  sig TEXT NOT NULL,
  songs TEXT NOT NULL,
  people TEXT NOT NULL DEFAULT '[]',
  recipients INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  test INTEGER NOT NULL DEFAULT 0,
  mail_on INTEGER NOT NULL DEFAULT 0,
  by_person TEXT NOT NULL,
  at TEXT NOT NULL,
  started_at TEXT,
  done_at TEXT,
  cancelled_at TEXT,
  stopped_at TEXT,
  stop_reason TEXT
);
CREATE UNIQUE INDEX music_sends_once
  ON music_sends (service_id, service, sig) WHERE cancelled_at IS NULL AND stopped_at IS NULL;
CREATE INDEX music_sends_open
  ON music_sends (at) WHERE done_at IS NULL AND cancelled_at IS NULL AND stopped_at IS NULL;
CREATE INDEX music_sends_date ON music_sends (date);
