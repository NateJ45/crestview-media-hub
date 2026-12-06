// Team to-dos and routines (D1: todos, todo_routines; migration 0145). App-owned: nothing goes to
// the Sheet and nobody is emailed. Anyone on the team (`todos.read`) adds a to-do for themselves
// or for anyone to take, takes an open one, gives one back and ticks their own; leaders
// (`todos.manage`) also hand one to a person, edit, archive and run routines. The person is ALWAYS
// `locals.rota`, never a form field; a leader's pick is resolved on the server (`resolvePersonKey`).
// Archive, never delete. Audit rows keep ids only.
//
// Taking one is a single guarded UPDATE (still open, still nobody's), so two people reaching for
// the same job cannot both get it. A routine makes at most one to-do per period: the unique
// index on (routine_id, period_key) makes `runRoutines` safe to call from the pull and a page.
import { audit } from './db.js';
import {
	cleanRoutineInput,
	cleanTodoInput,
	occurrenceToMake,
	type Routine,
	type RoutineEvery,
	type Todo,
	type TodoKind,
	type TodoProblem,
	type TodoStatus
} from '#lib/todos.js';

interface TodoRow {
	id: string;
	title: string;
	note: string;
	kind: string;
	due: string | null;
	assignee: string | null;
	status: string;
	done_at: string | null;
	done_by: string | null;
	routine_id: string | null;
	created_by: string;
	created_at: string;
}

const toTodo = (r: TodoRow): Todo => ({
	id: r.id,
	title: r.title,
	note: r.note,
	kind: r.kind as TodoKind,
	due: r.due,
	assignee: r.assignee,
	status: r.status as TodoStatus,
	doneAt: r.done_at,
	doneBy: r.done_by,
	routineId: r.routine_id,
	createdBy: r.created_by,
	createdAt: r.created_at
});

const COLS = `id, title, note, kind, due, assignee, status, done_at, done_by, routine_id, created_by, created_at`;

/** Every to-do that is not archived. Views are cut in #lib/todos.js. */
export async function listTodos(db: D1Database): Promise<Todo[]> {
	const { results } = await db
		.prepare(`SELECT ${COLS} FROM todos WHERE status != 'archived' ORDER BY created_at`)
		.all<TodoRow>();
	return results.map(toTodo);
}

export async function getTodo(db: D1Database, id: string): Promise<Todo | null> {
	const r = await db.prepare(`SELECT ${COLS} FROM todos WHERE id = ?`).bind(id).first<TodoRow>();
	return r ? toTodo(r) : null;
}

export type TodoWrite = { ok: true; todo: Todo } | { ok: false; problem: TodoProblem | 'missing' };

