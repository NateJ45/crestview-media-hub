// One place for the small words and times the app prints: counts with the right plural and a
// date-time that is never a raw ISO string. Pure, so the spec covers every shape.

/** "1 Sunday", "2 Sundays", "0 Sundays". Irregular plurals pass `many`. */
export function plural(n: number, one: string, many = `${one}s`): string {
	return `${n} ${n === 1 ? one : many}`;
}

/** Just the word: "Sunday" or "Sundays" for n. */
export function pluralWord(n: number, one: string, many = `${one}s`): string {
	return n === 1 ? one : many;
}

/**
 * "Sun, Nov 29, 5:42 pm" for an INSTANT (a timestamp the server wrote with a trailing `Z`: a
 * gather, a publish), shown in the church's time. Wall-clock times the Sheet stored use
 * `whenText`.
 */
export function instantText(iso: string, timeZone = 'America/New_York'): string {
	const d = new Date(iso);
	if (!iso || Number.isNaN(d.getTime())) return iso;
	const day = d.toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		timeZone
	});
	const time = d
		.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
		.replace(' AM', ' am')
		.replace(' PM', ' pm');
	return `${day}, ${time}`;
}

/**
 * "Sun, Nov 29, 10:42 am" from a stored wall-clock time in any of the shapes the app keeps:
 * `2026-11-22T10:15`, `2026-11-22T10:15:00`, `2026-11-22T10:15:00Z`, `2026-11-22 10:15`, with or
 * without a fraction. Wall-clock times are shown as stored (the church's time), never shifted.
 * A date alone gives "Sun, Nov 22"; anything unreadable comes back unchanged.
 */
export function whenText(stored: string): string {
	const m = stored.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
	if (!m) return stored;
	const [, y, mo, d, hh, mm] = m;
	const date = new Date(Date.UTC(+y, +mo - 1, +d, hh ? +hh : 12, mm ? +mm : 0));
	if (Number.isNaN(date.getTime())) return stored;
	const day = date.toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
	if (!hh) return day;
	const time = date
		.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
		.replace(' AM', ' am')
		.replace(' PM', ' pm');
	return `${day}, ${time}`;
}
