// A person's own band seats as rows for the cross-team Sundays list (flow audit package 5): the
// landing page's "Your next Sundays" and For you's Coming up put them beside the AV and Creative
// Sundays (coming-up.ts teamSundays). Dark while the band rota is off or the person may not read
// it. The key is the person's band key (personKey: the rota name, or guest:<id> off the Roster),
// never a display name.
import { can, type AnyRole } from '#lib/capabilities.js';
import type { BandSeatIn, SundayTeam } from '#lib/coming-up.js';
import { addDays } from './db.js';
import { bandOn, listPositions } from './band-rota.js';
import { mySundays } from './band-member.js';
import { getHubSettings } from './hub-settings.js';
import { env } from 'cloudflare:workers';

/** Where each team's Sunday row opens. */
export const SUNDAY_HREF: Record<SundayTeam, string> = {
	av: '/my',
	creative: '/my',
	worship: '/worship-team/band'
};

/** The person's band seats from today for `days` days, or [] when there is no band rota for them. */
export async function myBandSeats(
	v: { roles: readonly AnyRole[]; key: string; rota: string; today: string },
	days = 55,
	db: D1Database = env.DB
): Promise<BandSeatIn[]> {
	const key = v.key || v.rota;
	if (!key || !can(v.roles, 'band.read')) return [];
	if (!bandOn(await getHubSettings(db))) return [];
	const [seats, positions] = await Promise.all([
		mySundays(db, key, v.today, addDays(v.today, days)),
		listPositions(db)
	]);
	const names = new Map(positions.map((p) => [p.id, p.name]));
	return seats.map((s) => ({
		date: s.date,
		serviceKey: s.serviceKey,
		name: s.name,
		position: names.get(s.positionId) ?? s.positionId,
		confirmed: s.confirmed,
		declined: s.declined
	}));
}
