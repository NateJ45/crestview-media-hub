// Prerendered public pages cannot ask the server who is signed in, so hooks.server.ts
// keeps a readable cookie (no secret in it, just "1") while a session is good.
export const HINT_COOKIE = 'cv_team';

/** Where the "For the team" links go: the team area when signed in, else the public page. */
export function teamHref(cookie: string): string {
	return cookie.split(/;\s*/).includes(`${HINT_COOKIE}=1`) ? '/my' : '/team';
}
