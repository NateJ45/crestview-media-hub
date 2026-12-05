-- Safeguarding training dates (docs/REFERENCE.md "Safeguarding training dates"). App-owned: the rota sync
-- never touches these, nothing goes to the Sheet and no email is sent. Ended, never deleted.
-- Per person ONLY a training name, the date done and the date it runs out. There are on purpose
-- NO columns for certificate numbers, check results, documents or notes about a person.
CREATE TABLE safeguarding_trainings (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	ended_at TEXT,
	ended_by TEXT
);

CREATE TABLE safeguarding_dates (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL,
	training_id TEXT NOT NULL REFERENCES safeguarding_trainings (id),
	done_on TEXT NOT NULL,
	expires_on TEXT NOT NULL,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	ended_at TEXT,
	ended_by TEXT
);
CREATE INDEX safeguarding_dates_person ON safeguarding_dates (person) WHERE ended_at IS NULL;
