// Who is looking at this page: the Better Auth session, checked against the data again on
// every request (accessFor): someone paused on the rota, or whose grant is taken away on
// /admin/people/roles, loses access straight away.
import type { Auth } from './auth.js';
import { isSharedSession, SHARED_SECONDS } from './auth.js';
import type { AnyRole, Role } from './access.js';
import { accessByEmail } from './sign-in-access.js';

export interface SignedIn {
	user: { id: string; email: string; name: string };
	/** Roster name, or the name given on the Roles screen for someone off the rota. */
	rota: string;
	role: Role;
	/** role plus roles granted on /admin/people/roles (grants never take one away). */
	roles: AnyRole[];
	/** On the Roster with status On rota (has Sundays). */
	onRota: boolean;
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
	const who = await accessByEmail(db, session.user.email, adminEmails);
	if (!who) return null;
	return {
		user: { id: session.user.id, email: session.user.email, name: who.name },
		rota: who.name,
		role: who.role,
		roles: who.roles,
		onRota: who.onRota,
		shared
	};
}
