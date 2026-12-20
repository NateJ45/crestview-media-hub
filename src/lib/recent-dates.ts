// The service dates this browser opened lately, for the list under "Services" in the top bar
// (docs/DESIGN.md "Main places"). Dates only, kept in this browser (localStorage) and never sent
// anywhere; nothing is kept on a shared computer. Pure: the store is `recent-dates.svelte.ts`.

export const RECENT_KEY = 'hub-recent-dates';
export const RECENT_MAX = 5;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The date a service page is about ("/my/schedule/2026-12-20/live" too), or null. */
export function openedDate(pathname: string): string | null {
	const at = /^\/my\/schedule\/([^/]+)(\/|$)/.exec(pathname)?.[1] ?? '';
	return DAY.test(at) ? at : null;
}

/** The list with this date first, nothing twice, at most `RECENT_MAX`. */
export function withDate(list: readonly string[], date: string): string[] {
	return [date, ...list.filter((d) => d !== date)].slice(0, RECENT_MAX);
}

/** What was stored, read back with care: anything that is not a list of dates is nothing. */
export function readDates(raw: string | null): string[] {
	try {
		const v: unknown = JSON.parse(raw ?? '[]');
		if (!Array.isArray(v)) return [];
		const days = v.filter((d): d is string => typeof d === 'string' && DAY.test(d));
		return [...new Set(days)].slice(0, RECENT_MAX);
	} catch {
		return [];
	}
}
