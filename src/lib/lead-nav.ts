// Leading inside the team (Nathan, 2026-12-09; docs/DESIGN.md "Lead group and Hub settings").
// There is no separate Leaders workspace any more. A leader works in their own team's workspace
// (AV Team, Creative, Worship) and gets one more headed group there, "Lead": the leader
// destinations that run that team (Needs you, Plan Sundays, People, Training). What looks after
// the whole hub (Content, Setup) is "Hub settings", one link at the sidebar foot and in
// More, which opens its own small frame with a way back. Someone with no team workspace (church
// staff, an editor off the rota) keeps one leaders' frame of everything they may open.
// Pure: the sidebar and the phone bar both ask these functions, never their own rules.
import { can, leadTeamsOf, type AnyRole, type LeaderTeam } from '#lib/capabilities.js';
import {
	adminGroupOf,
	adminGroupsFor,
	currentLeadTeam,
	inAdmin,
	type AdminFlags,
	type AdminGroup,
	type AdminGroupKey
} from '#lib/admin-nav.js';
import { inWorship, leadsTraining, TEAM_TRAINING } from '#lib/team.js';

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

type Roles = readonly AnyRole[] | null | undefined;

/** Has a workspace of their own to lead from (Sundays or the Worship workspace). */
export function hasHomeSpace(roles: Roles): boolean {
	return can(roles ?? [], 'team.enter') || can(roles ?? [], 'worship.enter');
}

/** A Hub settings page (Content, Setup). */
export function isHubPage(pathname: string): boolean {
	return inAdmin(pathname) && HUB_GROUPS.includes(adminGroupOf(pathname));
}

/**
 * The frame a page is drawn in. A leader page that runs a team sits in the team's own workspace;
 * a Hub settings page, and every leader page for someone with no workspace of their own, sit in
 * the hub frame.
 */
export function frameSpace(roles: Roles, pathname: string): FrameSpace {
	const r = roles ?? [];
	const team = can(r, 'team.enter');
	const worship = can(r, 'worship.enter');
	if (inAdmin(pathname)) {
		if (isHubPage(pathname) || (!team && !worship)) return 'hub';
		return team ? 'team' : 'worship';
	}
	return inWorship(pathname) || (worship && !team) ? 'worship' : 'team';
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
	const led = leadTeamsOf(roles);
	return currentLeadTeam(pathname, led, team);
}

/** The Lead group: the run destinations this person may open for the team they stand in. */
export function leadGroups(
	roles: Roles,
	team: LeaderTeam | undefined,
	flags?: AdminFlags
): AdminGroup[] {
	if (!can(roles ?? [], 'admin.enter')) return [];
	return adminGroupsFor(roles ?? [], { ...(flags ?? {}), team })
		.filter((g) => !HUB_GROUPS.includes(g.key))
		.map((g) => ({ ...g, label: LEAD_LABELS[g.key] ?? g.label, href: leadHref(roles, g) }));
}

/**
 * Lead's "Training" opens the Academy's Team training (DESIGN.md "Team training"), where a
 * leader signs people off and gives learning inside the team's own Academy, when the person may
 * open it and the destination is the AV one (/admin/training). /admin/training keeps working: the
 * table, job paths, courses and guides are still there, linked from Team training.
 */
function leadHref(roles: Roles, g: AdminGroup): string {
	return g.key === 'academy' && g.href === '/admin/training' && leadsTraining(roles)
		? TEAM_TRAINING
		: g.href;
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
