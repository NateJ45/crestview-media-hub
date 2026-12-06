// Team to-dos and routines over the real migrations (node:sqlite). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import {
	cleanRoutineInput,
	cleanTodoInput,
	dueWords,
	nextOccurrence,
	occurrenceToMake,
	routineWords,
	todoViews
} from '#lib/todos.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	archiveTodo,
	createRoutine,
	createTodo,
	getTodo,
	listTodos,
	releaseTodo,
	runRoutines,
	setDone,
	setRoutineState,
	takeTodo,
	updateTodo
} from './todos';

const TODAY = '2026-12-04'; // a Friday
let db: ReturnType<typeof memoryD1>;

const form = (over: Record<string, unknown> = {}) => ({
	title: 'Relabel the rack',
	note: '',
	kind: 'gear',
	due: '2026-12-10',
	...over
});
async function make(over: Record<string, unknown> = {}, assignee: string | null = null) {
	const r = await createTodo(db, form(over), assignee, 'Jordan');
	if (!r.ok) throw new Error(r.problem);
	return r.todo;
}

beforeEach(() => {
	db = memoryD1();
});

describe('form checking', () => {
	it('needs a title, a real day and a known kind', () => {
		expect(cleanTodoInput(form({ title: '  ' }))).toEqual({ ok: false, problem: 'title' });
		expect(cleanTodoInput(form({ due: '2026-02-31' }))).toEqual({ ok: false, problem: 'due' });
		expect(cleanTodoInput(form({ kind: 'nope' }))).toEqual({ ok: false, problem: 'kind' });
		expect(cleanTodoInput(form({ due: '' }))).toMatchObject({ ok: true, input: { due: null } });
	});
	it('checks the routine day against its rhythm', () => {
		expect(cleanRoutineInput({ ...form(), every: 'week', day: 7 })).toEqual({
			ok: false,
			problem: 'day'
		});
		expect(cleanRoutineInput({ ...form(), every: 'month', day: 29 })).toEqual({
			ok: false,
			problem: 'day'
		});
		expect(cleanRoutineInput({ ...form(), every: 'year', day: 1 })).toEqual({
			ok: false,
			problem: 'every'
		});
		expect(cleanRoutineInput({ ...form(), every: 'month', day: 12 }).ok).toBe(true);
	});
});

describe('words and days', () => {
	it('never says overdue', () => {
		expect(dueWords(null, TODAY)).toBe('No date');
		expect(dueWords(TODAY, TODAY)).toBe('Due today');
		expect(dueWords('2026-12-05', TODAY)).toBe('Due tomorrow');
		expect(dueWords('2026-12-01', TODAY)).toBe('Was due Tue, Dec 1');
		expect(dueWords('2026-12-01', TODAY).toLowerCase()).not.toContain('overdue');
	});
	it('finds the next occurrence of a routine', () => {
		expect(nextOccurrence({ every: 'week', day: 0 }, TODAY)).toBe('2026-12-06');
		expect(nextOccurrence({ every: 'week', day: 5 }, TODAY)).toBe(TODAY);
		expect(nextOccurrence({ every: 'month', day: 2 }, TODAY)).toBe('2027-01-02');
		expect(nextOccurrence({ every: 'month', day: 4 }, TODAY)).toBe(TODAY);
		expect(occurrenceToMake({ every: 'month', day: 20 }, TODAY)).toBeNull();
		expect(occurrenceToMake({ every: 'week', day: 0 }, TODAY)).toBe('2026-12-06');
		expect(routineWords({ every: 'month', day: 22 })).toBe('On the 22nd of each month');
		expect(routineWords({ every: 'month', day: 12 })).toBe('On the 12th of each month');
	});
});

describe('views', () => {
	it('cuts Mine, Open, Everyone and Done; archived are in none', async () => {
		const a = await make({ title: 'A', due: '2026-12-09' }, 'Sam');
		const b = await make({ title: 'B', due: '2026-12-07' });
		const c = await make({ title: 'C' }, 'Pat');
		const d = await make({ title: 'D' }, 'Sam');
		await setDone(db, d.id, 'Sam', true, false, new Date('2026-12-03T10:00:00Z'));
		const e = await make({ title: 'E' });
		await archiveTodo(db, e.id, 'Jordan');
		const v = todoViews(await listTodos(db), 'Sam', TODAY);
		expect(v.mine.map((t) => t.id)).toEqual([a.id]);
		expect(v.open.map((t) => t.id)).toEqual([b.id]);
		expect(v.everyone.map((t) => t.id)).toEqual([b.id, a.id, c.id]);
		expect(v.done.map((t) => t.id)).toEqual([d.id]);
	});
	it('never matches a blank person to an unassigned to-do', async () => {
		await make({ title: 'Open one' });
		expect(todoViews(await listTodos(db), '', TODAY).mine).toEqual([]);
	});
});

