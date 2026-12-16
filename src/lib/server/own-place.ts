// Who a person off the three rotas is on the Roster (docs/TEAMS-AS-DATA-AUDIT.md "Seating someone on
// no rota"). Someone in a team added in the hub who is on none of the AV, Creative or band rotas
// signs in with the base role `guest`, and a guest's shown name is only what an admin may have
// typed: it can equal somebody else's. So their own places are never read or answered by that name,
// only by the Roster row that carries the address they signed in with.
import { can, type AnyRole } from '#lib/capabilities.js';
import { hasPlacesHome } from '#lib/landing.js';
import { isGuestKey } from '#lib/worship-access.js';
import { hubPersonByEmail } from './av-access.js';
import { personByEmail } from './db.js';
import { requireRole } from './guards.js';
import { personKey } from './person-key.js';
import { isPartId } from './team-part.js';

const GUEST = 'guest:';

/** The rota name behind a `personKey`: itself on a rota; for a guest, their own Roster row's or ''. */
export async function rosterName(db: D1Database, key: string): Promise<string> {
	if (!isGuestKey(key)) return key;
	const user = await db
		.prepare(`SELECT email FROM "user" WHERE id = ?`)
		.bind(key.slice(GUEST.length))
		.first<{ email: string }>();
	const email = user?.email?.trim();
	if (!email) return '';
	return (await hubPersonByEmail(db, email, await personByEmail(db, email)))?.rota ?? '';
}

/**
 * Whose places of a hub team a notice may be about: a rota person's own, or the Roster row of someone
 * on no rota whose home shows them. '' for everyone else.
 */
export async function placeHolder(
	db: D1Database,
	v: { rota: string; key?: string; roles: readonly AnyRole[] }
): Promise<string> {
	if (can(v.roles, 'team.enter')) return v.rota;
	if (!v.key || !isGuestKey(v.key)) return '';
	if (!hasPlacesHome(v.roles) || !can(v.roles, 'service.read')) return '';
	return rosterName(db, v.key);
}

/**
 * Who is answering for this date, for the actions that take a person's own answer. A place on a team
 * added in the hub may be answered by someone on no rota; everything else needs a rota, as before.
 */
export async function answerer(
	db: D1Database,
	locals: App.Locals,
	url: URL,
	id: string
): Promise<string> {
	if (
		locals.role === 'guest' &&
		isPartId(id) &&
		hasPlacesHome(locals.roles) &&
		can(locals.roles, 'service.read')
	)
		return rosterName(db, personKey(locals));
	return requireRole(locals, 'volunteer', url).rota ?? '';
}
