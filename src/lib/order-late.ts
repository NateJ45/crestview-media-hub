// A change to an order people have already seen (docs/FEATURE-RULES.md "When the order changes"):
// when one counts as late, how long changes are gathered, and the words that may go to a phone. Pure.
import type { OrderChange } from './order-history.js';
import { churchTime } from './push-rules.js';

/** The evening before the service from this hour, church time: a change after it is late. */
export const LATE_HOUR = { usual: 18, min: 12, max: 23 } as const;

export const isLateHour = (v: unknown): v is number =>
	Number.isInteger(v) && (v as number) >= LATE_HOUR.min && (v as number) <= LATE_HOUR.max;

const MIN = 60_000;
/** Changes this close together are one alert; late ones wait less. Never held longer than `max`. */
const GATHER = { calm: { wait: 10 * MIN, max: 30 * MIN }, late: { wait: 3 * MIN, max: 10 * MIN } };

const dayBefore = (date: string) =>
	new Date(Date.parse(`${date}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** Is a change made now late for a service on `date`? */
export function isLate(date: string, now: Date, hour: number = LATE_HOUR.usual): boolean {
	const t = churchTime(now);
	const eve = dayBefore(date);
	return t.day > eve || (t.day === eve && t.hour >= hour);
}

/** Has the service begun (by the hour)? With no time, only once its day is over. */
export function hasBegun(date: string, startAt: number | null, now: Date): boolean {
	const t = churchTime(now);
	return t.day > date || (t.day === date && startAt !== null && t.hour * 60 >= startAt);
}

/** When people hear about a change: a little after the last one. */
export function settlesAt(opened: string, now: Date, late: boolean): string {
	const g = late ? GATHER.late : GATHER.calm;
	const at = Math.min(now.getTime() + g.wait, Date.parse(opened) + g.max);
	return new Date(Math.max(now.getTime(), at)).toISOString();
}

/** "6pm". */
export const hourWords = (h: number) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

/** "1 added, 2 moved": how many of each, never an item's name or a person's. Safe for a phone. */
export function countWords(changes: readonly OrderChange[]): string {
	const ids = (kind: OrderChange['kind']) =>
		new Set(changes.filter((c) => c.kind === kind).map((c) => c.id));
	const moved = ids('moved');
	const changed = [...ids('changed')].filter((id) => !moved.has(id));
	const counts: [number, string][] = [
		[ids('added').size, 'added'],
		[ids('removed').size, 'taken out'],
		[moved.size, 'moved'],
		[changed.length, 'changed']
	];
	return counts
		.filter(([n]) => n)
		.map(([n, w]) => `${n} ${w}`)
		.join(', ');
}

/** A change on the order as one person reads it ("Changed late"). */
export interface LateChange {
	alertId: number;
	/** Which change is on screen; "Seen it" names it. */
	change: number;
	at: string;
	/** What changed, one line each. */
	words: string[];
	/** Items to mark on the list. */
	ids: string[];
	/** This person is asked to press "Seen it". */
	ask: boolean;
	seen: boolean;
	/** Leaders only: everyone asked, first names, and who has seen it. */
	people: { name: string; seen: boolean }[] | null;
}
