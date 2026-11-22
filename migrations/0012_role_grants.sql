-- Roles an admin grants in the app, on top of what the Sheet gives (Setup C10 coordinators,
-- ADMIN_EMAILS admins). App-owned: the rota sync never touches it. Grants only add a role;
-- they never take one away. Revoking keeps the row (revoked_by, revoked_at): never deleted.
-- subject = lower-case rota name (kind 'rota', Roster column A) or email (kind 'email').
-- A grant applies only to someone who can already sign in (On rota on the Roster).
CREATE TABLE role_grants (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	subject TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('rota', 'email')),
	role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
	granted_by TEXT NOT NULL,
	granted_at TEXT NOT NULL,
	revoked_by TEXT,
	revoked_at TEXT
);

-- One live grant per person and role; revoked rows stay as history.
CREATE UNIQUE INDEX role_grants_live ON role_grants (kind, subject, role) WHERE revoked_at IS NULL;
