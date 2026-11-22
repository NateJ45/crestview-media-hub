// Who is looking at this page: the Better Auth session, checked against the Roster again
// on every request (someone paused on the rota loses access straight away).
import type { Auth } from './auth.js';
import { isSharedSession, SHARED_SECONDS } from './auth.js';
import { getMeta, personByEmail } from './db.js';
import { isEligible, roleFor, type Role } from './access.js';

export interface SignedIn {
	user: { id: string; email: string; name: string };
	rota: string;
	role: Role;
	/** Signed in with "This is a shared computer": no passkey offer, Sign out kept in view. */
	shared: boolean;
}

export async function resolveViewer(
	auth: Auth,
	db: D1Database,
	headers: Headers,
	adminEmails: string | undefined
): Promise<SignedIn | null> {
	const session = await auth.api.getSession({ headers });
	if (!session) return null;
	const shared = isSharedSession(session.session);
	// A shared session never outlives 12 hours from sign-in, even if its row were extended.
	if (shared) {
		const age = Date.now() - new Date(session.session.createdAt).getTime();
		if (!(age <= SHARED_SECONDS * 1000)) return null;
	}
	const person = await personByEmail(db, session.user.email);
	if (!isEligible(person)) return null;
	const meta = await getMeta(db);
	return {
		user: { id: session.user.id, email: session.user.email, name: person!.rota },
		rota: person!.rota,
		role: roleFor(person!, meta?.setup?.coordinators, adminEmails),
		shared
	};
}