export async function createTodo(
	db: D1Database,
	raw: Record<string, unknown>,
	assignee: string | null,
	by: string,
	now = new Date()
): Promise<TodoWrite> {
	const c = cleanTodoInput(raw);
	if (!c.ok) return c;
	const i = c.input;
	const id = crypto.randomUUID();
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO todos (id, title, note, kind, due, assignee, status, created_by, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`
		)
		.bind(id, i.title, i.note, i.kind, i.due, assignee, by, at, at)
		.run();
	await audit(db, by, 'todo.create', { id });
	return { ok: true, todo: (await getTodo(db, id))! };
}

/** A leader's edit: words, kind, day and who has it. Only an open to-do changes. */
export async function updateTodo(
	db: D1Database,
	id: string,
	raw: Record<string, unknown>,
	assignee: string | null,
	by: string,
	now = new Date()
): Promise<TodoWrite> {
	const c = cleanTodoInput(raw);
	if (!c.ok) return c;
	const i = c.input;
	const r = await db
		.prepare(
			`UPDATE todos SET title = ?, note = ?, kind = ?, due = ?, assignee = ?, updated_at = ?
			 WHERE id = ? AND status = 'open'`
		)
		.bind(i.title, i.note, i.kind, i.due, assignee, now.toISOString(), id)
		.run();
	if (!r.meta.changes) return { ok: false, problem: 'missing' };
	await audit(db, by, 'todo.update', { id });
	return { ok: true, todo: (await getTodo(db, id))! };
}

export type TakeOutcome = { ok: true } | { ok: false; reason: 'missing' | 'taken' };
export const TAKE_WORDS: Record<'missing' | 'taken', string> = {
	missing: 'That to-do is not on the list any more.',
	taken: 'Someone just took that one. Have a look at what is still open.'
};

/** Take an open to-do nobody has: one guarded UPDATE. */
export async function takeTodo(
	db: D1Database,
	id: string,
	person: string,
	now = new Date()
): Promise<TakeOutcome> {
	const r = await db
		.prepare(
			`UPDATE todos SET assignee = ?, updated_at = ?
			 WHERE id = ? AND status = 'open' AND assignee IS NULL`
		)
		.bind(person, now.toISOString(), id)
		.run();
	if (r.meta.changes) {
		await audit(db, person, 'todo.take', { id });
		return { ok: true };
	}
	return { ok: false, reason: (await getTodo(db, id)) ? 'taken' : 'missing' };
}

/** Give your own to-do back so anyone can take it. */
export async function releaseTodo(
	db: D1Database,
	id: string,
	person: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE todos SET assignee = NULL, updated_at = ?
			 WHERE id = ? AND status = 'open' AND assignee = ?`
		)
		.bind(now.toISOString(), id, person)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, person, 'todo.release', { id });
	return true;
}

/**
 * Tick a to-do done, or open it again. A person may only tick their own; with `any` (a leader) any
 * open one. An open one nobody has can be ticked by whoever did it: it becomes theirs.
 */
export async function setDone(
	db: D1Database,
	id: string,
	person: string,
	done: boolean,
	any: boolean,
	now = new Date()
): Promise<boolean> {
	const at = now.toISOString();
	const mine = any ? '' : ` AND (assignee = ?3 OR assignee IS NULL)`;
	const r = done
		? await db
				.prepare(
					`UPDATE todos SET status = 'done', done_at = ?1, done_by = ?3,
					   assignee = COALESCE(assignee, ?3), updated_at = ?1
					 WHERE id = ?2 AND status = 'open'${mine}`
				)
				.bind(at, id, person)
				.run()
		: await db
				.prepare(
					`UPDATE todos SET status = 'open', done_at = NULL, done_by = NULL, updated_at = ?1
					 WHERE id = ?2 AND status = 'done'${mine}`
				)
				.bind(...(any ? [at, id] : [at, id, person]))
				.run();
	if (!r.meta.changes) return false;
	await audit(db, person, done ? 'todo.done' : 'todo.reopen', { id });
	return true;
}

/** Archive is the only way a to-do goes away; the row stays. */
export async function archiveTodo(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE todos SET status = 'archived', updated_at = ? WHERE id = ? AND status != 'archived'`
		)
		.bind(now.toISOString(), id)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, 'todo.archive', { id });
	return true;
}

// ---------- routines ----------

interface RoutineRow {
	id: string;
	title: string;
	note: string;
	kind: string;
	every: string;
	day: number;
	assignee: string | null;
	paused_at: string | null;
}

const toRoutine = (r: RoutineRow): Routine => ({
	id: r.id,
	title: r.title,
	note: r.note,
	kind: r.kind as TodoKind,
	every: r.every as RoutineEvery,
	day: r.day,
	assignee: r.assignee,
	paused: !!r.paused_at
});

export async function listRoutines(db: D1Database): Promise<Routine[]> {
	const { results } = await db
		.prepare(
			`SELECT id, title, note, kind, every, day, assignee, paused_at FROM todo_routines
			 WHERE archived_at IS NULL ORDER BY created_at`
		)
		.all<RoutineRow>();
	return results.map(toRoutine);
}

export type RoutineWrite = { ok: true; routine: Routine } | { ok: false; problem: TodoProblem };

export async function createRoutine(
	db: D1Database,
	raw: Record<string, unknown>,
	assignee: string | null,
	by: string,
	now = new Date()
): Promise<RoutineWrite> {
	const c = cleanRoutineInput(raw);
	if (!c.ok) return c;
	const i = c.input;
	const id = crypto.randomUUID();
	await db
		.prepare(
			`INSERT INTO todo_routines (id, title, note, kind, every, day, assignee, created_by, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, i.title, i.note, i.kind, i.every, i.day, assignee, by, now.toISOString())
		.run();
	await audit(db, by, 'todo.routine.create', { id });
	const routine = (await listRoutines(db)).find((r) => r.id === id)!;
	return { ok: true, routine };
}

