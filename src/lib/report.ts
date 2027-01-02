// The maths and words of /admin/report, kept pure so they are tested without a database.
// Counts only: nothing here can hold a person's name, because the stored stats never do.
import type { DailyStats } from '#lib/server/stats.js';

export type { DailyStats };

export const PERIODS = [
	{ days: 30, label: '30 days', words: 'the last 30 days' },
	{ days: 90, label: '90 days', words: 'the last 90 days' },
	{ days: 365, label: '1 year', words: 'the last year' }
] as const;
export type PeriodDays = (typeof PERIODS)[number]['days'];

const DAY_MS = 86_400_000;

/** yyyy-MM-dd plus n days (calendar maths in UTC, so no daylight-saving drift). */
export function shiftDay(iso: string, n: number): string {
	return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** The day a period starts on: today minus its length ("since October 21" for 30 days). */
export function periodStart(today: string, days: number): string {
	return shiftDay(today, -days);
}

/** Rows inside the period (oldest first), today's included. */
export function inPeriod(rows: DailyStats[], today: string, days: number): DailyStats[] {
	const from = periodStart(today, days);
	return rows.filter((r) => r.day >= from && r.day <= today);
}

/**
 * The row to compare today with: the earliest stored day inside the period, if it is
 * before today. Null when the history only has today (or nothing).
 */
export function baseline(rows: DailyStats[], today: string, days: number): DailyStats | null {
	return inPeriod(rows, today, days).find((r) => r.day < today) ?? null;
}

/** First day of collection, or null. */
export function countingSince(rows: DailyStats[]): string | null {
	return rows[0]?.day ?? null;
}

const long = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const longYear = new Intl.DateTimeFormat('en-US', {
	month: 'long',
	day: 'numeric',
	year: 'numeric',
	timeZone: 'UTC'
});
/** "October 21" for a yyyy-MM-dd day. */
export const dayWords = (iso: string) => long.format(new Date(`${iso}T00:00:00Z`));
/** "October 21, 2026". */
export const dayWordsYear = (iso: string) => longYear.format(new Date(`${iso}T00:00:00Z`));

/** "up 3 since October 21", "down 1 point since ...", "no change since ...". */
export function changeWords(
	delta: number | null,
	since: string | null,
	unit?: [string, string]
): string {
	if (delta === null || !since) return '';
	const when = `since ${dayWords(since)}`;
	if (delta === 0) return `no change ${when}`;
	const n = Math.abs(delta);
	const u = unit ? ` ${n === 1 ? unit[0] : unit[1]}` : '';
	return `${delta > 0 ? 'up' : 'down'} ${n}${u} ${when}`;
}

export interface Headline {
	key: 'rate' | 'open' | 'onRota' | 'trained' | 'signedIn';
	label: string;
	/** What to show: "90%", "3", or "none yet" when there is nothing to measure. */
	value: string;
	/** The raw number (null when there is none). */
	number: number | null;
	/** The change since the period start in words, or '' when there is no history to compare. */
	change: string;
	hint: string;
}

const pick: Record<Headline['key'], (s: DailyStats) => number | null> = {
	rate: (s) => s.weeks8.rate,
	open: (s) => s.weeks8.open,
	onRota: (s) => s.people.onRota,
	trained: (s) => s.people.trainedAny,
	signedIn: (s) => s.signIns.last30
};

/** The five headline numbers for today, each compared with the start of the period. */
export function headlines(current: DailyStats, base: DailyStats | null): Headline[] {
	const since = base?.day ?? null;
	const make = (
		key: Headline['key'],
		label: string,
		hint: string,
		fmt: (n: number) => string,
		unit?: [string, string]
	): Headline => {
		const now = pick[key](current);
		const was = base ? pick[key](base) : null;
		return {
			key,
			label,
			hint,
			number: now,
			value: now === null ? 'None yet' : fmt(now),
			change: now !== null && was !== null ? changeWords(now - was, since, unit) : ''
		};
	};
	return [
		make('rate', 'Jobs filled', 'Next 8 weeks', (n) => `${n}%`, ['point', 'points']),
		make('open', 'Open slots', 'Next 8 weeks', String),
		make('onRota', 'People on the schedule', 'From People', String),
		make('trained', 'Trained on a job', 'At least one job', String),
		make('signedIn', 'Signed in', 'Last 30 days', String)
	];
}

// ---------- the sentences for leadership ----------

const WORDS = [
	'zero',
	'one',
	'two',
	'three',
	'four',
	'five',
	'six',
	'seven',
	'eight',
	'nine',
	'ten',
	'eleven',
	'twelve',
	'thirteen',
	'fourteen',
	'fifteen',
	'sixteen',
	'seventeen',
	'eighteen',
	'nineteen',
	'twenty'
];
const word = (n: number) => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * Three or four plain sentences from today's numbers. Each is only written when the numbers
 * support it, and none names a person.
 */
export function reportSentences(s: DailyStats): string[] {
	const out: string[] = [];
	const { needed, filled, open, rate } = s.weeks8;
	if (needed > 0 && rate !== null) {
		if (open === 0) {
			out.push('Every job over the next eight weeks has someone on it.');
		} else {
			const tenths = Math.round(rate / 10);
			if (tenths >= 1 && tenths <= 9 && Math.abs(rate - tenths * 10) <= 3) {
				const lead = rate === tenths * 10 ? '' : 'About ';
				const phrase = `${word(tenths)} in ten`;
				out.push(
					`${lead}${lead ? phrase : cap(phrase)} jobs over the next eight weeks have someone on them.`
				);
			} else {
				out.push(`${filled} of ${needed} jobs over the next eight weeks have someone on them.`);
			}
			out.push(`${cap(word(open))} ${plural(open, 'job still needs', 'jobs still need')} someone.`);
		}
	}
	if (s.people.onRota > 0) {
		const t = s.people.trainedAny;
		out.push(
			`${cap(word(s.people.onRota))} ${plural(s.people.onRota, 'person is', 'people are')} on the schedule, and ${word(t)} ${plural(t, 'person is', 'people are')} trained on at least one job.`
		);
	}
	const n = s.signIns.last30;
	if (n > 0) {
		out.push(
			`${cap(word(n))} ${plural(n, 'person', 'people')} signed in to the hub in the last 30 days.`
		);
	}
	return out.slice(0, 4);
}

// ---------- chart series ----------

/** For each service day seen in the rows, the latest figures on or before that day. */
export function confirmationsBySunday(
	rows: DailyStats[],
	limit = 8
): { date: string; confirmed: number; notYet: number; cant: number }[] {
	const latest = new Map<string, DailyStats>();
	for (const r of rows) {
		const d = r.confirmations.date;
		if (!d || r.day > d) continue;
		latest.set(d, r); // rows run oldest first, so the last one on or before the day wins
	}
	return [...latest.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.slice(-limit)
		.map(([date, r]) => ({
			date,
			confirmed: r.confirmations.confirmed,
			notYet: r.confirmations.notYet,
			cant: r.confirmations.cant
		}));
}

/**
 * At most `max` rows spread across the period, always keeping the first and last, so a year
 * of days still draws as a readable line.
 */
export function thin<T>(rows: T[], max = 14): T[] {
	if (rows.length <= max) return rows;
	const out: T[] = [];
	for (let i = 0; i < max; i++) out.push(rows[Math.round((i * (rows.length - 1)) / (max - 1))]);
	return out;
}

// ---------- the CSV ----------

export const CSV_COLUMNS = [
	'day',
	'jobs_needed_8w',
	'jobs_filled_8w',
	'open_slots_8w',
	'fill_rate_8w_pct',
	'next_service_day',
	'next_jobs_needed',
	'next_jobs_filled',
	'next_open_slots',
	'next_fill_rate_pct',
	'people_on_rota',
	'trained_any',
	'trained_sound',
	'trained_propresenter',
	'trained_stream',
	'trained_camera',
	'learning_sound',
	'learning_propresenter',
	'learning_stream',
	'learning_camera',
	'signed_in_ever',
	'signed_in_30d',
	'confirm_day',
	'confirmed',
	'not_yet',
	'cant_make_it',
	'confirmed_that_day_app',
	'confirmed_that_day_link',
	'enquiries_waiting',
	'enquiries_30d',
	'enquiries_total',
	'swaps_30d',
	'checklist_day',
	'checklist_people_with_job',
	'checklist_people_ticked'
] as const;

/** One row of the CSV, in CSV_COLUMNS order. */
export function csvRow(s: DailyStats): (string | number)[] {
	const rate = (n: number | null) => (n === null ? '' : n);
	return [
		s.day,
		s.weeks8.needed,
		s.weeks8.filled,
		s.weeks8.open,
		rate(s.weeks8.rate),
		s.nextDay.date ?? '',
		s.nextDay.needed,
		s.nextDay.filled,
		s.nextDay.open,
		rate(s.nextDay.rate),
		s.people.onRota,
		s.people.trainedAny,
		s.people.trained.sound,
		s.people.trained.pp,
		s.people.trained.stream,
		s.people.trained.cam,
		s.people.learning.sound,
		s.people.learning.pp,
		s.people.learning.stream,
		s.people.learning.cam,
		s.signIns.ever,
		s.signIns.last30,
		s.confirmations.date ?? '',
		s.confirmations.confirmed,
		s.confirmations.notYet,
		s.confirmations.cant,
		s.confirmations.madeToday.app,
		s.confirmations.madeToday.link,
		s.enquiries.waiting,
		s.enquiries.last30,
		s.enquiries.total,
		s.swaps.last30,
		s.checklist.date ?? '',
		s.checklist.withJob,
		s.checklist.ticked
	];
}

/** The CSV text: a header, then one row per day, oldest first. Every value is a count or a date. */
export function toCsv(rows: DailyStats[]): string {
	return [CSV_COLUMNS.join(','), ...rows.map((r) => csvRow(r).join(','))].join('\r\n') + '\r\n';
}
