-- Courses (documents kind 'course', src/lib/server/courses.ts): who has finished which lesson
-- and every quiz attempt. App-owned: the rota sync never touches these. person is the rota
-- name (locals.rota). Nothing is deleted: taking a lesson tick back sets undone_at.
CREATE TABLE course_progress (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL,
	-- The course document's slug.
	course TEXT NOT NULL,
	-- CourseLesson.id inside the course.
	lesson_id TEXT NOT NULL,
	done_at TEXT NOT NULL,
	undone_at TEXT
);
CREATE UNIQUE INDEX course_progress_live ON course_progress (person, course, lesson_id)
	WHERE undone_at IS NULL;
CREATE INDEX course_progress_course ON course_progress (course, person);

-- One row per quiz submission. score is a whole percent; answers is JSON {questionId: choice}.
CREATE TABLE course_attempts (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL,
	course TEXT NOT NULL,
	score INTEGER NOT NULL,
	passed INTEGER NOT NULL CHECK (passed IN (0, 1)),
	answers TEXT NOT NULL DEFAULT '{}',
	at TEXT NOT NULL
);
CREATE INDEX course_attempts_person ON course_attempts (person, course, at);
