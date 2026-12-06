// A plan's day in a few words for a button: "Fri, Dec 8", on the church's clock. Pure.
import { CHURCH_TZ } from '#lib/service-status.js';

const parts = new Intl.DateTimeFormat('en-US', {
	timeZone: CHURCH_TZ,
	weekday: 'short',
	day: 'numeric',
	month: 'short'
});

/** "Fri, Dec 8" for an ISO time; empty for something that is not a time. */
export function shortDay(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	const p = Object.fromEntries(parts.formatToParts(d).map((x) => [x.type, x.value]));
	return `${p.weekday}, ${p.month} ${p.day}`;
}
