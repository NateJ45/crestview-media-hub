-- "Try a Sunday" enquiries from the public sign-up form. App-owned: the rota sync never
-- touches this table, and nothing here goes to the Sheet. Coordinators read it on /admin.
-- created_at and handled_at are ISO timestamps. ip_hash is a salted hash (never the
-- address), kept only so the form can limit how often one sender posts.
CREATE TABLE enquiries (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	created_at TEXT NOT NULL,
	name TEXT NOT NULL,
	contact TEXT NOT NULL, -- email or phone, as typed
	job TEXT NOT NULL, -- 'sound' | 'pp' | 'stream' | 'cam' | 'any'
	status TEXT NOT NULL DEFAULT 'new', -- 'new' | 'contacted' | 'closed'
	handled_by TEXT,
	handled_at TEXT,
	ip_hash TEXT NOT NULL
);
CREATE INDEX enquiries_created ON enquiries (created_at);
CREATE INDEX enquiries_status ON enquiries (status, created_at);
