// Leading inside the team (Nathan, 2026-12-09; docs/DESIGN.md "Lead group and Hub settings").
// There is no separate Leaders workspace any more. A leader works in their own team's workspace
// (AV Team, Creative, Worship) and gets one more headed group there, "Lead": the leader
// destinations that run that team (Needs you, Plan Sundays, People, Training). What looks after
// the whole hub (Content, Setup) is "Hub settings", one link at the sidebar foot and in
// More, which opens its own small frame with a way back. Someone with no team workspace (church
// staff, an editor off the rota) keeps one leaders' frame of everything they may open.
// Pure: the sidebar and the phone bar both ask these functions, never their own rules.
import { can, viewTeamsOf, type AnyRole, type LeaderTeam } from '#lib/capabilities.js';
import {
	adminGroupOf,
	adminGroupsFor,
	currentLeadTeam,
	inAdmin,
	isWorshipLeadPage,
	type AdminFlags,
	type AdminGroup,
	type AdminGroupKey
} from '#lib/admin-nav.js';
import { SCHEDULE_DESK } from '#lib/schedule-link.js';
import {
	inWorship,
	leadsTraining,
	TEAM_TRAINING,
	teamWorkspace,
	workspaceCurrent,
	worshipWorkspace
} from '#lib/team.js';

/** Which frame the page sits in. */
export type FrameSpace = 'team' | 'worship' | 'hub';

/** The destinations that look after the whole hub: Hub settings. */
// Insights (rota health, the report, the stream) is about the team, so it is led from Lead as
// "Team health" (Nathan, 2026-12-09); Hub settings keeps what looks after the hub itself.
export const HUB_GROUPS: readonly AdminGroupKey[] = ['content', 'setup'];

/** The words a run destination wears in the Lead group, so it never repeats a team area's name. */
export const LEAD_LABELS: Partial<Record<AdminGroupKey, string>> = {
	today: 'Needs you',
	schedule: 'Plan Sundays',
	people: 'People',
	academy: 'Training',
	insights: 'Team health'
};

export const HUB_SETTINGS = 'Hub settings';

/** The Needs you pages, one per team desk (admin-nav.ts `leadDeskLanding`). */
const NEEDS_YOU = ['/admin', '/admin/creative'];

/**
 * The word a destination wears in a Lead group. Today is "Needs you" only when it opens on Needs
 * you: someone who may open none of it (an editor, a worship leader off the rota) has Today for the
 * Team news it now holds (docs/LEADER-PAGES-PLAN.md), so it wears that tab's own name.
 */
function leadLabel(g: AdminGroup, words: Partial<Record<AdminGroupKey, string>>): string {
	if (g.key === 'today' && g.tabs[0] && !NEEDS_YOU.includes(g.tabs[0].href)) return g.tabs[0].label;
	return words[g.key] ?? g.label;
}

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
		// The band desk is led from the Worship workspace (2026-12-10), whoever opens it.
		if (worship && isWorshipLeadPage(pathname)) return 'worship';
		if (!team) return 'worship';
		if (!worship) return 'team';
		// The index of every leader page is linked from both workspaces' sidebars.
		return pathname.replace(/\/+$/, '') === '/admin/all' ? null : 'team';
	}
	if (inWorship(pathname) || (worship && !team)) return 'worship';
	if (!worship) return 'team';
	return teamOnlyPage(pathname) ? 'team' : null;
}

/**
 * The frame a page is drawn in. A leader page that runs a team sits in the team's own workspace;
 * a Hub settings page, and every leader page for someone with no workspace of their own, sit in
 * the hub frame. A page both workspaces reach (Chat, the Academy, All leader pages...) stays in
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

/** The Lead group: the run destinations this person may open for the team they stand in. */
export function leadGroups(
	roles: Roles,
	team: LeaderTeam | undefined,
	flags?: AdminFlags
): AdminGroup[] {
	if (!can(roles ?? [], 'admin.enter')) return [];
	// Off the rota there is no team switch: the Creative leader's Lead group is Creative's.
	if (!team && guestCreativeLead(roles)) team = 'creative';
	return adminGroupsFor(roles ?? [], { ...(flags ?? {}), team })
		.filter((g) => !HUB_GROUPS.includes(g.key) && g.space !== 'worship')
		.map((g) => ({
			...g,
			label: leadLabel(g, LEAD_LABELS),
			href: leadHref(roles, team, g)
		}));
}

