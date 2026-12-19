// The "Next shoots" block on My Schedule (src/lib/home/next-shoots.ts): for everyone on the Creative
// team who may read shoots (not AV-only people, not a pastor), the next three to come. Read only, one
// shoot list (the same read the page's own shoots use, shared inside the request). `canPost` is for
// a Creative leader with `shoots.manage`, who then gets the block even with no shoot to show.
import { can, mayLead, type AnyRole } from '#lib/capabilities.js';
import { pickNextShoots, type NextShoots } from '#lib/home/next-shoots.js';
import { listShoots } from './shoots.js';

/** On the Creative team: a member, or a lead of it (an admin leads every team). */
export const onCreative = (roles: readonly AnyRole[]): boolean =>
	roles.includes('creative:member') || mayLead(roles, 'creative');

export async function homeNextShoots(
	db: D1Database,
	person: string,
	roles: readonly AnyRole[],
	today: string,
	acting = false
): Promise<NextShoots | null> {
	if (acting || !can(roles, 'shoots.read') || !onCreative(roles)) return null;
	const items = pickNextShoots(await listShoots(db), person, today);
	return { items, canPost: can(roles, 'shoots.manage') && mayLead(roles, 'creative') };
}
