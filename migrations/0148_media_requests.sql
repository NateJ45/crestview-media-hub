-- Media requests (src/lib/server/media-requests.ts): church staff and other ministries ask the
-- Media Team for work, and leaders run it on a board. App-owned: the rota sync never touches
-- it, nothing goes to the Sheet, nobody is emailed. Archive, never delete.
-- kind: graphic, slide, video, photos or av. stage: new, accepted, doing, delivered, declined.
-- requester_key is the person's key (rota name, or guest:<id> for church staff); requester_name
-- is the first name shown to leaders. event_id and shoot_id link what a leader made from it
-- once (guarded UPDATE where the column is still NULL).
CREATE TABLE media_requests (
	id TEXT PRIMARY KEY,
	kind TEXT NOT NULL CHECK (kind IN ('graphic', 'slide', 'video', 'photos', 'av')),
	title TEXT NOT NULL,
	details TEXT NOT NULL DEFAULT '',
	due TEXT,
	event_date TEXT,
	event_time TEXT,
	room TEXT NOT NULL DEFAULT '',
	requester_key TEXT NOT NULL,
	requester_name TEXT NOT NULL,
	stage TEXT NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'accepted', 'doing', 'delivered', 'declined')),
	assignee TEXT,
	answer TEXT NOT NULL DEFAULT '',
	event_id TEXT,
	shoot_id TEXT,
	stage_changed_by TEXT,
	stage_changed_at TEXT,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	archived_at TEXT
);
CREATE INDEX media_requests_requester ON media_requests (requester_key) WHERE archived_at IS NULL;
CREATE INDEX media_requests_stage ON media_requests (stage) WHERE archived_at IS NULL;

-- A request's pictures (JPEG, PNG or WebP, location stripped before they are stored in R2 under
-- requests/<request_id>/<id>). Archived with the request, never deleted.
CREATE TABLE media_request_files (
	id TEXT PRIMARY KEY,
	request_id TEXT NOT NULL REFERENCES media_requests (id),
	name TEXT NOT NULL,
	mime TEXT NOT NULL,
	bytes INTEGER NOT NULL,
	created_at TEXT NOT NULL
);
CREATE INDEX media_request_files_request ON media_request_files (request_id);
