// Focus in the frame (docs/TEAMS-PLAN.md, step 3). Pure: no D1, no clock. Given a person's roles
// it returns what the sidebar, the phone bar and the More sheet show of the team workspace
// (`teamWorkspace`, or `guestWorkspace` off the rota) while the hub setting `teamFocus` is on.
//
// Focus never locks and never removes: `cap` (and the youth switch) still decides whether an item
// exists for someone; `teams` only decides whether it sits in the sidebar and the phone bar or
// under "Other teams" (a quiet group at the foot of the sidebar and in More). With focus off, or
// "Show everything" on, or no team yet, the result is today's frame exactly. The Worship
// workspace is not handled here: it is already team focused and stays as it is.
//
// Team workspaces (2026-12-05): AV and Creative are each a workspace in the switcher. Someone who
// can enter both sees one team's places at a time (plus the shared ones), whatever the hub setting
// or "Show everything" says; the other team is one switch away. One workspace = the frame above.
import { can, type AnyRole } from '#lib/capabilities.js';
import {
	guestWorkspace,
	notShelved,
	notShelvedGuest,
	NAV_GROUPS,
	NAV_SECTIONS,
	teamWorkspace,
	workspaceCurrent,
	type NavGroupId,
	type NavItem
} from '#lib/team.js';
import { onTeamNames, teamNameIn } from '#lib/team-names.js';
import { TEAM_IDS, TEAM_LABELS, teamsFor, type TeamId, type TeamsInput } from '#lib/teams.js';

/** The teams that shape the frame. Worship has its own workspace, so it is not one of them. */
const FRAME_TEAMS = TEAM_IDS.filter((t) => t !== 'worship');

/** The label over "everything the person's teams do not own", in the sidebar and in More. */
export const OTHER_TEAMS = 'Other teams';

const ACADEMY = '/my/learn';
const FOR_YOU = '/my/for-you';
const YOUTH_SOCIAL = '/my/social?account=youth';

export interface FocusInput {
	roles: readonly AnyRole[] | undefined;
	/** The hub setting `teamFocus`. Off means today's frame, whatever else is passed. */
	focusOn: boolean;
	/** The person's stored "Show everything" choice; null or undefined means the role's default. */
	showEverything?: boolean | null;
	/** The youth account switch (the youth items exist only while it is on). */
	youthOn?: boolean;
	/** Team chat is on and open to this person (the Chat item exists only then). */
	chatOn?: boolean;
	/** Creative members only: do they have Sundays (a Photo or Video slot or a Training mark)? */
	creativeSundays?: boolean;
	/** The team workspace the person is in (`currentTeam`); only read when they have two. */
	team?: string | null;
}

export interface FocusGroup {
	id: NavGroupId;
	label: string;
	items: NavItem[];
}

export interface FocusSection {
	id: string;
	label: string;
	items: NavItem[];
	/**
	 * The Team area's headed groups (Talk, Work, Kit, People), only for people with Sundays and only
	 * the groups that hold an item (an empty group draws nothing). `items` still holds every item,
	 * including those without a group (the foot utilities).
	 */
	groups?: FocusGroup[];
}

/** Split the Team area's items into its headed groups (the flat `items` keep their order). */
export function withGroups(section: FocusSection): FocusSection {
	if (section.id !== 'team') return section;
	const groups = NAV_GROUPS.map((g) => ({
		id: g.id,
		label: g.label,
		items: section.items.filter((i) => i.group === g.id)
	})).filter((g) => g.items.length);
	return { ...section, groups };
}

export interface FocusNav {
	/** True when focus is really applied (on, a team, and not "Show everything"). */
	focused: boolean;
	/** The frame teams this person is on, in the order the plan ranks them. */
	teams: TeamId[];
	/** The sidebar: the same three areas as today (Read for church staff), items already focused. */
	sections: FocusSection[];
	/** The phone bar's places: three when focused, else today's bar items. */
	bar: NavItem[];
	/** The rest of the More sheet, in order (a second team's places lead). */
	more: NavItem[];
	/** How many rows at the top of `more` are a second team's places (drawn without an area heading). */
	lead: number;
	/** The team name over those lead rows ("Creative"); empty when there are none. */
	leadLabel: string;
	/** Pages the person may open that belong to none of their teams ("Other teams"). */
	other: NavItem[];
	/** The team workspaces this person can switch between (`workspaceTeams`). */
	workspaces: WorkspaceTeam[];
	/** The one the frame is showing, when there are two; undefined otherwise. */
	team?: WorkspaceTeam;
}

