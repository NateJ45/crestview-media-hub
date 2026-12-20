// The services on one day, and which of them has started: what the booth screen, the problem
// forms, a volunteer's card and the leaders' Today need on a service day (flow audit round 2).
// Pure, from the church clock and the service times only (service-status.ts). A special
// service's time is read from its note ("Late carol service, 10:30 pm"), and it is named by the
// words before the comma, never "Traditional" or "Contemporary".
import { churchClock, LIVE_MINUTES, serviceMinutes } from './service-status.js';
import { SPECIAL_SERVICE } from './catalog.js';
import { editorKey } from './service-order-edit.js';
import { servicesOn } from './slots.js';
import { timeIn } from './special-services.js';
import { serviceTime } from './team.js';
import type { Setup, Slots } from './rota-types.js';

export interface DayService {
	/** A service's id ("Traditional"...: `serviceName` for words), or the special service's own name. */
	name: string;
	/** "9:30" (the Sheet's clock) or "10:30 pm"; null when no time is set. */
	time: string | null;
	special: boolean;
	/** The row and the service (`editorKey`), when the rows say which they are. */
	key?: string;
}

/** "Late carol service" from "Late carol service, 10:30 pm". */
export function specialName(note: string): string {
	return note.split(',')[0].trim() || 'Special service';
}

/** The day's services, earliest first. A special row is one service of its own. */
export function dayServices(
	rows: { id?: string; date: string; special: boolean; note: string; slots?: Slots }[],
	setup: Setup | null | undefined
): DayService[] {
	const out: DayService[] = [];
	for (const r of rows) {
		const key = (service: string) => (r.id ? { key: editorKey(r.id, service) } : {});
		if (r.special) {
			out.push({
				name: specialName(r.note),
				time: timeIn(r.note) || null,
				special: true,
				...key(SPECIAL_SERVICE)
			});
			continue;
		}
		for (const name of servicesOn(r.slots ?? {}, r.date)) {
			if (!out.some((s) => s.name === name && !s.special))
				out.push({
					name,
					time: serviceTime(setup, name, r.date),
					special: false,
					...key(name)
				});
		}
	}
	const at = (s: DayService) => (s.time ? serviceMinutes(s.time) : 24 * 60);
	return out.sort((a, b) => at(a) - at(b));
}

/** True from a service's start time until its live window ends, on `date`. */
export function hasStarted(now: Date, date: string, time: string | null | undefined): boolean {
	const clock = churchClock(now);
	if (!time || clock.date !== date) return false;
	const start = serviceMinutes(time);
	return clock.minutes >= start && clock.minutes < start + LIVE_MINUTES;
}

/** True once every timed service on `date` is past its window, or the day has gone. A day
 *  with no timed service counts until midnight. */
export function dayOver(now: Date, date: string, services: { time: string | null }[]): boolean {
	const clock = churchClock(now);
	if (clock.date !== date) return clock.date > date;
	const starts = services.flatMap((s) => (s.time ? [serviceMinutes(s.time)] : []));
	return !!starts.length && clock.minutes >= Math.max(...starts) + LIVE_MINUTES;
}

/** The service to show or pick now: the one on now, else the next to start, else the last. */
export function currentService<S extends { time: string | null }>(
	now: Date,
	services: S[]
): S | null {
	const { minutes } = churchClock(now);
	const timed = services
		.filter((s) => s.time)
		.sort((a, b) => serviceMinutes(a.time!) - serviceMinutes(b.time!));
	const on = [...timed].reverse().find((s) => {
		const start = serviceMinutes(s.time!);
		return minutes >= start && minutes < start + LIVE_MINUTES;
	});
	const next = timed.find((s) => serviceMinutes(s.time!) > minutes);
	return on ?? next ?? timed.at(-1) ?? services[0] ?? null;
}
