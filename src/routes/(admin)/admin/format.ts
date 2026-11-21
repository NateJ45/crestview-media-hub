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

/** "Nov 21, 2:05 PM" for an ISO timestamp, or "" when there is none. */
export function fmtStamp(iso: string): string {
	const d = new Date(iso);
	return iso && !Number.isNaN(d.getTime()) ? stamp.format(d) : '';
}
