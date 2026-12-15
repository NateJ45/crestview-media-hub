// What the Worship workspace (/worship-team) may show of the AV side: this Sunday's services (time,
// room, who is on each booth job by FIRST NAME only) and the order of service. Built from the
// same helpers as the team's This Sunday and order pages, then cut down: no surnames, no
// standby, learning or away lists, no confirmations, and nothing about the person looking
// (they are not on the rota as far as these pages are concerned). Never contact details, the
// Roster, enquiries or health.
import { SLOT_INFO } from '#lib/admin-info.js';
import type { SlotKey } from '#lib/rota-types.js';
import type { JobTone } from '#lib/team.js';
import { loadOrder, type OrderPageData } from './team-order.js';
import { loadThisSunday, type TeamMember } from './team-sundays.js';

/** A "rota name" that matches nobody, so no row is ever marked as the viewer's own. */
const NOBODY = '\u0000worship';

/** "Sam K" -> "Sam". An empty name stays empty. */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

export interface WorshipMember {
	/** The seat: unique within a service. */
	slot: SlotKey;
	/** First name; '' when the job is still needed. */
	first: string;
	/** The job's name as the rota says it, numbered past the first seat ("Sound 2"). */
	job: string;
	tone: JobTone;
	needed: boolean;
}

export interface WorshipService {
	title: string;
	kind: 'svcC' | 'svcT';
	time: string | null;
	room: string;
	members: WorshipMember[];
}

export interface WorshipSunday {
	date: string | null;
	services: WorshipService[];
}

const toMember = (m: TeamMember): WorshipMember => ({
	slot: m.slot,
	first: m.needed ? '' : firstName(m.name),
	job: SLOT_INFO[m.slot].job,
	tone: m.tone,
	needed: m.needed
});

/** The next service day for both services, first names only. */
export async function loadWorshipSunday(db: D1Database, today: string): Promise<WorshipSunday> {
	const t = await loadThisSunday(db, NOBODY, today);
	return {
		date: t.date,
		services: t.rows.flatMap((r) =>
			r.groups.map((g) => ({
				title: g.title,
				kind: g.kind,
				time: g.time,
				room: g.room,
				members: g.members.map(toMember)
			}))
		)
	};
}

/** The order page's data with every name cut to a first name and nothing marked as yours. */
export async function loadWorshipOrder(db: D1Database, today: string): Promise<OrderPageData> {
	const o = await loadOrder(db, NOBODY, today);
	const clean = (team: TeamMember[] | null): TeamMember[] | null =>
		team &&
		team.map((m) => ({
			...m,
			name: m.needed ? '' : firstName(m.name),
			you: false,
			confirmed: false
		}));
	return {
		...o,
		teams: { Traditional: clean(o.teams.Traditional), Contemporary: clean(o.teams.Contemporary) },
		served: [],
		mine: []
	};
}
