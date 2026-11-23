// Shared by the team area's server loads and its pages: what each Schedule job cell means,
// service times, and date words. Pure, no bindings.
import type { Service, Setup, SlotKey } from '#lib/rota-types.js';
import { serviceWords } from '#lib/admin-info.js';

export type ServiceName = 'Traditional' | 'Contemporary';
/** A job's service: one of the two, or `Both services` for Photo and Video (one person, whole Sunday). */
export type JobService = ServiceName | 'Both services';
/** The colour token stem in app.css for each job (--sound, --soundbg, --soundsolid ...). */
export type JobTone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

export interface JobInfo {
	slot: SlotKey;
	service: JobService;
	/** The job's name as the Checklists tab and the Sheet write it. */
	role: 'Stream' | 'Sound' | 'ProPresenter' | 'Camera' | 'Photo' | 'Video';
	tone: JobTone;
}

export const JOBS: Record<SlotKey, JobInfo> = {
	tradStream: { slot: 'tradStream', service: 'Traditional', role: 'Stream', tone: 'stream' },
	tradSound: { slot: 'tradSound', service: 'Traditional', role: 'Sound', tone: 'sound' },
	tradPro: { slot: 'tradPro', service: 'Traditional', role: 'ProPresenter', tone: 'pp' },
	tradCamera: { slot: 'tradCamera', service: 'Traditional', role: 'Camera', tone: 'cam' },
	contSound: { slot: 'contSound', service: 'Contemporary', role: 'Sound', tone: 'sound' },
	contPro: { slot: 'contPro', service: 'Contemporary', role: 'ProPresenter', tone: 'pp' },
	photo: { slot: 'photo', service: 'Both services', role: 'Photo', tone: 'photo' },
	video: { slot: 'video', service: 'Both services', role: 'Video', tone: 'video' }
};

/** The team area's own navigation (phone tab bar and the sidebar's first group). */
export const teamNav = [
	{ href: '/my', label: 'My Sundays', icon: 'calendar' },
	{ href: '/my/this-sunday', label: 'This Sunday', icon: 'team' },
	{ href: '/my/checklist', label: 'Checklist', icon: 'list' },
	{ href: '/my/details', label: 'My details', icon: 'user' }
] as const;

/**
 * The team workspace in the sidebar (and the phone "More" sheet): the four above plus the
 * guides, the learning paths and the news. `section` groups them in the sidebar; `bar`
 * marks the three that sit in the phone tab bar beside "More".
 */
export const teamWorkspace = [
	{ href: '/my', label: 'My Sundays', icon: 'calendar', section: 'sundays', bar: true },
	{ href: '/my/this-sunday', label: 'This Sunday', icon: 'team', section: 'sundays', bar: true },
	{ href: '/my/checklist', label: 'Checklist', icon: 'list', section: 'sundays', bar: true },
	// Carries the unread count (layout data `forYou`); first in the phone "More" sheet.
	{ href: '/my/for-you', label: 'For you', icon: 'inbox', section: 'sundays', bar: false },
	{ href: '/wiki', label: 'Guides', icon: 'book', section: 'team', bar: false },
	{ href: '/my/learn', label: 'Learn', icon: 'route', section: 'team', bar: false },
	{ href: '/my/news', label: 'News', icon: 'mail', section: 'team', bar: false },
	{ href: '/my/shoots', label: 'Shoots', icon: 'camera', section: 'team', bar: false },
	{ href: '/my/details', label: 'My details', icon: 'user', section: 'team', bar: false },
	{ href: '/my/settings', label: 'Settings', icon: 'wrench', section: 'team', bar: false }
] as const;

/**
 * The Worship workspace (README "Worship team"): the worship team's own sidebar and phone bar.
 * `bar` marks the three in the phone tab bar beside "More". Guides and Courses are the shared
 * pages (/wiki, /my/learn), opened from here so the worship team has one set of places.
 */
export const worshipWorkspace = [
	{ href: '/worship', label: 'Overview', icon: 'home', bar: true },
	{ href: '/worship/order', label: 'Order of service', icon: 'list', bar: true },
	{ href: '/worship/news', label: 'News', icon: 'mail', bar: true },
	{ href: '/wiki', label: 'Guides', icon: 'book', bar: false },
	{ href: '/my/learn', label: 'Courses', icon: 'route', bar: false }
] as const;

/** The pathname is inside the Worship workspace's own pages. */
export function inWorship(pathname: string): boolean {
	return pathname === '/worship' || pathname.startsWith('/worship/');
}

