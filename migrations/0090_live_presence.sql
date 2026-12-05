-- Live Sunday mode: who has a screen open on the run (docs/REFERENCE.md "Live Sunday mode"). One row per
-- person per run, only for people with a job on the service being called; seen_at moves forward
-- each time their screen asks for the state. The caller's "Stations" strip reads it (first name
-- and job, "following" within the last half minute). App-owned: the rota sync never touches it,
-- nothing goes to the Sheet, and nothing is deleted.
CREATE TABLE live_presence (
	run_id TEXT NOT NULL REFERENCES live_runs (id),
	person TEXT NOT NULL,
	seen_at TEXT NOT NULL,
	PRIMARY KEY (run_id, person)
);
