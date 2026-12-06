// Team to-dos, pure parts shared by the server module, the page and the tests: kinds, words,
// form checking, the four views and the routine calendar. No bindings.
// Server side (D1): src/lib/server/todos.ts. docs/REFERENCE.md "Team to-dos".

export type TodoKind = 'gear' | 'booth' | 'creative' | 'training' | 'admin' | 'other';
export type TodoStatus = 'open' | 'done' | 'archived';
export type RoutineEvery = 'week' | 'month';

export const TODO_KINDS: readonly TodoKind[] = [
	'gear',
	'booth',
	'creative',
	'training',
	'admin',
	'other'
];
export const KIND_WORDS: Record<TodoKind, string> = {
	gear: 'Gear',
	booth: 'Booth',
	creative: 'Creative',
	training: 'Training',
	admin: 'Admin',
	other: 'Other'
};

export interface Todo {
	id: string;
	title: string;
	note: string;
	kind: TodoKind;
	due: string | null;
	/** Roster name, or null when it is open for anyone to take. */
	assignee: string | null;
	status: TodoStatus;
	doneAt: string | null;
	doneBy: string | null;
	routineId: string | null;
	createdBy: string;
	createdAt: string;
}

export interface Routine {
	id: string;
	title: string;
	note: string;
	kind: TodoKind;
	every: RoutineEvery;
	day: number;
	assignee: string | null;
	paused: boolean;
}

export interface TodoInput {
	title: string;
	note: string;
	kind: TodoKind;
	due: string | null;
}
export interface RoutineInput {
	title: string;
	note: string;
	kind: TodoKind;
	every: RoutineEvery;
	day: number;
}

export type TodoProblem = 'title' | 'title-long' | 'note-long' | 'kind' | 'due' | 'every' | 'day';

