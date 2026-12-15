-- Which parts of the hub each team has (docs/TEAMS-AS-DATA-AUDIT.md Part 3, slice 4). This
-- migration only CREATES a table and seeds today's sets for the four teams; it reads and changes no
-- other table. `feature` is a name from src/lib/team-features.ts. A team with no rows reads the code
-- default, so an empty table changes nothing; a team made later is given `base` and `seats`.
CREATE TABLE IF NOT EXISTS team_features (
	team TEXT NOT NULL,
	feature TEXT NOT NULL,
	PRIMARY KEY (team, feature)
);

-- OR IGNORE: a second run adds nothing.
INSERT OR IGNORE INTO team_features (team, feature) VALUES
	('av', 'shared'), ('av', 'booth'), ('av', 'live'), ('av', 'seats'),
	('creative', 'base'), ('creative', 'chatmod'), ('creative', 'seats'), ('creative', 'bandview'),
	('creative', 'shoots'), ('creative', 'studio'), ('creative', 'social'),
	('worship', 'base'), ('worship', 'chatmod'), ('worship', 'live'), ('worship', 'worshiphome'),
	('worship', 'band'), ('worship', 'choir'), ('worship', 'orders'), ('worship', 'services'),
	('youth', 'youth'), ('youth', 'teamdesk');

-- team_features is a shared table (SHARED_TABLES): a running Worker must drop any kept copy.
INSERT INTO data_version (name, v) VALUES ('team_features', 1) ON CONFLICT (name) DO UPDATE SET v = v + 1;
