-- Home base marks (docs/TEAMS-PLAN.md "Home base", step 4a). One small row per person and key:
-- `visit` is when someone last left the home page (what "New since your last visit" counts
-- from; value 'quiet' when that visit had nothing new, so "All caught up" is said once and then
-- not again). Later steps add `note`, `resume` and `invite:<key>`. App-owned: the rota sync never
-- touches it and the daily backup picks it up with no change. Rows only move forward or are
-- replaced for the same key; nothing is deleted. `person` is personKey(locals).
CREATE TABLE home_marks (
	person TEXT NOT NULL,
	key TEXT NOT NULL,
	value TEXT NOT NULL DEFAULT '',
	at TEXT NOT NULL,
	PRIMARY KEY (person, key)
);
