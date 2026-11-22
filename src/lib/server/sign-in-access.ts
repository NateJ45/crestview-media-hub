// Who this email is to the hub, from the data: Roster row, Setup C10, ADMIN_EMAILS and live
// grants (role_grants). Used when a sign-in email is asked for, when the account and the
// session are made (auth.ts), and again on every request (viewer.ts), so a grant taken away
// on /admin/people/roles ends access at the next request.
import { accessFor, type Access } from './access.js';
import { getMeta, personByEmail } from './db.js';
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
	const [meta, grants, grantName] = await Promise.all([
		getMeta(db),
		grantsFor(db, { rota: person?.rota ?? '', email: clean }),
		person ? Promise.resolve(null) : grantNameFor(db, clean)
	]);
	return accessFor({
		email: clean,
		person,
		coordinatorsText: meta?.setup?.coordinators,
		adminEmailsText: adminEmails,
		grants,
		grantName
	});
}
