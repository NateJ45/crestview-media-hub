// Live and next, from the clock and the service times only (DESIGN.md "Status lamps").
// Nothing here knows whether the stream is really up, so the words say "should be on
// air" and a service is only ever "live" inside its window:
//   - live: from the start time until LIVE_MINUTES later, on that Sunday;
//   - next: earlier the same Sunday, the next service still to start;
//   - off:  any other time (weekdays, Sunday night, between windows with nothing left).
// Times are the church's clock (America/New_York), whatever the visitor's phone says.

export const CHURCH_TZ = 'America/New_York';
/** How long a service counts as live after it starts. Services run about an hour. */
export const LIVE_MINUTES = 75;

export type ServiceLike = { name: string; time: string };
export type LampState = 'live' | 'next' | 'off';

export interface ServiceStatus<S extends ServiceLike = ServiceLike> {
	state: LampState;
	/** The service the lamp is about: on air, starting next, or the next one ahead. */
	service: S | null;
	/** Minutes until it starts (next, off) or since it started (live). */
	minutes: number;
	/** Whole days until the Sunday, 0 on the day. */
	days: number;
}

/** Sheet times are a 12-hour clock without am/pm; services run 7:00 to 6:59. A special
 *  service's time comes from its note and says which ("10:30 pm"), so that wins. */
export function serviceMinutes(time: string): number {
	const [h, m] = time.split(':').map((part) => parseInt(part, 10));
	const half = /([ap])\.?m/i.exec(time)?.[1].toLowerCase();
	const hour = half ? (h % 12) + (half === 'p' ? 12 : 0) : h < 7 ? h + 12 : h;
	return hour * 60 + (m || 0);
}

/** The church's date (YYYY-MM-DD) and minutes past midnight for a moment. */
export function churchClock(now: Date): { date: string; minutes: number } {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: CHURCH_TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(now);
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
	return {
		date: `${get('year')}-${get('month')}-${get('day')}`,
		minutes: Number(get('hour')) * 60 + Number(get('minute'))
	};
}

function dayDiff(from: string, to: string): number {
	return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 864e5);
}

/** Which service is live or next on `day` (the Sunday the hub is showing), at `now`. */
export function serviceStatus<S extends ServiceLike>(
	now: Date,
	day: { isoDate: string; services: S[] }
): ServiceStatus<S> {
	const clock = churchClock(now);
	const days = dayDiff(clock.date, day.isoDate);
	const sorted = [...day.services].sort((a, b) => serviceMinutes(a.time) - serviceMinutes(b.time));
	const first = sorted[0] ?? null;
	if (days !== 0 || !first) {
		// Not the day (or the Sunday has passed): off air, pointing at the first service.
		return {
			state: 'off',
			service: days > 0 ? first : null,
			minutes: first && days > 0 ? days * 1440 + serviceMinutes(first.time) - clock.minutes : 0,
			days: Math.max(days, 0)
		};
	}
	for (const s of sorted) {
		const start = serviceMinutes(s.time);
		if (clock.minutes >= start && clock.minutes < start + LIVE_MINUTES) {
			return { state: 'live', service: s, minutes: clock.minutes - start, days: 0 };
		}
	}
	const ahead = sorted.find((s) => serviceMinutes(s.time) > clock.minutes);
	if (ahead) {
		return {
			state: 'next',
			service: ahead,
			minutes: serviceMinutes(ahead.time) - clock.minutes,
			days: 0
		};
	}
	return { state: 'off', service: null, minutes: 0, days: 0 };
}

/**
 * True on `day` once every one of its services has passed its live window (Sunday afternoon
 * after your last service): My Sundays then thanks you and moves on to the next Sunday.
 */
export function servicesOver(
	now: Date,
	day: { isoDate: string; services: ServiceLike[] }
): boolean {
	const clock = churchClock(now);
	if (dayDiff(clock.date, day.isoDate) !== 0 || day.services.length === 0) return false;
	const last = Math.max(...day.services.map((s) => serviceMinutes(s.time)));
	return clock.minutes >= last + LIVE_MINUTES;
}

/** The lamp for one service on its day: live in its window, next if it is the next to start. */
export function lampFor<S extends ServiceLike>(status: ServiceStatus<S>, s: S): LampState {
	if (status.service?.name !== s.name) return 'off';
	return status.state === 'off' ? 'off' : status.state;
}

/** How close "next" must be for the public header to offer Watch live instead of "For the team". */
export const WATCH_SOON_MINUTES = 30;

/** The header's Watch live pill: on air, or starting within half an hour; otherwise null. */
export function watchPill<S extends ServiceLike>(
	now: Date,
	day: { isoDate: string; services: S[] }
): { state: 'live' | 'next'; label: string } | null {
	const s = serviceStatus(now, day);
	if (s.state === 'live') return { state: 'live', label: 'Live: watch now' };
	if (s.state === 'next' && s.minutes <= WATCH_SOON_MINUTES)
		return { state: 'next', label: `Watch in ${inWords(s.minutes)}` };
	return null;
}

/** "38 min", "1 hr 19 min", "2 hr". */
export function inWords(minutes: number): string {
	const m = Math.max(0, Math.round(minutes));
	if (m < 60) return `${m} min`;
	const h = Math.floor(m / 60);
	const r = m % 60;
	return r ? `${h} hr ${r} min` : `${h} hr`;
}

/**
 * The UTC moment for a date and 24-hour time on the church's clock ("2026-11-29", "08:30"),
 * daylight saving included, or null when either is not a real date or time.
 */
export function churchTimeToUtc(date: string, time: string): Date | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
	const [h, m] = time.split(':').map(Number);
	if (h > 23 || m > 59) return null;
	const wall = Date.parse(`${date}T${time}:00Z`);
	if (Number.isNaN(wall) || new Date(wall).toISOString().slice(0, 10) !== date) return null;
	// Guess with the offset at the wall time, then correct once with the offset at the guess.
	const offsetAt = (t: number) => {
		const c = churchClock(new Date(t));
		return Date.parse(`${c.date}T00:00:00Z`) + c.minutes * 60_000 - t;
	};
	let utc = wall - offsetAt(wall);
	utc = wall - offsetAt(utc);
	return new Date(utc);
}

const churchWords = new Intl.DateTimeFormat('en-US', {
	timeZone: CHURCH_TZ,
	weekday: 'long',
	month: 'long',
	day: 'numeric',
	hour: 'numeric',
	minute: '2-digit'
});

/** "Sunday, November 29 at 8:30 AM" on the church's clock. */
export function churchMoment(iso: string): string {
	const d = new Date(iso);
	return Number.isNaN(d.getTime()) ? '' : churchWords.format(d);
}
