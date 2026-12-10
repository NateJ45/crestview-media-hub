// The workspace the person is in, for pages both workspaces reach (2026-12-10, docs/DESIGN.md
// "Team workspaces"). Opening Chat, the Academy or All leader pages from Worship keeps the Worship
// frame; from the AV Team, the AV frame. The frame remembers the last page of its own that showed
// in this tab (memory only: never localStorage, a cookie or the service worker, gone on reload),
// and falls back to the stored workspace choice (`nav_team`) through `preferredSpace`.
// Nothing here reads the server or writes anything.
import { pageSpace, preferredSpace, type HomeSpace } from '#lib/lead-nav.js';
import type { AnyRole } from '#lib/capabilities.js';

let last = $state<HomeSpace | null>(null);
let lastWho = '';

/** The workspace the frame keeps for a shared page, from memory, else the stored choice. */
export function preferFor(data: {
	myRoles?: readonly AnyRole[] | null;
	navTeam?: string | null;
}): HomeSpace {
	const who = (data.myRoles ?? []).join(',');
	return preferredSpace(who === lastWho ? last : null, data.navTeam);
}

/**
 * Note the workspace of the page now on screen, when it belongs to one (a shared page notes
 * nothing). Called from the frame's effect after each page lands; a change of person (roles)
 * forgets what was noted.
 */
export function notePage(roles: readonly AnyRole[] | null | undefined, pathname: string): void {
	const s = pageSpace(roles, pathname);
	if (s !== 'team' && s !== 'worship') return;
	lastWho = (roles ?? []).join(',');
	last = s;
}
