-- Two more roles an admin can grant: `worship` (the band and singers) and `worshipLead` (the
-- worship leader). SQLite cannot change a CHECK in place, so the table is rebuilt with the
-- wider list and every row (live and revoked) is copied across unchanged. Same shape as 0012
-- plus the `name` column 0017 added. App-owned: the rota sync never touches it.
CREATE TABLE role_grants_new (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	subject TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('rota', 'email')),
	role TEXT NOT NULL CHECK (role IN ('editor', 'viewer', 'worship', 'worshipLead')),
	granted_by TEXT NOT NULL,
	granted_at TEXT NOT NULL,
	revoked_by TEXT,
	revoked_at TEXT,
	name TEXT
);

INSERT INTO role_grants_new (id, subject, kind, role, granted_by, granted_at, revoked_by, revoked_at, name)
	SELECT id, subject, kind, role, granted_by, granted_at, revoked_by, revoked_at, name FROM role_grants;

DROP TABLE role_grants;
ALTER TABLE role_grants_new RENAME TO role_grants;

CREATE UNIQUE INDEX role_grants_live ON role_grants (kind, subject, role) WHERE revoked_at IS NULL;
