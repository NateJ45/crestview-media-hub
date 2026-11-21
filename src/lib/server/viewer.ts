// Who is looking at this page: the Better Auth session, checked against the Roster again
// on every request (someone paused on the rota loses access straight away).
import type { Auth } from './auth.js';
import { getMeta, personByEmail } from './db.js';
import { isEligible, roleFor, type Role } from './access.js';

export interface SignedIn {
	user: { id: string; email: string; name: string };
	rota: string;
	role: Role;
}

export async function resolveViewer(
	auth: Auth,
	db: D1Database,
	headers: Headers,
	adminEmails: string | undefined
): Promise<SignedIn | null> {
	const session = await auth.api.getSession({ headers });
	if (!session) return null;
	const person = await personByEmail(db, session.user.email);
	if (!isEligible(person)) return null;
	const meta = await getMeta(db);
	return {
		user: { id: session.user.id, email: session.user.email, name: person!.rota },
		rota: person!.rota,
		role: roleFor(person!, meta?.setup?.coordinators, adminEmails)
	};
}
