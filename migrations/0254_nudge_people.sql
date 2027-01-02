-- "Remind" on the service page: who was reminded of a place they have not answered. One row is one
-- person on one service row, for one team, on one church day, and the key is what keeps it to once a
-- day each. `person` is the name the schedule holds (a band key for the band), `by_person` the leader
-- who pressed it. A row is only the reminder: whether they have answered since is worked out on read,
-- and taking it back deletes it. `service_nudges` (0236) held one row for a whole team; nothing writes
-- it any more, and its rows are read until they are a week old. Not a shared table.
CREATE TABLE service_nudge_people (
	service_id TEXT NOT NULL,
	team TEXT NOT NULL,
	person TEXT NOT NULL,
	day TEXT NOT NULL,
	by_person TEXT NOT NULL,
	at TEXT NOT NULL,
	PRIMARY KEY (service_id, team, person, day)
);
CREATE INDEX service_nudge_people_person ON service_nudge_people (person, at);
