// Read replication: where a request's D1 session starts, and the cookie that carries a person's
// bookmark (docs/PERFORMANCE.md "Read replication, 2026-12-11"). timing.ts routes the statements.
//
// - A signed-in request starts from the person's last bookmark, so they always read their own
//   writes, even when the next request lands on a replica. With no bookmark yet it starts at the
//   primary.
// - A signed-out request starts anywhere ('first-unconstrained'): public pages never need the
//   very latest write, and they never get a cookie (the edge cache keeps only cookie-free answers).

/** First-party, HttpOnly. Holds a D1 bookmark only: no person, no session id. */
export const BOOKMARK_COOKIE = 'cv_db';
/** A day: after that a signed-in request simply starts at the primary again. */
const MAX_AGE = 86_400;
/** D1 bookmarks are hex groups joined by dashes; anything else is ignored. */
const SHAPE = /^[0-9a-f]+(?:-[0-9a-f]+){1,7}$/i;

export function validBookmark(v: string | null | undefined): v is string {
	return !!v && v.length <= 200 && SHAPE.test(v);
}

/** The constraint `withSession` gets for this request. */
export function sessionStart(bookmark: string | null | undefined, signedIn: boolean): string {
	if (validBookmark(bookmark)) return bookmark;
	return signedIn ? 'first-primary' : 'first-unconstrained';
}

/**
 * The Set-Cookie value for the response, or null to leave the cookie alone. `signedIn` is whether
 * the request carries a sign-in cookie (auth-lazy.ts `hasAuthCookie`), not whether it resolved a
 * person: routes that answer before sign-in is read (CSP reports, Better Auth's own) must not drop
 * it. A signed-in response stores the session's bookmark when it is newer (bookmarks sort oldest to
 * newest, so a slower request in another tab never winds it back). A request with no sign-in
 * cookie that still carries one (after signing out) has it removed.
 */
export function bookmarkCookie(
	prior: string | null | undefined,
	now: string | null,
	signedIn: boolean
): string | null {
	const attrs = 'Path=/; HttpOnly; Secure; SameSite=Lax';
	if (!signedIn) return prior ? `${BOOKMARK_COOKIE}=; ${attrs}; Max-Age=0` : null;
	if (!validBookmark(now)) return null;
	if (validBookmark(prior) && prior >= now) return null;
	return `${BOOKMARK_COOKIE}=${now}; ${attrs}; Max-Age=${MAX_AGE}`;
}