/** Is `href` the current page of the Worship workspace? "/worship" is its Overview only. */
export function worshipCurrent(pathname: string, href: string): boolean {
	const path = pathname.replace(/\/$/, '') || '/';
	if (href === '/worship') return path === '/worship';
	return path === href || path.startsWith(`${href}/`);
}

/** The views of Learn (ui/Tabs): courses, the job paths, and how to use Churchfront. */
export const LEARN_TABS = [
	{ href: '/my/learn', label: 'Courses' },
	{ href: '/my/learn/paths', label: 'Job paths' },
	{ href: '/my/learn/churchfront', label: 'Churchfront' }
] as const;

/** Is `href` the current page of the team workspace? Exact sub-pages count; "/my" covers its untabbed pages. */
export function workspaceCurrent(pathname: string, href: string): boolean {
	const path = pathname.replace(/\/$/, '') || '/';
	if (href !== '/my') return path === href || path.startsWith(`${href}/`);
	return (
		path === '/my' ||
		(path.startsWith('/my/') &&
			!teamWorkspace.some(
				(t) => t.href !== '/my' && (path === t.href || path.startsWith(`${t.href}/`))
			))
	);
}

/** Is `href` the current team page? "/my" also covers its sub-pages that have no tab. */
export function teamCurrent(pathname: string, href: string): boolean {
	const path = pathname.replace(/\/$/, '') || '/';
	if (href !== '/my') return path === href || path.startsWith(`${href}/`);
	if (path === '/my') return true;
	return (
		path.startsWith('/my/') && !teamNav.some((t) => t.href !== '/my' && path.startsWith(t.href))
	);
}

/** Where each service meets (matches the public hub). */
export const ROOMS: Record<ServiceName, string> = {
	Traditional: 'Main Sanctuary',
	Contemporary: 'Middle Sanctuary'
};

/**
 * The church's "Crestview Media: Join the team" form (AV Rota join.gs): the real joining
 * step. One answer adds the person to the Roster and emails the coordinators, so the hub
 * only ever links to it. Never submit it from code or as a test.
 */
export const JOIN_FORM_URL =
	'https://docs.google.com/forms/d/e/1FAIpQLScMHiyVu-OyNbys5sxDsAswj_ACEikxiqMwUmmteliNpeOBrA/viewform';

/** The church's public "What can you do?" training form (AV Rota training.gs). */
export const TRAINING_FORM_URL =
	'https://docs.google.com/forms/d/e/1FAIpQLSda8revbs_7CjCP08zp81WGqqROFvkw2pAHfYXCH__J-LQpZQ/viewform';

/** The church's public "something went wrong on Sunday" form (AV Rota problems.gs). */
export const PROBLEM_FORM_URL =
	'https://docs.google.com/forms/d/e/1FAIpQLSda2oKkBsMDFUuNm9OzpBrVrB6YPiQ7b1I4AqiuDGnl6ub9wg/viewform';

/**
 * Start time ("9:00") of a service on a date. Setup holds the times before and after the
 * swap date (Setup C7); a special row has no regular time, so null.
 */
export function serviceTime(
	setup: Setup | null | undefined,
	name: ServiceName,
	date: string,
	special = false
): string | null {
	if (special || !setup) return null;
	const s = setup.services.find((x) => x.name === name);
	if (!s) return null;
	return setup.swapDate && date >= setup.swapDate ? s.after : s.before;
}

/** "11:00" minus 45 minutes -> "10:15". Times are the Sheet's 12-hour clock without am/pm. */
export function minusMinutes(time: string, minutes: number): string {
	const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
	if (!m) return time;
	let total = Number(m[1]) * 60 + Number(m[2]) - minutes;
	total = ((total % 720) + 720) % 720;
	const h = Math.floor(total / 60) || 12;
	return `${h}:${String(total % 60).padStart(2, '0')}`;
}

/** "9:00" -> "9:00 am"; services run in the morning unless the hour is 12 or 1 to 8. */
export function withAmPm(time: string): string {
	const h = Number(time.split(':')[0]);
	// Same rule as the Sheet's 12-hour times: 7:00 to 11:59 is morning, 12:00 to 6:59 afternoon.
	return `${time} ${h >= 7 && h <= 11 ? 'am' : 'pm'}`;
}

const DATE_UTC = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);

