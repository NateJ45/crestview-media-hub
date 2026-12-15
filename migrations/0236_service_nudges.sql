-- "Ask everyone who has not answered" on the service page's team menu (docs/SERVICE-PAGE-PLAN.md
-- section 5, slice 6). One row is one leader's press for one team on one service row: `service_id`
-- is the rota row (`av_sundays.id`), `team` is av, creative or band, `by_person` the leader's key,
-- `at` when, and `day` the church-time date it was pressed. The unique key on (service_id, team,
-- day) is the "at most once a day" rule, so two presses at once make one row. The row is only the
-- ask: who has not answered is worked out when the For you list is built, and nothing here is
-- emailed. Not a shared table (it changes by the minute).
CREATE TABLE service_nudges (
	service_id TEXT NOT NULL,
	team TEXT NOT NULL,
	day TEXT NOT NULL,
	by_person TEXT NOT NULL,
	at TEXT NOT NULL,
	PRIMARY KEY (service_id, team, day)
);
CREATE INDEX service_nudges_at ON service_nudges (at);
