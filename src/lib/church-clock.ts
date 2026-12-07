// The wall clock at the foot of the sidebar (SidebarClock.svelte, DESIGN.md "Sidebar foot"):
// church time in Cincinnati, 12-hour, with seconds. Pure, no bindings. The time zone database
// (Intl, `CHURCH_TZ`) moves it between EST and EDT on the right night, so nothing here knows the
// dates of daylight saving. The device clock may be wrong: `serverOffset` corrects it from the
// server's Date header.
import { CHURCH_TZ } from './service-status.js';

export interface ChurchTime {
	/** "9:41" (no leading zero, as people write it). */
	hm: string;
	/** "07" */
	s: string;
	/** "AM" or "PM" */
	ampm: 'AM' | 'PM';
	/** "EST" or "EDT": shows daylight saving is applied. */
	zone: string;
	/** "Wed, Dec 2" */
	day: string;
	/** "9:41:07 AM", for the time element's text alternative. */
	spoken: string;
}

const parts = new Intl.DateTimeFormat('en-US', {
	timeZone: CHURCH_TZ,
	hour: 'numeric',
	minute: '2-digit',
	second: '2-digit',
	hour12: true,
	weekday: 'short',
	month: 'short',
	day: 'numeric',
	timeZoneName: 'short'
});

export function churchTime(now: Date): ChurchTime {
	const p = Object.fromEntries(parts.formatToParts(now).map((x) => [x.type, x.value]));
	const ampm = String(p.dayPeriod).toUpperCase() === 'PM' ? 'PM' : 'AM';
	const hm = `${p.hour}:${p.minute}`;
	return {
		hm,
		s: p.second,
		ampm,
		zone: p.timeZoneName,
		day: `${p.weekday}, ${p.month} ${p.day}`,
		spoken: `${hm}:${p.second} ${ampm}`
	};
}

/**
 * How far the device clock is off, in ms, from one round trip: the server's Date header (whole
 * seconds) against the middle of the request. Under 1.5 seconds is the header's own rounding, so
 * it counts as right (0). A missing or unreadable header also gives 0: the device clock stands.
 */
export function serverOffset(
	dateHeader: string | null,
	sentAt: number,
	receivedAt: number
): number {
	if (!dateHeader) return 0;
	const server = Date.parse(dateHeader);
	if (!Number.isFinite(server)) return 0;
	// The header is the second the server answered in: its middle is the best guess.
	const off = server + 500 - (sentAt + receivedAt) / 2;
	return Math.abs(off) < 1500 ? 0 : Math.round(off);
}

const dayParts = new Intl.DateTimeFormat('en-CA', {
	timeZone: CHURCH_TZ,
	year: 'numeric',
	month: '2-digit',
	day: '2-digit'
});

/**
 * The church's calendar day (yyyy-MM-dd) of a stored time. A stored time is UTC, so cutting its
 * first ten characters gives tomorrow's date after about 7 pm in Cincinnati: always pass a
 * timestamp through this before showing its day. A plain date ("2026-12-06") is returned as it is.
 */
export function churchDay(stamp: string): string {
	if (/^\d{4}-\d{2}-\d{2}$/.test(stamp)) return stamp;
	const d = new Date(stamp);
	if (Number.isNaN(d.getTime())) return stamp.slice(0, 10);
	return dayParts.format(d);
}
