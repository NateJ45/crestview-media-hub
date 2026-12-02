// Who this email is to the hub, from the data: Roster row, Setup C10, ADMIN_EMAILS and live
// grants (role_grants). Used when a sign-in email is asked for, when the account and the
// session are made (auth.ts), and again on every request (viewer.ts), so a grant taken away
// on /admin/people/roles ends access at the next request.
import { accessFor, type Access } from './access.js';
import { getMeta, personByEmail, todayIso } from './db.js';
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
	const [meta, grants, grantName, team] = await Promise.all([
		getMeta(db),
		grantsFor(db, who),
		person
			? Promise.resolve(null)
			: grantNameFor(db, clean).then((n) => n ?? teamNameFor(db, clean)),
		teamInputsFor(db, who, today)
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
		youthOn
	});
}
