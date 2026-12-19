// Away days picked on the month (docs/REFERENCE.md "Away dates on My Schedule"): the pure half. Which
// days belong together, what is left of a stretch when a day is taken out of it, and the person's own
// list in words. The server half is `src/lib/server/away-month.ts`.
import { covers, isWish, WEEK_WORDS, type AwayRow } from '#lib/away-dates.js';

/** The longest run of days one save may mark. */
export const RUN_MAX_DAYS = 120;
/** How far ahead a day can be marked. */
export const AHEAD_DAYS = 366;
/** The person's own short reason. */
export const REASON_MAX = 80;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** The day `n` days after `iso`. */
export function plusDays(iso: string, n: number): string {
	const d = new Date(`${iso}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

/** A real calendar day written yyyy-MM-dd (30 February is not one). */
export const isDay = (v: string): boolean =>
	ISO.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && plusDays(v, 0) === v;

export interface Span {
	from: string;
	to: string;
}

/** Days next to each other as one span each, in order. */
export function runsOf(days: Iterable<string>): Span[] {
	const out: Span[] = [];
	for (const d of [...new Set(days)].sort()) {
		const last = out[out.length - 1];
		if (last && plusDays(last.to, 1) === d) last.to = d;
		else out.push({ from: d, to: d });
	}
	return out;
}

/** Every day of a span, both ends in it. */
export function daysOf(s: Span): string[] {
	const out: string[] = [];
	for (let d = s.from; d <= s.to; d = plusDays(d, 1)) out.push(d);
	return out;
}

/** How many days a span holds. */
export const lengthOf = (s: Span): number =>
	Math.round((Date.parse(`${s.to}T12:00:00Z`) - Date.parse(`${s.from}T12:00:00Z`)) / 864e5) + 1;

type Stored = Pick<AwayRow, 'kind' | 'from' | 'to' | 'week'>;

/** What is left of a stored stretch or pattern once `gone` is taken out; nothing when it is used up. */
export function leftOf(row: Stored, gone: ReadonlySet<string>): Span[] {
	if (row.from === null || row.to === null) return [];
	const spans: Span[] = [];
	let from: string | null = null;
	for (const d of daysOf({ from: row.from, to: row.to })) {
		if (gone.has(d) && covers(row, d)) {
			if (from !== null) spans.push({ from, to: plusDays(d, -1) });
			from = null;
		} else from ??= d;
	}
	if (from !== null) spans.push({ from, to: row.to });
	// A pattern's leftover with none of its Sundays in it marks nothing.
	return spans.filter((s) => daysOf(s).some((d) => covers(row, d)));
}

export interface AwayItem {
	key: string;
	/** "Sun, Jan 10", "Jul 1 to Jul 14", "1st Sundays, Jan 1 to Mar 31". */
	what: string;
	/** Every day it marks, from today on: what "Take back" sends. */
	days: string[];
	/** The person's own words, '' when they gave none. */
	reason: string;
	/** Saved, but not on the rota yet. */
	waiting: boolean;
	/** The leaders may read the reason. Absent or false: it is theirs alone. */
	leadersSee?: boolean;
}

/** A person's own reason for days away, and whether they were told their leaders see it. */
export interface OwnReason {
	words: string;
	leaders: boolean;
}

const short = (iso: string, weekday = false) =>
	new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
		...(weekday ? { weekday: 'short' } : {}),
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});

export const spanWords = (s: Span): string =>
	s.from === s.to ? short(s.from, true) : `${short(s.from)} to ${short(s.to)}`;

/**
 * The person's own days away as a short list, soonest first. Days and stretches that touch and carry
 * the same reason (seen by the same people) read as one; a "1st Sunday" pattern keeps its own line.
 */
export function awayItems(
	rows: readonly AwayRow[],
	reasons: ReadonlyMap<number, OwnReason>,
	today: string,
	/** Days only the rota's own record marks: they can be taken back like the rest. */
	rotaOnly: readonly string[] = []
): AwayItem[] {
	type Part = Span &
		Required<Pick<AwayItem, 'reason' | 'waiting' | 'days' | 'leadersSee'>> & {
			week: number | null;
		};
	const parts: Part[] = [];
	for (const r of rows) {
		if (isWish(r) || r.from === null || r.to === null || r.to < today) continue;
		const days = daysOf({ from: r.from < today ? today : r.from, to: r.to }).filter((d) =>
			covers(r, d)
		);
		if (!days.length) continue;
		parts.push({
			from: r.from,
			to: r.to,
			week: r.kind === 'nth' ? r.week : null,
			reason: reasons.get(r.id)?.words ?? '',
			leadersSee: !!reasons.get(r.id)?.leaders,
			waiting: r.sheet !== 'sent' && r.sheet !== 'none',
			days
		});
	}
	for (const d of new Set(rotaOnly))
		parts.push({
			from: d,
			to: d,
			week: null,
			reason: '',
			leadersSee: false,
			waiting: false,
			days: [d]
		});
	parts.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
	const out: Part[] = [];
	for (const p of parts) {
		const near = out.find(
			(o) =>
				o.week === null &&
				p.week === null &&
				o.reason === p.reason &&
				o.leadersSee === p.leadersSee &&
				o.waiting === p.waiting &&
				p.from <= plusDays(o.to, 1)
		);
		if (near) {
			if (p.to > near.to) near.to = p.to;
			near.days = [...new Set([...near.days, ...p.days])].sort();
		} else out.push({ ...p });
	}
	return out.map((p) => ({
		key: `${p.from}:${p.to}:${p.week ?? ''}:${p.leadersSee ? 1 : ''}:${p.reason}`,
		what: p.week ? `${WEEK_WORDS[p.week - 1]} Sundays, ${spanWords(p)}` : spanWords(p),
		days: p.days,
		reason: p.reason,
		waiting: p.waiting,
		leadersSee: p.leadersSee
	}));
}

/** What a person already has on a day, for the month's words. */
export interface DayPlan {
	/** "Camera, Traditional". */
	words: string;
	/**
	 * The rota row of an AV or Creative job they hold. Such a day is never marked on its own: "I can't
	 * make it" is the way off it, so the leaders find cover.
	 */
	rowId: string | null;
	/** Where that day opens. */
	href: string;
}

/** What the month needs from the server. */
export interface AwayMonth {
	items: AwayItem[];
	busy: { date: string; words: string; rowId: string | null }[];
	/** The last day that can be marked. */
	last: string;
	/** The form action that saves (the person is always the one signed in). */
	action: string;
	/**
	 * A reason written now will be seen by their leaders, so the page says so beside the box and sends
	 * `seen=leaders` with it. Absent (a page kept from before) or false (under 18): theirs alone.
	 */
	leadersSee?: boolean;
}