/** "Sunday, November 29" */
export function longDate(iso: string): string {
	return DATE_UTC(iso).toLocaleDateString('en-US', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/** "Nov 29" */
/** "Sun, Nov 29": for rows that already show a date tile. */
export function dayDate(iso: string): string {
	return DATE_UTC(iso).toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

export function shortDate(iso: string): string {
	return DATE_UTC(iso).toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/** { month: "DEC", day: "13", weekday: "Sunday" } for the date tiles. */
export function dateTile(iso: string) {
	const d = DATE_UTC(iso);
	const f = (o: Intl.DateTimeFormatOptions) =>
		d.toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
	return {
		month: f({ month: 'short' }).toUpperCase(),
		day: f({ day: 'numeric' }),
		weekday: f({ weekday: 'long' })
	};
}

/** Whole days from `from` to `to` (both yyyy-MM-dd). */
export function daysBetween(from: string, to: string): number {
	return Math.round((DATE_UTC(to).getTime() - DATE_UTC(from).getTime()) / 86_400_000);
}

/** "Today", "Tomorrow", "In 8 days". */
export function inDays(from: string, to: string): string {
	const n = daysBetween(from, to);
	if (n <= 0) return 'Today';
	if (n === 1) return 'Tomorrow';
	return `In ${n} days`;
}

/** A row's own label: the note for a special service, else the date's weekday name. */
export function rowLabel(s: Pick<Service, 'special' | 'note' | 'date'>): string {
	return s.special && s.note ? s.note : '';
}

/** The jobs `rota` holds on a row, in Sheet order. */
export function jobsOf(s: Pick<Service, 'slots'>, rota: string): JobInfo[] {
	return (Object.keys(JOBS) as SlotKey[]).filter((k) => s.slots[k] === rota).map((k) => JOBS[k]);
}

/** "ProPresenter, Traditional" / "Sound, Contemporary and Camera, Traditional". */
export function jobWords(jobs: { role: string; service: string }[]): string {
	const parts = jobs.map((j) => `${j.role}, ${serviceWords(j.service)}`);
	return parts.length > 1
		? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
		: (parts[0] ?? '');
}

/** A calendar file for one volunteer's row: one event per job, from arrival to 75 minutes after the start. */
export interface CalendarRow {
	id: string;
	date: string;
	note: string;
	special: boolean;
	jobs: {
		role: string;
		service: string;
		time: string | null;
		/** Photo and Video (both services): the later service's time; the event runs to 75 minutes after it. */
		also?: string | null;
		arrive: string | null;
		room: string;
	}[];
}

export function myCalendar(row: CalendarRow): string {
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Crestview Media Team//Hub//EN',
		...calendarEvents(row),
		'END:VCALENDAR',
		''
	].join('\r\n');
}

/**
 * The VEVENTs for one row, CRLF-joined each. `stamp` is the DTSTAMP (UTC, yyyyMMddTHHmmssZ);
 * the one-file download uses the row's date. The feed (calendar-feed.ts) passes its own.
 */
export function calendarEvents(row: CalendarRow, stamp?: string): string[] {
	const ymd = row.date.replaceAll('-', '');
	const uidBase = row.id.replace('#', '-');
	// The Sheet's regular times are morning times on a 12-hour clock ("9:00", "11:00").
	const clock = (time: string, addMinutes = 0) => {
		const [h, m] = time.split(':').map(Number);
		const total = h * 60 + m + addMinutes;
		const hh = String(Math.floor(total / 60)).padStart(2, '0');
		return `${ymd}T${hh}${String(total % 60).padStart(2, '0')}00`;
	};
	const esc = (s: string) => s.replace(/([,;\\])/g, '\\$1');
	return row.jobs.map((j, i) => {
		const lines = [
			'BEGIN:VEVENT',
			`UID:${uidBase}-${i}-${j.role.toLowerCase()}@crestview-media-hub`,
			`DTSTAMP:${stamp ?? `${ymd}T000000Z`}`
		];
		if (j.time) {
			lines.push(
				`DTSTART;TZID=America/New_York:${clock(j.arrive ?? j.time)}`,
				`DTEND;TZID=America/New_York:${clock(j.also ?? j.time, 75)}`
			);
		} else {
			lines.push(`DTSTART;VALUE=DATE:${ymd}`);
		}
		const what = row.special && row.note ? row.note : serviceWords(j.service);
		lines.push(
			`SUMMARY:${esc(`Crestview Media: ${j.role}, ${what}`)}`,
			`LOCATION:${esc(`${j.room}, Crestview Presbyterian Church`)}`,
			'END:VEVENT'
		);
		return lines.join('\r\n');
	});
}
