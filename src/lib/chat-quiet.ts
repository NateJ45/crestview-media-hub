// Chat parity package 4: the pure rules for "pause notifications", a status's "clear after" and the
// "remind me" times. Church clock, daylight saving included (`churchTimeToUtc`). No D1 here: the
// server (chat-notify.ts, chat-hub.ts) stores the moment these return.
import { churchClock, churchTimeToUtc } from './service-status.js';

const addDays = (date: string, n: number): string => {
	const d = new Date(`${date}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
};
const weekdayOf = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay();

// ---------- pause notifications ----------

export const PAUSES = [
	{ value: '30m', label: '30 minutes' },
	{ value: '1h', label: '1 hour' },
	{ value: '2h', label: '2 hours' },
	{ value: 'tomorrow', label: 'Until tomorrow' }
] as const;
export type PauseChoice = (typeof PAUSES)[number]['value'];

/**
 * When a pause ends (ISO), null for "off", undefined for anything not offered. "Until tomorrow" is
 * the next 8:00 church time: the next day's, or that same morning's when paused between midnight
 * and 8:00 (2026-12-21: a pause at 1am ran to 8am the day after, 31 hours).
 */
export function pauseUntil(choice: unknown, now = new Date()): string | null | undefined {
	if (choice === 'off') return null;
	if (choice === '30m') return new Date(now.getTime() + 30 * 60_000).toISOString();
	if (choice === '1h') return new Date(now.getTime() + 60 * 60_000).toISOString();
	if (choice === '2h') return new Date(now.getTime() + 120 * 60_000).toISOString();
	if (choice === 'tomorrow') {
		const c = churchClock(now);
		const day = c.minutes < 8 * 60 ? c.date : addDays(c.date, 1);
		return churchTimeToUtc(day, '08:00')?.toISOString();
	}
	return undefined;
}

/** Is a pause still running at `now`? */
export const paused = (until: string | null | undefined, now = new Date()): boolean =>
	!!until && Date.parse(until) > now.getTime();

// ---------- a status's "clear after" ----------

export const STATUS_CLEARS = [
	{ value: 'day', label: 'One day' },
	{ value: '30m', label: '30 minutes' },
	{ value: '1h', label: '1 hour' },
	{ value: 'today', label: 'Today' },
	{ value: 'week', label: 'This week' },
	{ value: 'never', label: "Don't clear" }
] as const;
export type StatusClear = (typeof STATUS_CLEARS)[number]['value'];
export const isStatusClear = (v: unknown): v is StatusClear =>
	STATUS_CLEARS.some((c) => c.value === v);

/** When a status clears (ISO), or null when it never does. A day is the default. */
export function statusUntil(choice: unknown, now = new Date()): string | null {
	const c: StatusClear = isStatusClear(choice) ? choice : 'day';
	if (c === 'never') return null;
	if (c === '30m') return new Date(now.getTime() + 30 * 60_000).toISOString();
	if (c === '1h') return new Date(now.getTime() + 60 * 60_000).toISOString();
	if (c === 'day') return new Date(now.getTime() + 24 * 3_600_000).toISOString();
	const today = churchClock(now).date;
	if (c === 'today')
		return (
			churchTimeToUtc(addDays(today, 1), '00:00') ?? new Date(now.getTime() + 864e5)
		).toISOString();
	// This week: through Saturday night, church time (Sunday is the busy day, a new week starts then).
	const toSat = (6 - weekdayOf(today) + 7) % 7;
	return (
		churchTimeToUtc(addDays(today, toSat + 1), '00:00') ?? new Date(now.getTime() + 7 * 864e5)
	).toISOString();
}

/** A status still shows until its moment passes. */
export const statusLive = (until: string | null | undefined, now = new Date()): boolean =>
	!until || Date.parse(until) > now.getTime();

/** One emoji for a status, or ''. Only emoji characters, at most one cluster, no letters or links. */
export function cleanStatusEmoji(raw: unknown): string {
	if (typeof raw !== 'string') return '';
	const s = raw.trim();
	if (!s || s.length > 16) return '';
	return /^\p{Extended_Pictographic}(\u200d\p{Extended_Pictographic}|[\ufe0f\u{1f3fb}-\u{1f3ff}])*$/u.test(
		s
	)
		? s
		: '';
}

// ---------- remind me on a message ----------

export const REMINDS = [
	{ value: '20m', label: 'In 20 minutes' },
	{ value: '1h', label: 'In 1 hour' },
	{ value: 'tomorrow', label: 'Tomorrow at 9:00' },
	{ value: 'sunday', label: 'Next Sunday at 8:00' }
] as const;
export type RemindChoice = (typeof REMINDS)[number]['value'];

/** When the reminder is due (ISO) or undefined. The default hour of a day is 9:00, church time. */
export function remindAt(choice: unknown, now = new Date()): string | undefined {
	if (choice === '20m') return new Date(now.getTime() + 20 * 60_000).toISOString();
	if (choice === '1h') return new Date(now.getTime() + 60 * 60_000).toISOString();
	const today = churchClock(now).date;
	if (choice === 'tomorrow') return churchTimeToUtc(addDays(today, 1), '09:00')?.toISOString();
	if (choice === 'sunday') {
		const ahead = (7 - weekdayOf(today)) % 7 || 7;
		return churchTimeToUtc(addDays(today, ahead), '08:00')?.toISOString();
	}
	return undefined;
}
