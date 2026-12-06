// The social desk's month look-back (docs/REFERENCE.md "Social desk"): the poster types the month's average
// views per day and the best posts by hand from Meta's own insights. Pure rules and words only
// (shared by the server and the page, tested on their own). Views are the main number; there is
// no likes field and no ranking of people. Calm: nothing here is red, nothing counts down, and
// a quiet month is a quiet month. Only social.manage ever reads these numbers.
import { isPlatform, type Platform } from './social.js';

const MONTH_NAMES = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];

export const isMonth = (v: unknown): v is string =>
	typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** The month a date falls in. */
export const monthOfDate = (iso: string) => iso.slice(0, 7);

export function addMonths(month: string, n: number): string {
	const [y, m] = month.split('-').map(Number);
	const t = y * 12 + (m - 1) + n;
	return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

/** The month just finished: the one a look-back usually covers. */
export const lastMonth = (today: string) => addMonths(monthOfDate(today), -1);

/** A month asked for in the address, or the last finished month. */
export function monthFrom(raw: string | null | undefined, today: string): string {
	return isMonth(raw) ? raw : lastMonth(today);
}

/** "November 2026". */
export function monthWords(month: string): string {
	if (!isMonth(month)) return '';
	const [y, m] = month.split('-').map(Number);
	return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** The months from oldest to `last`, `count` of them. */
export const monthRun = (last: string, count: number): string[] =>
	Array.from({ length: count }, (_, i) => addMonths(last, i - (count - 1)));

/** The plain lines under the look-back (our own words; Meta's insights stay in Meta). */
export const LOOKBACK_HINTS: readonly string[] = [
	'Judge a month, not a post. One post that travels matters more than an average.',
	'Views are the main number: most people who see a post do not follow us yet.',
	'Worth reposting: a post that did well can go out again as it is, months later.',
	'A month is a good length to look at. A longer look every three months is also fine.'
];

// ---------- the numbers the poster types ----------

export const LOOKBACK_LIMITS = { title: 120, note: 300, views: 1_000_000_000 } as const;

export type LookbackProblem =
	'month' | 'per-day' | 'note-long' | 'title' | 'title-long' | 'platform' | 'date' | 'views';

export const LOOKBACK_PROBLEM_WORDS: Record<LookbackProblem, string> = {
	month: 'Pick a month.',
	'per-day': 'Views per day is a whole number, like 240. Leave it empty if you do not have it yet.',
	'note-long': `Keep the note under ${LOOKBACK_LIMITS.note} letters.`,
	title: 'Give the post a short name so you can find it again.',
	'title-long': `Keep the name under ${LOOKBACK_LIMITS.title} letters.`,
	platform: 'Pick Instagram, Facebook or both.',
	date: 'Pick the day it went out, or leave it empty.',
	views: 'Views is a whole number, like 1800.'
};

const flat = (v: unknown) =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim();

/** A whole number from typed text (spaces and commas allowed), or null when empty, or 'bad'. */
export function wholeNumber(v: unknown): number | null | 'bad' {
	const t = String(v ?? '')
		.replace(/[\s,]/g, '')
		.trim();
	if (!t) return null;
	if (!/^\d{1,10}$/.test(t)) return 'bad';
	const n = Number(t);
	return n <= LOOKBACK_LIMITS.views ? n : 'bad';
}

export interface MonthInput {
	viewsPerDay: number | null;
	note: string;
}

export function cleanMonthInput(
	raw: Record<string, unknown>
): { ok: true; value: MonthInput } | { ok: false; problem: LookbackProblem } {
	const n = wholeNumber(raw.viewsPerDay);
	if (n === 'bad') return { ok: false, problem: 'per-day' };
	const note = String(raw.note ?? '')
		.replace(/\r\n/g, '\n')
		.trim();
	if (note.length > LOOKBACK_LIMITS.note) return { ok: false, problem: 'note-long' };
	return { ok: true, value: { viewsPerDay: n, note } };
}

export interface HighlightInput {
	title: string;
	platform: Platform;
	postedOn: string | null;
	views: number;
	note: string;
	repost: boolean;
}

const isIso = (s: string) =>
	/^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

const truthy = (v: unknown) => v === true || v === 'on' || v === 'true' || v === '1' || v === 1;

export function cleanHighlight(
	raw: Record<string, unknown>
): { ok: true; value: HighlightInput } | { ok: false; problem: LookbackProblem } {
	const title = flat(raw.title);
	if (!title) return { ok: false, problem: 'title' };
	if (title.length > LOOKBACK_LIMITS.title) return { ok: false, problem: 'title-long' };
	const platform = String(raw.platform ?? 'both');
	if (!isPlatform(platform)) return { ok: false, problem: 'platform' };
	const day = String(raw.postedOn ?? '').trim();
	if (day && !isIso(day)) return { ok: false, problem: 'date' };
	const views = wholeNumber(raw.views);
	if (views === null || views === 'bad') return { ok: false, problem: 'views' };
	const note = String(raw.note ?? '')
		.replace(/\r\n/g, '\n')
		.trim();
	if (note.length > LOOKBACK_LIMITS.note) return { ok: false, problem: 'note-long' };
	return {
		ok: true,
		value: { title, platform, postedOn: day || null, views, note, repost: truthy(raw.repost) }
	};
}

// ---------- the chart and its words ----------

export interface MonthViews {
	month: string;
	viewsPerDay: number | null;
}

const SHORT = (m: string) => MONTH_NAMES[Number(m.slice(5, 7)) - 1].slice(0, 3);

/** Bars for ui/BarChart: a month with no number yet is an empty bar with the words "none yet". */
export function viewsBars(months: readonly MonthViews[], current: string) {
	const data = months.map((m) => ({
		label: SHORT(m.month),
		sub: m.month.slice(0, 4),
		value: m.viewsPerDay ?? 0,
		text: m.viewsPerDay === null ? 'none yet' : String(m.viewsPerDay),
		long: monthWords(m.month),
		said: m.viewsPerDay === null ? 'none yet' : undefined
	}));
	return { data, current: months.findIndex((m) => m.month === current) };
}

/** One calm sentence comparing a month with the one before. Never says better or worse. */
export function trendWords(cur: number | null, prev: number | null): string {
	if (cur === null) return 'No number for this month yet.';
	if (prev === null) return `${cur} views a day.`;
	if (cur === prev) return `${cur} views a day, the same as the month before.`;
	return cur > prev
		? `${cur} views a day, up from ${prev} the month before.`
		: `${cur} views a day, down from ${prev} the month before.`;
}

/** A plain-text version of the chart, for anyone who would rather read it. */
export function viewsSentence(months: readonly MonthViews[]): string {
	const have = months.filter((m) => m.viewsPerDay !== null);
	if (!have.length) return 'No monthly numbers yet.';
	return `Views per day: ${have.map((m) => `${monthWords(m.month)}, ${m.viewsPerDay}`).join('. ')}.`;
}
