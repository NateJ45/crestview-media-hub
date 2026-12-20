// The next Sunday, small enough to keep on a phone for no signal (/my/next-sunday,
// docs/REFERENCE.md "Next Sunday offline"). Cut down from `rotaDay` (full-rota.ts), so it can
// never show more than the full rota does, with first names only, plus times and rooms.
import { rotaDay } from '#lib/full-rota.js';
import type { CreativeSlotKey, Service, Setup } from '#lib/rota-types.js';
import { isCreativeSlot, NOT_NEEDED } from '#lib/rota-types.js';
import { serviceMinutes } from '#lib/service-status.js';
import { jobRoom } from '#lib/catalog.js';
import { servicesOn, specialRoom } from '#lib/slots.js';
import { serviceTime } from '#lib/team.js';

export interface NextJob {
	job: string;
	tone: string;
	/** First name ("Sam B." where two share it), '' = still needed. */
	name: string;
	mine: boolean;
}

export interface NextGroup {
	/** A service's id ("Traditional"...) or 'Both services'. */
	service: string;
	time: string | null;
	room: string;
	jobs: NextJob[];
}

export interface NextDay {
	id: string;
	date: string;
	special: boolean;
	note: string;
	groups: NextGroup[];
	standby: string;
	learning: string;
}

/** The days to keep: the next usual Sunday, and any special service before it. */
export function nextRows(services: readonly Service[]): Service[] {
	const sunday = services.find((s) => !s.special)?.date;
	return sunday ? services.filter((s) => s.date <= sunday) : [...services].slice(0, 2);
}

/** First names, with a last initial only where two people on these days share one. */
export function firstNames(names: readonly string[]): (name: string) => string {
	const first = (n: string) => n.split(/\s+/)[0] ?? '';
	const full = [...new Set(names.map((n) => n.trim()).filter((n) => n && n !== NOT_NEEDED))];
	return (name) => {
		const n = name.trim();
		if (!n || n === NOT_NEEDED) return '';
		const last = n.split(/\s+/).slice(1).at(-1);
		const shared = full.some((o) => o !== n && first(o) === first(n));
		return shared && last ? `${first(n)} ${last[0]}.` : first(n);
	};
}

export function nextSunday(
	services: readonly Service[],
	me: string,
	setup: Setup | null,
	creative: readonly CreativeSlotKey[] = []
): NextDay[] {
	const rows = nextRows(services);
	const days = rows.map((s) => rotaDay(s, me, creative));
	const short = firstNames(
		days.flatMap((d) => [...d.jobs.map((j) => j.name), d.standby, d.learning])
	);
	return days.map((d, i) => {
		const groups = [...servicesOn(rows[i].slots, d.date), 'Both services']
			.map((service): NextGroup => {
				const whole = service === 'Both services';
				return {
					service,
					time: whole ? null : serviceTime(setup, service, d.date, d.special),
					room: d.special ? specialRoom(rows[i]) : jobRoom(service, d),
					jobs: d.jobs
						.filter(
							(j) =>
								j.service === service &&
								j.name !== NOT_NEEDED &&
								// An empty Photo or Video is nobody doing it; any other empty seat is needed.
								!(whole && !j.name && isCreativeSlot(j.key))
						)
						.map((j) => ({ job: j.job, tone: j.tone, name: short(j.name), mine: j.mine }))
				};
			})
			.filter((g) => g.jobs.length)
			// Earliest first (the order swaps on Setup's swap date); untimed groups last.
			.sort((a, b) =>
				a.time && b.time
					? serviceMinutes(a.time) - serviceMinutes(b.time)
					: a.time
						? -1
						: b.time
							? 1
							: 0
			);
		return {
			id: d.id,
			date: d.date,
			special: d.special,
			note: d.note,
			groups,
			standby: short(d.standby),
			learning: short(d.learning)
		};
	});
}
