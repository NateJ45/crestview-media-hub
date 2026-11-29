// Prerendered public pages cannot ask the server who is signed in, so hooks.server.ts
// keeps a readable cookie (no secret in it, just "1") while a session is good.
export const HINT_COOKIE = 'cv_team';

/** Where a "for the team" link goes: the team area when signed in, else sign in. */
export function teamHref(cookie: string): string {
	return cookie.split(/;\s*/).includes(`${HINT_COOKIE}=1`) ? '/my' : '/sign-in';
}