export const TODO_PROBLEM_WORDS: Record<TodoProblem, string> = {
	title: 'Give the to-do a short title.',
	'title-long': 'Keep the title under 120 letters.',
	'note-long': 'Keep the note under 1000 letters.',
	kind: 'Pick one of the kinds.',
	due: 'That day does not look right. Pick it from the calendar, or leave it empty.',
	every: 'Pick weekly or monthly.',
	day: 'Pick a weekday, or a day of the month from 1 to 28.'
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const validDay = (v: string) =>
	DATE.test(v) &&
	!Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
	new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

const flat = (v: unknown) =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim();
const plain = (v: unknown) =>
	String(v ?? '')
		.replace(/\r\n/g, '\n')
		.trim();

function cleanCommon(
	raw: Record<string, unknown>
): { ok: true; title: string; note: string; kind: TodoKind } | { ok: false; problem: TodoProblem } {
	const title = flat(raw.title);
	if (!title) return { ok: false, problem: 'title' };
	if (title.length > 120) return { ok: false, problem: 'title-long' };
	const note = plain(raw.note);
	if (note.length > 1000) return { ok: false, problem: 'note-long' };
	const kind = String(raw.kind ?? '') || 'other';
	if (!TODO_KINDS.includes(kind as TodoKind)) return { ok: false, problem: 'kind' };
	return { ok: true, title, note, kind: kind as TodoKind };
}

export function cleanTodoInput(
	raw: Record<string, unknown>
): { ok: true; input: TodoInput } | { ok: false; problem: TodoProblem } {
	const c = cleanCommon(raw);
	if (!c.ok) return c;
	const due = String(raw.due ?? '').trim();
	if (due && !validDay(due)) return { ok: false, problem: 'due' };
	return { ok: true, input: { title: c.title, note: c.note, kind: c.kind, due: due || null } };
}

export function cleanRoutineInput(
	raw: Record<string, unknown>
): { ok: true; input: RoutineInput } | { ok: false; problem: TodoProblem } {
	const c = cleanCommon(raw);
	if (!c.ok) return c;
	const every = String(raw.every ?? '');
	if (every !== 'week' && every !== 'month') return { ok: false, problem: 'every' };
	const day = Number(raw.day);
	const max = every === 'week' ? 6 : 28;
	const min = every === 'week' ? 0 : 1;
	if (!Number.isInteger(day) || day < min || day > max) return { ok: false, problem: 'day' };
	return { ok: true, input: { title: c.title, note: c.note, kind: c.kind, every, day } };
}

// ---------- days ----------

export function addDays(day: string, n: number): string {
	const d = new Date(`${day}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const weekdayName = (n: number) => WEEKDAYS[n] ?? '';

/** "Fri, Dec 5": the hub's one short day format (`dayDate` in team.ts, DESIGN.md "Dates"). */
export function shortDate(day: string): string {
	const d = new Date(`${day}T00:00:00Z`);
	return `${WEEKDAYS[d.getUTCDay()].slice(0, 3)}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/**
 * When it is due, in plain words. A day that has passed is "Was due Mon, Dec 1": neutral, never
 * "overdue" and never red.
 */
export function dueWords(due: string | null, today: string): string {
	if (!due) return 'No date';
	if (due === today) return 'Due today';
	if (due === addDays(today, 1)) return 'Due tomorrow';
	return due < today ? `Was due ${shortDate(due)}` : `Due ${shortDate(due)}`;
}

function ordinal(n: number): string {
	const t = n % 100;
	if (t >= 11 && t <= 13) return `${n}th`;
	return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/** "Every Sunday", "On the 12th of each month". */
export function routineWords(r: Pick<Routine, 'every' | 'day'>): string {
	return r.every === 'week'
		? `Every ${weekdayName(r.day)}`
		: `On the ${ordinal(r.day)} of each month`;
}

/** The first day on or after `today` that the routine falls on. */
export function nextOccurrence(r: Pick<Routine, 'every' | 'day'>, today: string): string {
	if (r.every === 'week') {
		const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
		return addDays(today, (r.day - dow + 7) % 7);
	}
	const [y, m, d] = today.split('-').map(Number);
	const pad = (n: number) => String(n).padStart(2, '0');
	if (d <= r.day) return `${y}-${pad(m)}-${pad(r.day)}`;
	return `${m === 12 ? y + 1 : y}-${pad(m === 12 ? 1 : m + 1)}-${pad(r.day)}`;
}

/** A routine's to-do shows up this many days ahead of its day, so nobody meets it cold. */
export const ROUTINE_LEAD_DAYS = 3;

/** The occurrence to make now, or null when it is still too far off. */
export function occurrenceToMake(r: Pick<Routine, 'every' | 'day'>, today: string): string | null {
	const next = nextOccurrence(r, today);
	return next <= addDays(today, ROUTINE_LEAD_DAYS) ? next : null;
}

// ---------- views ----------

export type TodoTab = 'mine' | 'open' | 'everyone' | 'done';
export interface TodoViews {
	mine: Todo[];
	open: Todo[];
	everyone: Todo[];
	done: Todo[];
}

const byDue = (a: Todo, b: Todo) =>
	(a.due ?? '9999-99-99').localeCompare(b.due ?? '9999-99-99') ||
	a.createdAt.localeCompare(b.createdAt);

/** How long a finished to-do stays on the Done tab. */
export const DONE_DAYS = 30;

/**
 * The four tabs. Mine: open and the person's own, soonest first. Open: nobody has it yet.
 * Everyone: every open one. Done: finished in the last DONE_DAYS days, newest first.
 * Archived to-dos are in none of them.
 */
export function todoViews(all: Todo[], person: string, today: string): TodoViews {
	const live = all.filter((t) => t.status !== 'archived');
	const open = live.filter((t) => t.status === 'open');
	const since = addDays(today, -DONE_DAYS);
	return {
		mine: open.filter((t) => person && t.assignee === person).sort(byDue),
		open: open.filter((t) => t.assignee === null).sort(byDue),
		everyone: [...open].sort(byDue),
		done: live
			.filter((t) => t.status === 'done' && (t.doneAt ?? '').slice(0, 10) >= since)
			.sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))
	};
}

/** Open to-dos with a day, grouped by day, soonest first: the Month view. */
export function byDay<T extends { due: string | null }>(todos: T[]): { day: string; todos: T[] }[] {
	const m = new Map<string, T[]>();
	for (const t of todos) if (t.due) m.set(t.due, [...(m.get(t.due) ?? []), t]);
	return [...m.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([day, todos]) => ({ day, todos }));
}
