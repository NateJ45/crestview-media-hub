// Date words for the coordinator pages. Schedule dates are calendar dates (yyyy-MM-dd);
// timestamps are shown in the church's time zone.
const day = new Intl.DateTimeFormat('en-US', {
	weekday: 'short',
	month: 'short',
	day: 'numeric',
	timeZone: 'UTC'
});
const stamp = new Intl.DateTimeFormat('en-US', {
	month: 'short',
	day: 'numeric',
	hour: 'numeric',
	minute: '2-digit',
	timeZone: 'America/New_York'
});

/** "Sun, Nov 29" for a yyyy-MM-dd date; anything else comes back as it was. */
export function fmtDay(iso: string): string {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
	return day.format(new Date(`${iso}T00:00:00Z`));
}

/**
 * A Schedule row's name. Most dates have one row ("Sun, Nov 29"); a date with two special
 * services (Christmas Eve) has two rows, each named by the time in its note
 * ("Thu, Dec 24, 5:00 pm"), else by its place ("Thu, Dec 24, service 2").
 */
export function rowLabel(
	row: { id: string; date: string; note: string },
	all: { id: string; date: string }[]
): string {
	const same = all.filter((r) => r.date === row.date);
	if (same.length < 2) return fmtDay(row.date);
	const time = /\b(\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?)/i.exec(row.note)?.[1];
	const n = same.findIndex((r) => r.id === row.id) + 1;
	return `${fmtDay(row.date)}, ${time ? time.toLowerCase() : `service ${n}`}`;
}

/** "Nov 21, 2:05 PM" for an ISO timestamp, or "" when there is none. */
export function fmtStamp(iso: string): string {
	const d = new Date(iso);
	return iso && !Number.isNaN(d.getTime()) ? stamp.format(d) : '';
}

/** The pieces of a yyyy-MM-dd date for a date block: { weekday: 'Sun', month: 'Nov', day: '29' }. */
export function dateParts(iso: string): { weekday: string; month: string; day: string } {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { weekday: '', month: '', day: iso };
	const p = Object.fromEntries(
		day.formatToParts(new Date(`${iso}T00:00:00Z`)).map((x) => [x.type, x.value])
	);
	return { weekday: p.weekday ?? '', month: p.month ?? '', day: p.day ?? '' };
}

/** "Just now", "5 minutes ago", "3 hours ago", "Yesterday", then the date and time. */
export function fmtAgo(iso: string, now = Date.now()): string {
	const t = new Date(iso).getTime();
	if (!iso || Number.isNaN(t)) return '';
	const min = Math.round((now - t) / 60_000);
	if (min < 2) return 'Just now';
	if (min < 60) return `${min} minutes ago`;
	const h = Math.round(min / 60);
	if (h < 24) return h === 1 ? 'An hour ago' : `${h} hours ago`;
	if (h < 48) return 'Yesterday';
	return fmtStamp(iso);
}

/** "Last saved 5 minutes ago", "Last saved just now", "Last saved on Nov 21, 2:05 PM"; empty with no time. */
export function lastSaved(iso: string, now = Date.now()): string {
	const phrase = fmtAgo(iso, now);
	if (!phrase) return '';
	const mid = /^[A-Z][a-z]{2} \d/.test(phrase)
		? `on ${phrase}`
		: phrase.charAt(0).toLowerCase() + phrase.slice(1);
	return `Last saved ${mid}`;
}
