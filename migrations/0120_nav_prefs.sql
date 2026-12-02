-- Team focus, "Show everything" (docs/TEAMS-PLAN.md, step 3). One row per person who has chosen
-- to see every page in the sidebar and phone bar (1) or to keep them focused on their teams (0).
-- No row means the default: on for coordinators and admins, off for everyone else. Only read
-- while the hub setting teamFocus is on. App-owned: the rota sync never touches it and the daily
-- backup picks it up with no change. `person` is the personKey (rota name, or guest:<id>).
CREATE TABLE nav_prefs (
	person TEXT PRIMARY KEY,
	show_everything INTEGER NOT NULL CHECK (show_everything IN (0, 1)),
	updated_at TEXT NOT NULL
);
