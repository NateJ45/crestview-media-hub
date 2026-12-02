-- Final exams draw their questions from a pool (src/lib/server/courses.ts). A draw is made when
-- someone opens the exam and is used once, by the submit that marks it; an attempt keeps the
-- question ids it marked. App-owned: the rota sync never touches these. person is the person
-- key (personKey). Nothing is deleted: a used draw keeps its used_at.
CREATE TABLE course_draws (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL,
	course TEXT NOT NULL,
	-- JSON array of question ids, in the order they are shown.
	questions TEXT NOT NULL,
	created_at TEXT NOT NULL,
	used_at TEXT
);
CREATE INDEX course_draws_open ON course_draws (person, course, created_at);

-- The question ids an attempt marked (JSON array). NULL on attempts from before pooled exams.
ALTER TABLE course_attempts ADD COLUMN drawn TEXT;