/** The frame teams that are a workspace of their own in the switcher. */
export const WORKSPACE_TEAMS = ['av', 'creative', 'worship'] as const;
export type WorkspaceTeam = (typeof WORKSPACE_TEAMS)[number];
export const isWorkspaceTeam = (v: unknown): v is WorkspaceTeam =>
	WORKSPACE_TEAMS.includes(v as WorkspaceTeam);

/** The workspace names in the switcher and in "Switch to ...". */
export const WORKSPACE_LABELS: Record<WorkspaceTeam, string> = {
	av: 'AV Team',
	creative: 'Creative',
	worship: 'Worship band'
};
const DEFAULT_WORKSPACE_LABELS = { ...WORKSPACE_LABELS };
// The switcher's words come from the `teams` table (team-names.ts); the object above is the default.
onTeamNames((rows) => {
	for (const t of WORKSPACE_TEAMS)
		WORKSPACE_LABELS[t] =
			teamNameIn(rows, t, 'workspaceName') ?? teamNameIn(rows, t) ?? DEFAULT_WORKSPACE_LABELS[t];
});

/**
 * The team workspaces a person with Sundays can enter. AV: on the AV team, a coordinator or admin,
 * or on no team yet. Creative: on the Creative team, or a coordinator or admin who may open its
 * places. Off the rota there is no switch (the guest frame is one list).
 */
export function workspaceTeams(roles: readonly AnyRole[] | undefined): WorkspaceTeam[] {
	const r = (roles ?? []) as readonly string[];
	if (!can(roles ?? [], 'team.enter')) return [];
	const leader = showEverythingDefault(roles);
	const creative =
		r.includes('creative:member') ||
		r.includes('creative:lead') ||
		(leader && (can(roles ?? [], 'shoots.read') || can(roles ?? [], 'social.read')));
	// Worship band: on the worship team, and only once the frame has items for it (the band's
	// places, `teams: ['worship']`); until then there is nothing to switch to.
	const worship =
		(r.includes('worship:member') || r.includes('worship:lead')) &&
		teamWorkspace.some((i) => i.teams?.includes('worship'));
	const av = r.includes('av:member') || leader || (!creative && !worship);
	// One answer per workspace, the record naming every one: a fourth workspace is a compile error
	// here until its answer is written (the rule behind `byDesk`, src/lib/team-pick.ts).
	const enters: Record<WorkspaceTeam, boolean> = { av, creative, worship };
	return WORKSPACE_TEAMS.filter((t) => enters[t]);
}

/**
 * Where a switch to a team workspace lands: that team's home (flow audit package 5, Creative 4).
 * With the home base on (`homeBase`, hub setting teamFocus) the Creative home is /my in the
 * Creative frame; without it there is no Creative home, so Shoots (or Social without it).
 */
export function workspaceLanding(
	team: WorkspaceTeam,
	roles: readonly AnyRole[] | undefined,
	homeBase = false
): string {
	const landing: Record<WorkspaceTeam, string> = {
		av: '/my',
		worship: '/worship-team',
		creative: homeBase ? '/my' : can(roles ?? [], 'shoots.read') ? '/my/shoots' : '/my/social'
	};
	return landing[team];
}

/**
 * Which team workspace the frame shows. One workspace: that one. A page that belongs to exactly
 * one of the person's workspaces (Social, Gear) shows that team, whatever is stored; any other
 * page shows the stored choice, else the first.
 */
export function currentTeam(
	pathname: string,
	teams: readonly WorkspaceTeam[],
	stored: string | null | undefined
): WorkspaceTeam | undefined {
	if (teams.length < 2) return teams[0];
	const item = teamWorkspace.find((i) => i.teams && workspaceCurrent(pathname, i.href));
	const owners = teams.filter((t) => item?.teams?.includes(t));
	if (owners.length === 1) return owners[0];
	return teams.find((t) => t === stored) ?? teams[0];
}

