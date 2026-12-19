// Assigned learning (docs/REFERENCE.md "Assigned learning"): the kinds, the limits and the calm words.
// Pure. A leader gives a course, a guide, a job path or a link to people; the state of each
// is derived from the progress tables elsewhere, never stored here. Words are neutral: there
// is no red, no "overdue" and no "late". A date that has passed reads "Past the date".

export const ASSIGN_KINDS = ['course', 'guide', 'path', 'link'] as const;
export type AssignKind = (typeof ASSIGN_KINDS)[number];
export const isAssignKind = (v: unknown): v is AssignKind => ASSIGN_KINDS.some((k) => k === v);

export const KIND_WORDS: Record<AssignKind, string> = {
	course: 'Course',
	guide: 'Guide',
	path: 'Job path',
	link: 'Link'
};

export const NOTE_MAX = 200;
/** People one assignment may go to. */
export const MAX_PEOPLE = 40;

export const cleanNote = (v: unknown): string =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, NOTE_MAX);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const real = (d: string) => DAY.test(d) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

/** A "by" date: '' for none, the day when it is a real date not before today, else null. */
export function cleanDue(v: unknown, today: string): string | null {
	const d = String(v ?? '').trim();
	if (!d) return '';
	return real(d) && d >= today ? d : null;
}

export type AssignState = 'assigned' | 'started' | 'done';

export const STATE_WORDS: Record<AssignState, string> = {
	assigned: 'Not started',
	started: 'Started',
	done: 'Done'
};

/** A course: done when passed, started once a lesson is done or an exam tried. */
export function courseState(p: { done: number; passed: boolean; tried: boolean }): AssignState {
	if (p.passed) return 'done';
	return p.done > 0 || p.tried ? 'started' : 'assigned';
}

/** A guide: done when read to the end, started once any of it was read. */
export function guideState(
	r: { percent: number; readAt: string | null } | null | undefined
): AssignState {
	if (!r) return 'assigned';
	if (r.readAt) return 'done';
	return r.percent > 0 ? 'started' : 'assigned';
}

/** A job path: done when every step is ticked, started once one is. */
export function pathState(done: number, total: number): AssignState {
	if (total > 0 && done >= total) return 'done';
	return done > 0 ? 'started' : 'assigned';
}

/** A link: the person's own tick. */
export const linkState = (doneAt: string | null): AssignState => (doneAt ? 'done' : 'assigned');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function shortDate(d: string): string {
	// "Dec 14", month first as everywhere in the hub (DESIGN.md "Dates").
	return real(d) ? `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}` : '';
}

/** "By Dec 14", or "Past the date" once it has gone and the thing is not done. Never red. */
export function dueWords(due: string, state: AssignState, today: string): string {
	if (!due) return '';
	if (state !== 'done' && due < today) return `Past the date (${shortDate(due)})`;
	return `By ${shortDate(due)}`;
}

export const isPast = (due: string, state: AssignState, today: string): boolean =>
	!!due && state !== 'done' && due < today;

export type BoardState = 'none' | 'assigned' | 'started' | 'done' | 'past';

export const BOARD_WORDS: Record<BoardState, string> = {
	none: 'Nothing assigned',
	assigned: 'Assigned',
	started: 'Started',
	done: 'All done',
	past: 'Past the date'
};

/** One person's place on the board from their live assignments. */
export function boardState(
	items: readonly { state: AssignState; due: string }[],
	today: string
): BoardState {
	if (!items.length) return 'none';
	if (items.some((i) => isPast(i.due, i.state, today))) return 'past';
	if (items.some((i) => i.state === 'started')) return 'started';
	if (items.some((i) => i.state === 'assigned')) return 'assigned';
	return 'done';
}

/**
 * "Assign" on a course or a guide (DESIGN.md "Assigned learning"): opens the leaders' Assigned
 * learning page with "Give learning" open on that thing. Only a link: the page's own form gives
 * it, so nothing is assigned without the leader choosing people and pressing Give.
 */
export function assignHref(kind: AssignKind, ref: string): string {
	return `/my/learn/team?view=assigned&give=${encodeURIComponent(`${kind}:${ref}`)}`;
}

/** Reads `?give=kind:ref` back, or null when it is not one. Read in the page, never a load. */
export function giveParam(value: string | null): { kind: AssignKind; ref: string } | null {
	const m = /^([a-z]+):(.+)$/.exec(value ?? '');
	return m && isAssignKind(m[1]) ? { kind: m[1], ref: m[2] } : null;
}
