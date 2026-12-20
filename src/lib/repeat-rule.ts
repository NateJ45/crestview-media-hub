// How a service comes round again (docs/FLEXIBLE-SERVICES-PLAN.md step 7, docs/REFERENCE.md
// "Repeating services"): every week, every other week, some weeks of the month, or once a year.
// Pure: the weekday and the alternate weeks are read from the first date, so no rule string holds
// them. Dates are `yyyy-mm-dd` church days, never UTC instants.
import { SPECIAL_DAYS } from './special-services.js';

/**
 * `weekly`, `fortnightly`, `monthly:1,3` / `monthly:last` (on the first date's weekday),
 * `yearly` (the first date's month and day) or `yearly:Good Friday` (a day that moves).
 */
export type RepeatRule = string;

export const MONTH_WEEKS = ['1', '2', '3', '4', 'last'] as const;

const DAY = 864e5;
const at = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (date: string, n: number) => iso(at(date) + n * DAY);

export const isDay = (v: string): boolean =>
	/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(at(v)) && iso(at(v)) === v;

/** The weeks a monthly rule names, in order; empty when it is not one. */
export function monthWeeks(rule: RepeatRule): string[] {
	if (!rule.startsWith('monthly:')) return [];
	const named = rule.slice(8).split(',');
	return MONTH_WEEKS.filter((w) => named.includes(w));
}

export const monthlyRule = (weeks: readonly string[]): RepeatRule =>
	`monthly:${MONTH_WEEKS.filter((w) => weeks.includes(w)).join(',')}`;

export function isRule(rule: string): boolean {
	if (rule === 'weekly' || rule === 'fortnightly' || rule === 'yearly') return true;
	if (rule.startsWith('yearly:')) return Object.hasOwn(SPECIAL_DAYS, rule.slice(7));
	const weeks = monthWeeks(rule);
	return weeks.length > 0 && rule === monthlyRule(weeks);
}

/** Which of its weekday in the month a date is: '1' to '4' (a fifth is none), and whether last. */
function placeInMonth(date: string): { nth: string; last: boolean } {
	const day = Number(date.slice(8, 10));
	const n = Math.ceil(day / 7);
	return { nth: n <= 4 ? String(n) : '', last: addDays(date, 7).slice(5, 7) !== date.slice(5, 7) };
}

/** Whether the rule, first run on `start`, has `date`. Nothing before `start`. */
export function ruleHas(rule: RepeatRule, start: string, date: string): boolean {
	if (date < start) return false;
	if (rule === 'yearly') return date.slice(5) === start.slice(5);
	if (rule.startsWith('yearly:')) {
		const day = SPECIAL_DAYS[rule.slice(7)];
		return !!day && day(Number(date.slice(0, 4))) === date;
	}
	const days = Math.round((at(date) - at(start)) / DAY);
	if (days % 7) return false;
	if (rule === 'weekly') return true;
	if (rule === 'fortnightly') return days % 14 === 0;
	const weeks = monthWeeks(rule);
	const place = placeInMonth(date);
	return weeks.includes(place.nth) || (place.last && weeks.includes('last'));
}

/** Every date of the rule from `from` to `to`, both inclusive, and no later than `until`. */
export function ruleDates(
	rule: RepeatRule,
	start: string,
	from: string,
	to: string,
	until = ''
): string[] {
	if (!isRule(rule) || !isDay(start)) return [];
	const end = until && until < to ? until : to;
	const first = from > start ? from : start;
	const out: string[] = [];
	if (rule.startsWith('yearly')) {
		for (let y = Number(first.slice(0, 4)); y <= Number(end.slice(0, 4)); y++) {
			const date = rule === 'yearly' ? `${y}${start.slice(4)}` : SPECIAL_DAYS[rule.slice(7)](y);
			if (isDay(date) && date >= first && date <= end) out.push(date);
		}
		return out;
	}
	// The first date on the start's weekday that is not before `first`.
	let date = addDays(start, Math.ceil(Math.max(0, at(first) - at(start)) / DAY / 7) * 7);
	for (; date <= end; date = addDays(date, 7)) if (ruleHas(rule, start, date)) out.push(date);
	return out;
}

const weekday = (date: string) =>
	new Date(at(date)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
const dayMonth = (date: string) =>
	new Date(at(date)).toLocaleDateString('en-US', {
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	});
const WEEK_WORDS: Record<string, string> = {
	'1': 'first',
	'2': 'second',
	'3': 'third',
	'4': 'fourth',
	last: 'last'
};

const list = (words: string[]) =>
	words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** "Every other Sunday", "The first and third Sunday of the month", "Every year on Good Friday". */
export function ruleWords(rule: RepeatRule, start: string): string {
	if (rule === 'yearly') return `Every year on ${dayMonth(start)}`;
	if (rule.startsWith('yearly:')) return `Every year on ${rule.slice(7)}`;
	const day = isDay(start) ? weekday(start) : 'Sunday';
	if (rule === 'weekly') return `Every ${day}`;
	if (rule === 'fortnightly') return `Every other ${day}`;
	const weeks = monthWeeks(rule).map((w) => WEEK_WORDS[w]);
	return `The ${list(weeks)} ${day} of the month`;
}

/** The named day `date` is in its own year, if any ("Good Friday"). */
export function namedDay(date: string): string | null {
	if (!isDay(date)) return null;
	const year = Number(date.slice(0, 4));
	return Object.keys(SPECIAL_DAYS).find((name) => SPECIAL_DAYS[name](year) === date) ?? null;
}

/** The monthly weeks a first date suggests: its own place ("first", or "last"). */
export function weeksFrom(date: string): string[] {
	if (!isDay(date)) return ['1'];
	const { nth, last } = placeInMonth(date);
	return nth ? [nth] : last ? ['last'] : ['1'];
}

/** A repeating special as the planner needs it. */
export interface RepeatSpec {
	id: string;
	name: string;
	/** "7:00 pm", "5:00 pm, 7:00 pm", or '' (never on a Sunday). */
	times: string;
	rule: RepeatRule;
	start: string;
	until: string;
	/** Dates it has already put on the Schedule: never made again, even if taken off. */
	made: readonly string[];
}

/** One note per time: "Name, 7:00 pm", or the name alone. */
export function repeatNotes(name: string, times: string): string[] {
	const list = times
		.split(',')
		.map((t) => t.trim())
		.filter(Boolean);
	return (list.length ? list : ['']).map((t) => (t ? `${name}, ${t}` : name));
}

/**
 * The rows a repeat still has to make from `from` to `end`. A date it has made before is left
 * alone, and a row already there with the same words is not made twice (`taken` holds
 * `date|note` in lower case, taken-off rows included).
 */
export function planRepeat(
	r: RepeatSpec,
	taken: ReadonlySet<string>,
	from: string,
	end: string
): { date: string; note: string }[] {
	const made = new Set(r.made);
	return ruleDates(r.rule, r.start, from, end, r.until)
		.filter((date) => !made.has(date))
		.flatMap((date) =>
			repeatNotes(r.name, r.times)
				.filter((note) => !taken.has(`${date}|${note.toLowerCase()}`))
				.map((note) => ({ date, note }))
		);
}
