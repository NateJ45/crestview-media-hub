// The booth TV (`/booth`, docs/REFERENCE.md "Booth TV", DESIGN.md "Booth TV"): the pure part. A wall
// screen in the booth, signed in, that shows the run of service, the church clock, who is on
// by first name and job, and the booth lamps. This file cuts the day's team down to what a TV
// in a room may show: first names and jobs only, never contacts, away dates, confirmations,
// standby, learning or "you". Tested in booth-tv.spec.ts.
import { serviceName } from './catalog.js';
import { firstName } from '#lib/recap.js';
import { timeIn } from '#lib/special-services.js';
import { specialName } from '#lib/service-words.js';
import type { DayService } from '#lib/day-services.js';
import { numbered, type ServiceOrder } from '#lib/content/order.js';
import type { JobTone } from '#lib/team.js';

/** The part of This Sunday's team data (`loadThisSunday`) the TV reads. */
interface TeamDay {
	date: string | null;
	rows: {
		special?: boolean;
		note?: string;
		groups: {
			title: string;
			time: string | null;
			room: string;
			members: { name: string; role: string; tone: JobTone; needed: boolean }[];
		}[];
	}[];
}

export interface TvCrewMember {
	/** "Sound", "Camera"... */
	role: string;
	tone: JobTone;
	/** First name; '' while the job is still needed. */
	first: string;
	/** Has tapped "I'm here"; left out when arrivals are not being counted today. */
	here?: boolean;
}

export interface TvService {
	/** "Contemporary", "Traditional", or a special service's note. */
	title: string;
	time: string | null;
	room: string;
	crew: TvCrewMember[];
}

export interface TvCrew {
	/** The service day shown (today, or the next one once today is packed down). */
	date: string | null;
	services: TvService[];
}

/** The day's team as the TV shows it: first names and jobs, nothing else. */
export function tvCrew(team: TeamDay, arrived?: ReadonlySet<string> | null): TvCrew {
	// A special service is one service, though its seats can sit in two of the rota's groups.
	const groups = (row: TeamDay['rows'][number]) =>
		row.special && row.groups.length > 1
			? [{ ...row.groups[0], members: row.groups.flatMap((g) => g.members) }]
			: row.groups;
	const services = team.rows.flatMap((row) =>
		groups(row).map((g) => ({
			// A special service is named by its own note, never as one of the usual two.
			title: row.special ? specialName(row.note ?? '') : serviceName(g.title),
			time: row.special ? timeIn(row.note ?? '') || g.time : g.time,
			room: g.room,
			crew: g.members.map((m) => ({
				role: m.role,
				tone: m.tone,
				first: m.needed ? '' : firstName(m.name),
				...(arrived && !m.needed ? { here: arrived.has(m.name) } : {})
			}))
		}))
	);
	return { date: team.date, services };
}

/** One service's order as the screen lists it; `items` null = a special service with none. */
export interface TvOrder extends DayService {
	items: { n: number; title: string; section: string }[] | null;
}

/**
 * The day's orders, while there is no run of service to follow: each service's as the service page
 * shows it (`orderViews`). A special service shows its own or nothing, so two on one date are never
 * mixed up.
 */
export function tvOrders(
	services: DayService[],
	views: readonly { key: string; order: ServiceOrder | null }[]
): TvOrder[] {
	return services.map((s) => {
		const order = views.find((v) => v.key === s.key)?.order;
		return {
			...s,
			items: order
				? numbered(order).map((i) => ({ n: i.n, title: i.title, section: i.section }))
				: null
		};
	});
}

/** "Sunday, December 6" for the header, from an ISO date (no time zone shift). */
export function tvDate(iso: string | null): string {
	if (!iso) return '';
	const [y, m, d] = iso.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/** How often the TV reloads the crew and lamps while nothing is live (the run polls itself). */
export const TV_REFRESH_MS = 5 * 60_000;

/** How often it reloads on the day, so someone's "I'm here" shows soon. */
export const TV_ARRIVALS_MS = 30_000;
