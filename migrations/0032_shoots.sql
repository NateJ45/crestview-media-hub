-- The Creative team's shoot board (src/lib/server/shoots.ts). App-owned: the rota sync never
-- touches it, nothing here goes to the Sheet and no email is sent. Archive, never delete.
-- shoots.kind is photo, video or both; status is open, done or archived. needs = how many
-- people the coordinator wants. brief is plain text (a shot list, one line per shot).
CREATE TABLE shoots (
	id TEXT PRIMARY KEY,
	date TEXT NOT NULL,
	start TEXT NOT NULL,
	end_time TEXT,
	title TEXT NOT NULL,
	place TEXT NOT NULL DEFAULT '',
	kind TEXT NOT NULL CHECK (kind IN ('photo', 'video', 'both')),
	needs INTEGER NOT NULL CHECK (needs BETWEEN 1 AND 12),
	brief TEXT NOT NULL DEFAULT '',
	album_url TEXT,
	status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'archived')),
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
CREATE INDEX shoots_date ON shoots (date);

-- One row per person taking a shoot. Unclaiming sets archived_at (the row stays); one live
-- claim per person per shoot. job is the part they take (photo or video).
CREATE TABLE shoot_claims (
	shoot_id TEXT NOT NULL REFERENCES shoots (id),
	person TEXT NOT NULL,
	job TEXT NOT NULL CHECK (job IN ('photo', 'video')),
	claimed_at TEXT NOT NULL,
	uploaded_at TEXT,
	upload_note TEXT,
	archived_at TEXT
);
CREATE UNIQUE INDEX shoot_claims_live ON shoot_claims (shoot_id, person) WHERE archived_at IS NULL;
CREATE INDEX shoot_claims_person ON shoot_claims (person) WHERE archived_at IS NULL;