/** The words a destination wears in the Worship workspace's Lead group. */
export const WORSHIP_LEAD_LABELS: Partial<Record<AdminGroupKey, string>> = {
	band: 'Band rota',
	schedule: 'Events',
	people: 'Your team',
	academy: 'Guides',
	insights: 'Team health'
};

/**
 * The Worship workspace's Lead group (2026-12-10, docs/DESIGN.md "Lead group and Hub settings"):
 * the band desk first (Schedule, People, Choir, Sign-ups, Setup, each by its own capability), so
 * an admin or a coordinator who stands in Worship leads it from there. Someone whose only
 * workspace is Worship (a worship leader off the rota) also gets the other leader pages their
 * role opens (Events, Your team, Guides, chat oversight), as before; someone with Sundays keeps
 * those in their team's Lead group, never twice.
 */
export function worshipLeadGroups(roles: Roles, flags?: AdminFlags): AdminGroup[] {
	const r = roles ?? [];
	if (!can(r, 'admin.enter') || !can(r, 'worship.enter')) return [];
	const all = adminGroupsFor(r, flags).filter((g) => !HUB_GROUPS.includes(g.key));
	const own = all.filter((g) => g.space === 'worship');
	const rest = can(r, 'team.enter') ? [] : all.filter((g) => g.space !== 'worship');
	return [...own, ...rest].map((g) => ({
		...g,
		label: leadLabel(g, { ...LEAD_LABELS, ...WORSHIP_LEAD_LABELS })
	}));
}

/** Where the Lead group's Plan Sundays opens: the full rota with its Edit switch on. */
export const PLAN_SUNDAYS = SCHEDULE_DESK;
/** The Creative team's own schedule (the leaders' desk), for a Creative leader off the rota. */
export const CREATIVE_SCHEDULE = '/admin/creative/schedule';

function mayEditRota(roles: Roles, team: LeaderTeam | undefined): boolean {
	const r = roles ?? [];
	return team
		? can(r, 'rota.edit', team)
		: can(r, 'rota.edit', 'av') || can(r, 'rota.edit', 'creative');
}

/**
 * Where a Lead item opens when it is not its destination's first tab. One rota page
 * (2026-12-09): Plan Sundays opens the full rota in edit mode for someone who may change it; its
 * tabs (draft, events, meetings) are the leaders' Schedule destination; the old /admin/schedule
 * pages answer 308 to the rota (docs/LEADER-PAGES-PLAN.md step 2). Training opens the Academy's Team
 * training (DESIGN.md "Team training") for someone who may open it, on the AV desk
 * (/admin/training); /admin/training keeps working and Team training links to it.
 */
function leadHref(roles: Roles, team: LeaderTeam | undefined, g: AdminGroup): string {
	// The full rota is the team area's: a Creative leader off the rota plans on the Creative
	// schedule instead (flow audit 2026-12-11, Creative 5).
	if (g.key === 'schedule' && team === 'creative' && guestCreativeLead(roles))
		return CREATIVE_SCHEDULE;
	if (g.key === 'schedule' && mayEditRota(roles, team)) return PLAN_SUNDAYS;
	if (g.key === 'academy' && g.href === '/admin/training' && leadsTraining(roles))
		return TEAM_TRAINING;
	return g.href;
}

/** Hub settings: the hub-wide destinations this person may open. */
export function hubGroups(roles: Roles, flags?: AdminFlags): AdminGroup[] {
	if (!can(roles ?? [], 'admin.enter')) return [];
	return adminGroupsFor(roles ?? [], flags).filter((g) => HUB_GROUPS.includes(g.key));
}

/** Where "Hub settings" opens, or null for someone who may open none of it. */
export function hubSettingsHref(roles: Roles, flags?: AdminFlags): string | null {
	return hubGroups(roles, flags)[0]?.href ?? null;
}

/** The Lead group is lit: the page is a leader page that runs a team. */
export function inLead(pathname: string): boolean {
	return inAdmin(pathname) && !isHubPage(pathname);
}