/** The workspace on screen from the layout's data, or undefined when there is only one frame. */
export function viewTeam(
	data: { myRoles?: readonly AnyRole[]; navTeam?: string | null },
	pathname: string
): WorkspaceTeam | undefined {
	return currentTeam(pathname, workspaceTeams(data.myRoles), data.navTeam);
}

/** The team ids a person's roles say they are on (team roles ride in `myRoles`). */
export function teamsOfRoles(roles: readonly AnyRole[] | undefined, youthOn = true): TeamId[] {
	const r = (roles ?? []) as readonly string[];
	return FRAME_TEAMS.filter(
		(t) => r.includes(`${t}:member`) && (t !== 'youth' || youthOn) // youth roles already drop with the switch
	);
}

/** Coordinators and admins see everything unless they choose otherwise; everyone else is focused. */
export function showEverythingDefault(roles: readonly AnyRole[] | undefined): boolean {
	const r = (roles ?? []) as readonly string[];
	return r.includes('coordinator') || r.includes('admin');
}

/** The effective "Show everything": the stored choice, else the role's default. */
export function showEverythingFor(
	roles: readonly AnyRole[] | undefined,
	stored: boolean | null | undefined
): boolean {
	return typeof stored === 'boolean' ? stored : showEverythingDefault(roles);
}

/**
 * Does a Creative member have Sundays? Derived from the Training tab and the schedule exactly
 * as team membership is: a stored Creative row with neither is a social poster, who has none.
 */
export function creativeHasSundays(i: TeamsInput): boolean {
	return teamsFor(i).some((m) => m.team === 'creative' && m.derived);
}

/**
 * The places each team puts first in the phone bar; the Academy fills a free slot. The Creative
 * bar is Home, Shoots, Social for someone with Photo or Video Sundays (flow audit 2026-12-11:
 * "posts due this week" leads the Creative home, so Social earns the slot the Academy had; the
 * Academy is the first row under More). A social poster has no Sundays: Social, Shoots, Academy.
 */
function places(team: TeamId, creativeSundays: boolean): string[] {
	const first: Record<TeamId, string[]> = {
		av: ['/my', '/my/schedule/next'],
		creative: creativeSundays ? ['/my', '/my/shoots', '/my/social'] : ['/my/social', '/my/shoots'],
		youth: [YOUTH_SOCIAL],
		worship: [YOUTH_SOCIAL]
	};
	return first[team];
}

