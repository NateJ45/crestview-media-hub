// Who this email is to the hub, from the data: Roster row, Setup C10, ADMIN_EMAILS and live
// grants (role_grants). Used when a sign-in email is asked for, when the account and the
// session are made (auth.ts), and again on every request (viewer.ts), so a grant taken away
// on /admin/people/roles ends access at the next request.
import { accessFor, type Access } from './access.js';
import { hubPersonByEmail, hubPersonByRota, leadersText, listLeaders } from './av-access.js';
import { personByEmail, personByRota, todayIso } from './db.js';
import { childLinkId, childrenOf, isChildAddress, liveLinkOf } from './guardians.js';
import { youthAccountOn } from './hub-settings.js';
import { teamInputsFor, teamNameFor } from './team-members.js';
import { isYouthGrantRole } from '#lib/capabilities.js';
import { grantNameFor, grantsFor } from './role-grants.js';

export async function accessByEmail(
	db: D1Database,
	email: string | null | undefined,
	adminEmails: string | undefined
): Promise<Access | null> {
	const clean = (email ?? '').trim().toLowerCase();
	if (!clean) return null;
	// A linked child's own sign-in identity (docs/REFERENCE.md "Signing in through a guardian"): the
	// synthetic address of one LIVE link is the child's own access, not acting and not the
	// guardian's. An ended link, a decoy or a child off the rota is no access at the next request.
	if (isChildAddress(clean)) {
		const id = childLinkId(clean);
		const link = id === null ? null : await liveLinkOf(db, id);
		return link ? accessForChild(db, link.child, adminEmails) : null;
	}
	// The Roster row and Setup C10 come from the hub (av_people, av_leaders: av-access.ts); the
	// mirror row only adds Roster S (the Creative rota).
	const person = await hubPersonByEmail(db, clean, await personByEmail(db, clean));
	// Off the Roster, grants match by email only, so a name never borrows a Roster person's grant.
	// Team rows match the same way; the derived AV and Creative inputs are for Roster people.
	const who = { rota: person?.rota ?? '', email: clean };
	const today = todayIso();
	const [c10, grants, grantName, team, children] = await Promise.all([
		listLeaders(db).then(leadersText),
		grantsFor(db, who),
		person
			? Promise.resolve(null)
			: grantNameFor(db, clean).then((n) => n ?? teamNameFor(db, clean)),
		teamInputsFor(db, who, today),
		// Live linked children (docs/GUARDIANS-PLAN.md): a team guardian by rota name, anyone by address.
		childrenOf(db, { rota: person?.rota, email: clean })
	]);
	// Only look up the youth switch for someone who holds a youth role at all.
	const youthOn =
		(team.stored.some((r) => r.team === 'youth') || grants.some(isYouthGrantRole)) &&
		(await youthAccountOn(db));
	return accessFor({
		email: clean,
		person,
		coordinatorsText: c10,
		adminEmailsText: adminEmails,
		grants,
		grantName,
		teamRows: team.stored,
		teamTraining: team.training,
		teamServices: team.services,
		today,
		youthOn,
		children
	});
}

/**
 * The reads `accessByEmail` is about to make, all started at once for someone this Worker has seen
 * before. It decides nothing and its answers go nowhere: the real check makes the very same reads
 * a moment later in the same request, and finds them already on their way (timing.ts shares them).
 * A wrong or outdated guess only costs the reads it made.
 */
export function earlyAccess(db: D1Database, guess: { email: string; rota: string }): void {
	const email = guess.email.trim().toLowerCase();
	if (!email || isChildAddress(email)) return;
	const who = { rota: guess.rota, email };
	void Promise.allSettled([
		hubPersonByEmail(db, email, null),
		personByEmail(db, email),
		listLeaders(db),
		grantsFor(db, who),
		teamInputsFor(db, who, todayIso()),
		childrenOf(db, who)
	]);
}

/**
 * A linked child's access, computed from their own Roster row as if they had signed in (a guardian
 * looking at their hub, viewer.ts). Null when the row is gone or the child is no longer on a rota,
 * and the caller then drops the switch. Never admin, never a Setup C10 leader, no grants.
 */
export async function accessForChild(
	db: D1Database,
	childRota: string,
	adminEmails: string | undefined
): Promise<Access | null> {
	const person = await hubPersonByRota(db, childRota, await personByRota(db, childRota));
	if (!person) return null;
	const today = todayIso();
	const team = await teamInputsFor(db, { rota: person.rota, email: '' }, today);
	const youthOn = team.stored.some((r) => r.team === 'youth') && (await youthAccountOn(db));
	return accessFor({
		email: '',
		person,
		// Setup C10 never applies through a guardian (accessFor's viaGuardian).
		coordinatorsText: '',
		adminEmailsText: adminEmails,
		grants: [],
		teamRows: team.stored,
		teamTraining: team.training,
		teamServices: team.services,
		today,
		youthOn,
		viaGuardian: true
	});
}
