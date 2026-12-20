// Which frame a leader page sits in (docs/DESIGN.md "The leaders' menu"). There is no separate Leaders
// workspace: a leader works in their own team's workspace, what looks after the hub is "Hub settings"
// with a way back, and someone with no workspace of their own (church staff, an editor off the rota)
// keeps the hub frame for every leader page. The menu itself is `leaderMenu` (main-nav.ts). Pure.
import { can, viewTeamsOf, type AnyRole, type LeaderTeam } from '#lib/capabilities.js';
import { adminGroupOf, currentLeadTeam, inAdmin, type AdminGroupKey } from '#lib/admin-nav.js';
import { inWorship, teamWorkspace, workspaceCurrent, worshipWorkspace } from '#lib/team.js';

/** Which frame the page sits in. */
export type FrameSpace = 'team' | 'worship' | 'hub';

/** The destinations that look after the whole hub, not one team (Reports and the people pages are a team's). */
export const HUB_GROUPS: readonly AdminGroupKey[] = ['content', 'setup'];

type Roles = readonly AnyRole[] | null | undefined;

/** Has a workspace of their own to lead from (Sundays or the Worship workspace). */
export function hasHomeSpace(roles: Roles): boolean {
	return can(roles ?? [], 'team.enter') || can(roles ?? [], 'worship.enter');
}

/** A Hub settings page (Content, Setup). */
export function isHubPage(pathname: string): boolean {
	return inAdmin(pathname) && HUB_GROUPS.includes(adminGroupOf(pathname));
}

/** A Creative leader off the rota: no Sundays and no Worship workspace, but a Creative frame. */
export function guestCreativeLead(roles: Roles): boolean {
	const r = roles ?? [];
	return r.includes('creative:lead') && !can(r, 'team.enter') && !can(r, 'worship.enter');
}

/** The two workspaces a person with Sundays and a worship role moves between. */
export type HomeSpace = 'team' | 'worship';

/**
 * A page only the team workspace lists (My Sundays, the rota, Gear...): an item of
 * `teamWorkspace` the Worship workspace does not also list. Shared places (Academy, Chat, the
 * team directory, For you, the guides, Help, My details, Settings) are not.
 */
export function teamOnlyPage(pathname: string): boolean {
	const path = pathname.replace(/\/+$/, '') || '/';
	if (path === '/my') return true;
	// For you is the bell in both frames' rails, so it is shared too.
	const shared = new Set([...worshipWorkspace.map((w) => w.href), '/my/for-you']);
	return teamWorkspace.some(
		(i) => i.href !== '/my' && !i.foot && !shared.has(i.href) && workspaceCurrent(path, i.href)
	);
}

/**
 * The workspace a page belongs to by itself, or null for a page reachable from both the team and
 * the Worship workspace (2026-12-10, DESIGN.md "Team workspaces"): such a page never moves the
 * person to another workspace, the frame keeps the one they are in (`frameSpace`'s `prefer`).
 */
export function pageSpace(roles: Roles, pathname: string): FrameSpace | null {
	const r = roles ?? [];
	const team = can(r, 'team.enter');
	const worship = can(r, 'worship.enter');
	if (inAdmin(pathname)) {
		// A Creative leader off the rota leads from their own (off-rota) Creative frame, like a
		// leader on the rota does (flow audit 2026-12-11, Creative 5): never the hub frame.
		if (!isHubPage(pathname) && guestCreativeLead(r)) return 'team';
		if (isHubPage(pathname) || (!team && !worship)) return 'hub';
		if (!team) return 'worship';
		if (!worship) return 'team';
		// Hub settings' own list is linked from both workspaces' sidebars.
		return pathname.replace(/\/+$/, '') === '/admin/all' ? null : 'team';
	}
	if (inWorship(pathname) || (worship && !team)) return 'worship';
	if (!worship) return 'team';
	return teamOnlyPage(pathname) ? 'team' : null;
}

/**
 * The frame a page is drawn in. A leader page that runs a team sits in the team's own workspace;
 * a Hub settings page, and every leader page for someone with no workspace of their own, sit in
 * the hub frame. A page both workspaces reach (Chat, the Academy, Hub settings...) stays in
 * the workspace the person is in (`prefer`, from `preferredSpace`), never its "home" team.
 */
export function frameSpace(roles: Roles, pathname: string, prefer?: HomeSpace | null): FrameSpace {
	return pageSpace(roles, pathname) ?? (prefer === 'worship' ? 'worship' : 'team');
}

/**
 * The workspace the person is in: the last one a page of its own showed in this tab (memory only,
 * `frame-space.svelte.ts`), else the stored workspace choice (`nav_team`, which holds `worship`
 * after a switch to Worship), else the team workspace.
 */
export function preferredSpace(
	last: HomeSpace | null | undefined,
	stored: string | null | undefined
): HomeSpace {
	return last ?? (stored === 'worship' ? 'worship' : 'team');
}

/** May switch between the team workspace and Worship (the switcher stores the choice). */
export function hasWorshipChoice(roles: Roles): boolean {
	return can(roles ?? [], 'team.enter') && can(roles ?? [], 'worship.enter');
}

/**
 * The team a leader page is for: the page's own team when it belongs to one, else the team
 * workspace the person stands in (or stored), when they lead it; else the first team they lead.
 */
export function leadTeamFor(
	roles: Roles,
	pathname: string,
	team: string | null | undefined
): LeaderTeam | undefined {
	const led = viewTeamsOf(roles);
	return currentLeadTeam(pathname, led, team);
}
