// Who this email is to the hub, from the data: Roster row, Setup C10, ADMIN_EMAILS and live
// grants (role_grants). Used when a sign-in email is asked for, when the account and the
// session are made (auth.ts), and again on every request (viewer.ts), so a grant taken away
// on /admin/people/roles ends access at the next request.
import { accessFor, type Access } from './access.js';
import { getMeta, personByEmail, personByRota, todayIso } from './db.js';
import { childrenOf } from './guardians.js';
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
	const person = await personByEmail(db, clean);
	// Off the Roster, grants match by email only, so a name never borrows a Roster person's grant.
	// Team rows match the same way; the derived AV and Creative inputs are for Roster people.
	const who = { rota: person?.rota ?? '', email: clean };
	const today = todayIso();
	const [meta, grants, grantName, team, children] = await Promise.all([
		getMeta(db),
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
		coordinatorsText: meta?.setup?.coordinators,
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
 * A linked child's access, computed from their own Roster row as if they had signed in (a guardian
 * looking at their hub, viewer.ts). Null when the row is gone or the child is no longer on a rota,
 * and the caller then drops the switch. Never admin, never a Setup C10 leader, no grants.
 */
export async function accessForChild(
	db: D1Database,
	childRota: string,
	adminEmails: string | undefined
): Promise<Access | null> {
	const person = await personByRota(db, childRota);
	if (!person) return null;
	const today = todayIso();
	const [meta, team] = await Promise.all([
		getMeta(db),
		teamInputsFor(db, { rota: person.rota, email: '' }, today)
	]);
	const youthOn = team.stored.some((r) => r.team === 'youth') && (await youthAccountOn(db));
	return accessFor({
		email: '',
		person,
		coordinatorsText: meta?.setup?.coordinators,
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