/** Pause, resume or archive a routine. Its past to-dos are left as they are. */
export async function setRoutineState(
	db: D1Database,
	id: string,
	to: 'pause' | 'resume' | 'archive',
	by: string,
	now = new Date()
): Promise<boolean> {
	const at = now.toISOString();
	const sql =
		to === 'pause'
			? `UPDATE todo_routines SET paused_at = ?1 WHERE id = ?2 AND archived_at IS NULL AND paused_at IS NULL`
			: to === 'resume'
				? `UPDATE todo_routines SET paused_at = NULL WHERE id = ?2 AND archived_at IS NULL AND ?1 IS NOT NULL`
				: `UPDATE todo_routines SET archived_at = ?1 WHERE id = ?2 AND archived_at IS NULL`;
	const r = await db.prepare(sql).bind(at, id).run();
	if (!r.meta.changes) return false;
	await audit(db, by, `todo.routine.${to}`, { id });
	return true;
}

/**
 * Make the to-dos that are due to appear (a few days ahead of their day). Safe to call as often
 * as you like: the unique index lets each routine make one per period. Never throws; returns how
 * many it made.
 */
export async function runRoutines(
	db: D1Database,
	today: string,
	now = new Date()
): Promise<number> {
	try {
		const { results } = await db
			.prepare(
				`SELECT id, title, note, kind, every, day, assignee, paused_at FROM todo_routines
				 WHERE archived_at IS NULL AND paused_at IS NULL`
			)
			.all<RoutineRow>();
		// Which are due, then ONE read of those already made: a view with nothing new to make costs
		// two reads and no write (it was an INSERT OR IGNORE per routine on every view). The unique
		// index still decides a race.
		const due = results.flatMap((row) => {
			const r = toRoutine(row);
			const day = occurrenceToMake(r, today);
			return day ? [{ r, day }] : [];
		});
		if (!due.length) return 0;
		const have = await db
			.prepare(
				`SELECT routine_id, period_key FROM todos
				 WHERE routine_id IN (SELECT value FROM json_each(?1))
				   AND period_key IN (SELECT value FROM json_each(?2))`
			)
			.bind(JSON.stringify(due.map((d) => d.r.id)), JSON.stringify(due.map((d) => d.day)))
			.all<{ routine_id: string; period_key: string }>();
		const there = new Set(have.results.map((h) => `${h.routine_id}|${h.period_key}`));
		let made = 0;
		for (const { r, day } of due) {
			if (there.has(`${r.id}|${day}`)) continue;
			const at = now.toISOString();
			const ins = await db
				.prepare(
					`INSERT OR IGNORE INTO todos (id, title, note, kind, due, assignee, status, routine_id, period_key, created_by, created_at, updated_at)
					 VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, 'routine', ?, ?)`
				)
				.bind(crypto.randomUUID(), r.title, r.note, r.kind, day, r.assignee, r.id, day, at, at)
				.run();
			made += ins.meta.changes ? 1 : 0;
		}
		return made;
	} catch {
		return 0;
	}
}
