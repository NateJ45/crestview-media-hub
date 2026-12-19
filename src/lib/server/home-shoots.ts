// The shoots a Creative person has a spot on, for the card of each date on My Schedule
// (docs/REFERENCE.md "Home"). Their own claims only, keyed by `personKey`; none without
// `shoots.read`, so a guardian looking at a child's hub gets none either. Read only.
import { can, type AnyRole } from '#lib/capabilities.js';
import type { HomeShoot } from '#lib/home/my-home.js';
import { withAmPm } from '#lib/team.js';
import { myUpcomingShoots } from './shoots.js';

export async function homeShoots(
	db: D1Database,
	person: string,
	roles: readonly AnyRole[],
	today: string
): Promise<HomeShoot[]> {
	if (!person || !can(roles, 'shoots.read')) return [];
	return (await myUpcomingShoots(db, person, today)).map((s) => ({
		id: s.id,
		date: s.date,
		title: s.title,
		sub: [s.start ? withAmPm(s.start) : '', s.place].filter(Boolean).join(', ')
	}));
}
