-- Team to-dos and routines (src/lib/server/todos.ts). App-owned: the rota sync never touches
-- it, nothing goes to the Sheet and no email is sent. Archive, never delete.
-- assignee is a Roster name (the person is always locals.rota); NULL = open for anyone to take.
-- status is open, done or archived. kind is a small fixed list (src/lib/todos.ts).
CREATE TABLE todos (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	note TEXT NOT NULL DEFAULT '',
	kind TEXT NOT NULL DEFAULT 'other',
	due TEXT,
	assignee TEXT,
	status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'archived')),
	done_at TEXT,
	done_by TEXT,
	routine_id TEXT,
	period_key TEXT,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
CREATE INDEX todos_open ON todos (status, due);
CREATE INDEX todos_assignee ON todos (assignee) WHERE status = 'open';
-- A routine makes at most one to-do per period, however often the pull or a page asks.
CREATE UNIQUE INDEX todos_routine_period ON todos (routine_id, period_key) WHERE routine_id IS NOT NULL;

-- A to-do that comes back on a schedule. every is week (day = weekday 0 Sunday to 6) or month
-- (day = day of the month 1 to 28). paused_at / archived_at keep the row.
CREATE TABLE todo_routines (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	note TEXT NOT NULL DEFAULT '',
	kind TEXT NOT NULL DEFAULT 'other',
	every TEXT NOT NULL CHECK (every IN ('week', 'month')),
	day INTEGER NOT NULL,
	assignee TEXT,
	created_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	paused_at TEXT,
	archived_at TEXT
);
