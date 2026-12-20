// Who is looking at this page: the Better Auth session, checked against the data again on
// every request (accessFor): someone paused on the rota, or whose grant is taken away on
// /admin/people/roles, loses access straight away.
//
// A guardian can look at a linked child's hub (docs/GUARDIANS-PLAN.md). While they do, `rota`,
// `role`, `roles` and `onRota` are the CHILD's (computed from the child's own Roster row by
// accessForChild, as if the child had signed in), `roles` also carries the `acting` marker that
// trims every capability to ACTING_ALLOWED, and `actor` names the guardian for the audit log. The
// choice is the session's `acting_for`, read from the row on every request, and is dropped the
// moment the link is ended.
import type { Auth } from './auth.js';
import { isSharedSession, SHARED_SECONDS } from './shared-session.js';
import { ACTING_ROLE, type AnyRole, type Role } from './access.js';
import { accessByEmail, accessForChild, earlyAccess } from './sign-in-access.js';
import { actingFor } from './guardians.js';
import { actorKey } from './actor.js';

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
	/** The guardian who is looking at a child's hub, or null (their own hub). `key` is for audit. */
	actor: { key: string; name: string } | null;
	/** The guardian's live linked children (rota names): the switcher. [] for anyone else. */
	children: string[];
	/** Signed in only as a guardian: there is no hub of their own to go back to. */
	guardianOnly: boolean;
}

/**
 * Who each sign-in turned out to be last time, in this Worker's memory: only what `earlyAccess`
 * needs to start its reads beside the session check instead of after it. Never an answer: the
 * session and the access are read and decided on every request, whatever is remembered here.
 */
const seen = new Map<string, { email: string; rota: string }>();
const MAX_SEEN = 200;
const tokenOf = (headers: Headers) =>
	/(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/.exec(
		headers.get('cookie') ?? ''
	)?.[1];

/** Starts the access reads for this sign-in, when this Worker has seen it before. */
export function expectViewer(db: D1Database, headers: Headers): void {
	const token = tokenOf(headers);
	const guess = token ? seen.get(token) : undefined;
	if (guess) earlyAccess(db, guess);
}

function remember(headers: Headers, email: string, rota: string): void {
	const token = tokenOf(headers);
	if (!token) return;
	seen.delete(token);
	seen.set(token, { email, rota });
	while (seen.size > MAX_SEEN) seen.delete(seen.keys().next().value as string);
}

/** The session check on its own, so it can start beside the other first reads. */
export const sessionOf = (auth: Auth, headers: Headers) => auth.api.getSession({ headers });

export async function resolveViewer(
	auth: Auth,
	db: D1Database,
	headers: Headers,
	adminEmails: string | undefined,
	asked: ReturnType<typeof sessionOf> = sessionOf(auth, headers)
): Promise<SignedIn | null> {
	const session = await asked;
	if (!session) {
		seen.delete(tokenOf(headers) ?? '');
		return null;
	}
	const shared = isSharedSession(session.session);
	// A shared session never outlives 12 hours from sign-in, even if its row were extended.
	if (shared) {
		const age = Date.now() - new Date(session.session.createdAt).getTime();
		if (!(age <= SHARED_SECONDS * 1000)) return null;
	}
	const who = await accessByEmail(db, session.user.email, adminEmails);
	if (!who) {
		seen.delete(tokenOf(headers) ?? '');
		return null;
	}
	remember(headers, session.user.email, who.onRota ? who.name : '');
	const children = who.children ?? [];
	const own: SignedIn = {
		user: { id: session.user.id, email: session.user.email, name: who.name },
		rota: who.name,
		role: who.role,
		roles: who.roles,
		onRota: who.onRota,
		shared,
		actor: null,
		children,
		guardianOnly: !!who.guardianOnly
	};
	if (!children.length) return who.guardianOnly ? null : own;

	// Looking at a child: the session's choice, which must still be one of their live children. A
	// guardian-only sign-in has no hub of their own, so it always looks at one (the first).
	let child: string | null = null;
	const chosen = await actingFor(db, session.session.id);
	if (chosen) child = children.find((c) => c.toLowerCase() === chosen.toLowerCase()) ?? null;
	let theirs = child ? await accessForChild(db, child, adminEmails) : null;
	// A guardian-only sign-in with no usable choice looks at the first child who has a hub: a child
	// on no rota yet is greyed in the switch, never the reason a parent cannot get in at all
	// (package 6 of the flow audit).
	if (!theirs && who.guardianOnly) {
		for (const c of children) {
			if (c === child) continue;
			theirs = await accessForChild(db, c, adminEmails);
			if (theirs) break;
		}
	}
	if (!child && !theirs) return own;
	if (!theirs) {
		// The child is off the Roster or off every rota: nothing to look at.
		return who.guardianOnly ? null : own;
	}
	const guardianRota = who.guardianOnly ? '' : who.name;
	return {
		// The address is blank while acting: the child has none, and the guardian's must never match
		// the guardian's own team rows when a page looks them up by `locals.user.email`.
		user: { id: session.user.id, email: '', name: theirs.name },
		rota: theirs.name,
		role: theirs.role,
		roles: [...theirs.roles, ACTING_ROLE],
		onRota: theirs.onRota,
		shared,
		actor: {
			key: actorKey({ rota: guardianRota, userId: session.user.id }) ?? '',
			name: who.name
		},
		children,
		guardianOnly: !!who.guardianOnly
	};
}
