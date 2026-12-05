-- Team workspaces (docs/TEAMS-PLAN.md, 2026-12-05). One row per person who has switched between
-- the AV Team and Creative workspaces: the one the sidebar and phone bar show on shared pages.
-- No row means the first workspace they can enter. App-owned: the rota sync never touches it and
-- the daily backup picks it up with no change. `person` is the personKey (rota name, or guest:<id>).
CREATE TABLE nav_team (
	person TEXT PRIMARY KEY,
	team TEXT NOT NULL CHECK (team IN ('av', 'creative')),
	updated_at TEXT NOT NULL
);
