// The Creative desk's one list of what is coming (docs/CREATIVE-SPLIT-PLAN.md step 2, DESIGN.md
// "Creative leaders' desk"): each Sunday's Photo and Video, the shoots and the Creative events,
// in date order. Pure, so it is tested on its own. First names as the rota has them; never an AV
// job, a contact or an away date.
import type { Service } from '#lib/rota-types.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { slotTeam } from '#lib/rota-teams.js';
import { allSlots } from '#lib/slots.js';
import { scheduleWeek } from '#lib/schedule-link.js';

export type CalendarKind = 'sunday' | 'shoot' | 'event';

export interface CalendarItem {
	id: string;
	date: string;
	kind: CalendarKind;
	title: string;
	/** One plain line: who is on, or how many places are still open. */
	detail: string;
	/** Still wants someone: an open Photo or Video, a shoot or event short of people. Never red. */
	open: boolean;
	href: string;
}

interface ShootLike {
	id: string;
	date: string;
	start: string;
	title: string;
	place: string;
	needs: number;
	status: string;
	claims: readonly unknown[];
}

interface EventLike {
	id: string;
	date: string;
	start: string;
	title: string;
	roles: readonly { needs: number; places: readonly unknown[] }[];
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Sundays (Photo and Video), shoots and Creative events from `from` to `to`, soonest first. */
export function creativeCalendar(
	services: readonly Service[],
	shoots: readonly ShootLike[],
	events: readonly EventLike[],
	from: string,
	to: string
): CalendarItem[] {
	const inRange = (d: string) => d >= from && d <= to;
	const out: CalendarItem[] = [];
	const seen = new Set<string>();
	for (const s of services) {
		if (!inRange(s.date) || seen.has(s.date)) continue;
		const keys = allSlots(s.slots, s.date).filter(
			(k) => slotTeam(k) === 'creative' && s.slots[k] !== undefined
		);
		if (!keys.length) continue;
		seen.add(s.date);
		const parts = keys.map((k) => `${SLOT_INFO[k].job}: ${s.slots[k] || 'open'}`);
		out.push({
			id: `sunday:${s.id}`,
			date: s.date,
			kind: 'sunday',
			title: s.special ? 'Special service' : 'Sunday',
			detail: parts.join(', '),
			open: keys.some((k) => s.slots[k] === ''),
			href: scheduleWeek(s.date)
		});
	}
	for (const sh of shoots) {
		if (!inRange(sh.date) || sh.status === 'archived') continue;
		const left = Math.max(0, sh.needs - sh.claims.length);
		out.push({
			id: `shoot:${sh.id}`,
			date: sh.date,
			kind: 'shoot',
			title: sh.title,
			detail: [sh.start, sh.place, left ? `${plural(left, 'place')} open` : 'Covered']
				.filter(Boolean)
				.join(', '),
			open: left > 0,
			href: '/my/shoots'
		});
	}
	for (const e of events) {
		if (!inRange(e.date)) continue;
		const left = e.roles.reduce((n, r) => n + Math.max(0, r.needs - r.places.length), 0);
		out.push({
			id: `event:${e.id}`,
			date: e.date,
			kind: 'event',
			title: e.title,
			detail: [e.start, left ? `${plural(left, 'place')} open` : 'Covered']
				.filter(Boolean)
				.join(', '),
			open: left > 0,
			href: `/my/events?tab=manage&crew=${encodeURIComponent(e.id)}`
		});
	}
	const order: Record<CalendarKind, number> = { sunday: 0, shoot: 1, event: 2 };
	return out.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind]);
}