describe('taking, giving back, ticking', () => {
	it('lets only one person take an open to-do', async () => {
		const t = await make();
		const [x, y] = await Promise.all([takeTodo(db, t.id, 'Sam'), takeTodo(db, t.id, 'Pat')]);
		expect([x.ok, y.ok].filter(Boolean)).toHaveLength(1);
		const held = (await getTodo(db, t.id))!.assignee;
		expect(['Sam', 'Pat']).toContain(held);
		const late = await takeTodo(db, t.id, 'Alex');
		expect(late).toEqual({ ok: false, reason: 'taken' });
		expect(await takeTodo(db, 'nope', 'Alex')).toEqual({ ok: false, reason: 'missing' });
	});
	it('gives back only your own', async () => {
		const t = await make({}, 'Sam');
		expect(await releaseTodo(db, t.id, 'Pat')).toBe(false);
		expect(await releaseTodo(db, t.id, 'Sam')).toBe(true);
		expect((await getTodo(db, t.id))!.assignee).toBeNull();
	});
	it("ticks your own, or an open one (it becomes yours), but not someone else's", async () => {
		const mine = await make({}, 'Sam');
		const theirs = await make({}, 'Pat');
		const open = await make({});
		expect(await setDone(db, theirs.id, 'Sam', true, false)).toBe(false);
		expect(await setDone(db, mine.id, 'Sam', true, false)).toBe(true);
		expect(await setDone(db, open.id, 'Sam', true, false)).toBe(true);
		expect((await getTodo(db, open.id))!.assignee).toBe('Sam');
		// a leader may tick anyone's
		expect(await setDone(db, theirs.id, 'Jordan', true, true)).toBe(true);
		// and open it again; a volunteer only their own
		expect(await setDone(db, mine.id, 'Pat', false, false)).toBe(false);
		expect(await setDone(db, mine.id, 'Sam', false, false)).toBe(true);
		expect((await getTodo(db, mine.id))!.status).toBe('open');
	});
	it('edits only an open to-do and archives without deleting', async () => {
		const t = await make();
		const r = await updateTodo(db, t.id, form({ title: 'Relabel both racks' }), 'Sam', 'Jordan');
		expect(r.ok && r.todo.title).toBe('Relabel both racks');
		expect(r.ok && r.todo.assignee).toBe('Sam');
		expect(await archiveTodo(db, t.id, 'Jordan')).toBe(true);
		expect(await archiveTodo(db, t.id, 'Jordan')).toBe(false);
		expect((await getTodo(db, t.id))!.status).toBe('archived');
		const gone = await updateTodo(db, t.id, form(), null, 'Jordan');
		expect(gone).toEqual({ ok: false, problem: 'missing' });
	});
	it('keeps names out of the audit rows', async () => {
		const t = await make({ title: 'Secret plan' }, 'Sam');
		await takeTodo(db, 'x', 'Sam');
		await releaseTodo(db, t.id, 'Sam');
		const rows = await db.prepare(`SELECT detail FROM audit`).all<{ detail: string }>();
		for (const r of rows.results) expect(r.detail).not.toContain('Secret plan');
	});
});

describe('routines', () => {
	const weekly = { title: 'Check the batteries', kind: 'gear', every: 'week', day: 0, note: '' };
	it('makes one to-do per period however often it is asked', async () => {
		const r = await createRoutine(db, weekly, null, 'Jordan');
		expect(r.ok).toBe(true);
		expect(await runRoutines(db, TODAY)).toBe(1);
		expect(await runRoutines(db, TODAY)).toBe(0);
		expect(await runRoutines(db, '2026-12-05')).toBe(0);
		const all = await listTodos(db);
		expect(all).toHaveLength(1);
		expect(all[0]).toMatchObject({ due: '2026-12-06', assignee: null });
		// the next Sunday is a new period
		expect(await runRoutines(db, '2026-12-11')).toBe(1);
	});
	it('a view with nothing new to make sends no write (two reads, however many routines)', async () => {
		await createRoutine(db, weekly, null, 'Jordan');
		await createRoutine(db, { ...weekly, title: 'Wipe the lenses' }, null, 'Jordan');
		expect(await runRoutines(db, TODAY)).toBe(2);
		const sent: string[] = [];
		const prepare = db.prepare.bind(db);
		db.prepare = ((sql: string) => {
			sent.push(sql.trim().slice(0, 6).toUpperCase());
			return prepare(sql);
		}) as typeof db.prepare;
		expect(await runRoutines(db, TODAY)).toBe(0);
		expect(sent).toEqual(['SELECT', 'SELECT']);
		// One made by hand elsewhere is still only made once: the others are untouched.
		await createRoutine(db, { ...weekly, title: 'Charge the radios' }, null, 'Jordan');
		sent.length = 0;
		expect(await runRoutines(db, TODAY)).toBe(1);
		expect(sent.filter((s) => s === 'INSERT')).toHaveLength(1);
		expect(await listTodos(db)).toHaveLength(3);
	});
	it('does not make a to-do while paused or after it is removed', async () => {
		const r = await createRoutine(db, weekly, 'Sam', 'Jordan');
		if (!r.ok) throw new Error('x');
		expect(await setRoutineState(db, r.routine.id, 'pause', 'Jordan')).toBe(true);
		expect(await runRoutines(db, TODAY)).toBe(0);
		expect(await setRoutineState(db, r.routine.id, 'resume', 'Jordan')).toBe(true);
		expect(await runRoutines(db, TODAY)).toBe(1);
		expect((await listTodos(db))[0].assignee).toBe('Sam');
		expect(await setRoutineState(db, r.routine.id, 'archive', 'Jordan')).toBe(true);
		expect(await runRoutines(db, '2026-12-11')).toBe(0);
		expect(await listTodos(db)).toHaveLength(1);
	});
});
