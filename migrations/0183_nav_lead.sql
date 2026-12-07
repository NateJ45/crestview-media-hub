-- Leaders desks (docs/CREATIVE-SPLIT-PLAN.md step 1, 2026-12-06). One row per person who leads
-- two teams (or an admin) and has switched between "Leaders, AV" and "Leaders, Creative": the
-- desk the leaders' area shows on shared pages. No row means the first team they lead. Same shape
-- as nav_team. App-owned: the rota sync never touches it and the daily backup picks it up with no
-- change. `person` is the personKey (rota name, or guest:<id>). No CHECK on `team`: the code
-- checks it against LEADER_TEAMS (capabilities.ts), so a future team needs no migration.
CREATE TABLE nav_lead (
	person TEXT PRIMARY KEY,
	team TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