export function focusNav(input: FocusInput): FocusNav {
	const { roles, youthOn = false } = input;
	const canTeam = can(roles ?? [], 'team.enter');
	const items = (canTeam ? teamWorkspace : guestWorkspace).filter(
		(i) =>
			(canTeam ? notShelved(i) : notShelvedGuest(i)) &&
			(!i.cap || can(roles ?? [], i.cap)) &&
			(!i.anyCap ||
				i.anyCap.some((c) => can(roles ?? [], c) && (c !== 'social.youth.make' || youthOn))) &&
			(!i.youth || youthOn) &&
			(!i.chat || !!input.chatOn) &&
			(!i.focusOnly || input.focusOn)
	);
	const teams = teamsOfRoles(roles, youthOn);
	const everything = showEverythingFor(roles, input.showEverything);
	const focused = input.focusOn && teams.length > 0 && !everything;

	const build = (shown: NavItem[]): FocusSection[] =>
		NAV_SECTIONS.map((s) => ({
			id: s.id,
			// Off the rota too, the areas keep their names (flow audit 2026-12-11): a guest now has Team
			// pages (Chat, Requests, the directory), so two "Read" headings would say nothing.
			label: s.label,
			items: shown.filter((i) => i.section === s.id)
		}))
			.filter((s) => s.items.length)
			.map((s) => (canTeam ? withGroups(s) : s));

	const workspaces = workspaceTeams(roles);
	if (workspaces.length > 1) {
		const team = workspaces.find((t) => t === input.team) ?? workspaces[0];
		const sundays = input.creativeSundays === true;
		// The Creative workspace has My Sundays only for people with Photo or Video Sundays.
		const sundayOnly = (i: NavItem) => i.href === '/my';
		const inTeam = (i: NavItem) =>
			!i.teams || (i.teams.includes(team) && (team !== 'creative' || sundays || !sundayOnly(i)));
		// A page of a team that is not a workspace (youth): theirs if they are on it, else "Other teams".
		const offSwitch = (i: NavItem) =>
			!!i.teams && !i.teams.some((t) => (workspaces as readonly TeamId[]).includes(t));
		const onIt = (i: NavItem) => !!i.teams?.some((t) => teams.includes(t));
		const mine = items.filter((i) => inTeam(i) || (offSwitch(i) && (onIt(i) || !focused)));
		const other = focused ? items.filter((i) => offSwitch(i) && !onIt(i)) : [];
		const byHref = new Map(mine.map((i) => [i.href, i]));
		const bar: NavItem[] = [];
		const take = (i: NavItem | undefined) => {
			if (i && !bar.includes(i) && bar.length < 3) bar.push(i);
		};
		[...places(team, sundays), ACADEMY].forEach((h) => take(byHref.get(h)));
		mine.filter((i) => i.bar).forEach(take);
		mine.forEach(take);
		const areaRank = (i: NavItem) => NAV_SECTIONS.findIndex((s) => s.id === i.section);
		return {
			focused,
			teams,
			sections: build(mine),
			bar,
			more: mine.filter((i) => !bar.includes(i)).sort((a, b) => areaRank(a) - areaRank(b)),
			lead: 0,
			leadLabel: '',
			other,
			workspaces,
			team
		};
	}

	if (!focused) {
		return {
			focused,
			teams,
			workspaces,
			sections: build(items),
			bar: items.filter((i) => i.bar),
			more: items.filter((i) => !i.bar),
			lead: 0,
			leadLabel: '',
			other: []
		};
	}

	const own = (i: NavItem) => !i.teams || i.teams.some((t) => teams.includes(t));
	const mine = items.filter(own);
	const other = items.filter((i) => !own(i));
	const byHref = new Map(mine.map((i) => [i.href, i]));
	const pick = (hrefs: readonly string[]) =>
		hrefs.map((h) => byHref.get(h)).filter((i): i is NavItem => !!i);

	const sundays = input.creativeSundays === true;
	const [first, ...rest] = teams; // teams keep TEAM_IDS order: av, creative, youth
	const lead =
		teams.length === 1 && first === 'youth'
			? [YOUTH_SOCIAL, ACADEMY, FOR_YOU]
			: [...places(first, sundays), ACADEMY];
	const later = rest.flatMap((t) => places(t, sundays));

	const bar: NavItem[] = [];
	const take = (i: NavItem | undefined) => {
		if (i && !bar.includes(i) && bar.length < 3) bar.push(i);
	};
	pick(lead).forEach(take);
	// A missing place (no capability for it) is filled by the person's own items, bar items first.
	mine.filter((i) => i.bar).forEach(take);
	mine.forEach(take);

	const front = pick(later).filter((i) => !bar.includes(i));
	const leadLabel = rest
		.filter((t) => pick(places(t, sundays)).some((i) => front.includes(i)))
		.map((t) => TEAM_LABELS[t])
		.join(' and ');
	// The rest of More keeps the areas in their one order (Schedule, Academy, Team).
	const areaRank = (i: NavItem) => NAV_SECTIONS.findIndex((s) => s.id === i.section);
	const remaining = mine
		.filter((i) => !bar.includes(i) && !front.includes(i))
		.sort((a, b) => areaRank(a) - areaRank(b));
	// A focused guest reads one list under one heading: the team's own places first, then the
	// Academy and guides, then the bell.
	const guestRank = (i: NavItem) =>
		i.teams ? 0 : i.href === ACADEMY ? 1 : i.section === 'academy' ? 2 : 3;
	const sections: FocusSection[] = canTeam
		? build(mine)
		: [
				{
					id: 'read',
					label: 'Read',
					items: [...mine].sort((a, b) => guestRank(a) - guestRank(b))
				}
			];
	return {
		focused,
		teams,
		workspaces,
		sections,
		bar,
		more: [...front, ...remaining],
		lead: front.length,
		leadLabel,
		other
	};
}
