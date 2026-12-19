// Tools and settings (/my/tools; docs/REFERENCE.md "Menu and Tools page"; Nathan, 2026-12-18): one
// page for everything that is not a service, learning or talk, as plain rows that each say where
// they stand. It was the Team page until chat and news moved to the Chat place and the people to
// Services. Pure: no D1, no clock. The rows come from the items the menus hold today
// (`teamWorkspace`, `worshipWorkspace`, `guestWorkspace` in team.ts), each kept only when the
// person may open it (`cap` and `anyCap`), so a row a person may not open is never in the page data.
// A leader of a team also gets "Leading this team": that team's leader destinations (`leadGroups`,
// `worshipLeadGroups`), each with its state. Below the teams, once for the whole page: `hub` (the
// queue, every leader page, Hub settings) and `you` (my details, settings).
//
// A team made in the hub (slice 9 of docs/TEAMS-AS-DATA-AUDIT.md) is a tab too, for a person who
// holds its role: its rows are the few pages a data team has today, each shown only while the team
// has the feature that gives it (`featureCapabilities`), and its leader's "Leading this team" is
// what `teamdesk`, `ownteam` and `services` open (Team news, Events, Your team).
import { can, LEADER_TEAMS, mayLead, type AnyRole, type Capability } from '#lib/capabilities.js';
import { adminGroupsFor, leadDeskLanding } from '#lib/admin-nav.js';
import {
	HUB_GROUPS,
	HUB_SETTINGS,
	hubSettingsHref,
	leadGroups,
	worshipLeadGroups
} from '#lib/lead-nav.js';
import { featureCapabilities } from '#lib/team-features.js';
import { currentTeamNames, teamNameIn } from '#lib/team-names.js';
import { dataTeamsOf, TEAM_LABELS } from '#lib/teams.js';
import { hubHome } from '#lib/hub-home.js';
import { footLinks, needsHref, newsHref } from '#lib/main-nav.js';
import {
	NAV_GROUPS,
	TEAM_TRAINING,
	guestWorkspace,
	teamWorkspace,
	worshipWorkspace
} from '#lib/team.js';
import type { NavGroupId, NavItem } from '#lib/team.js';
import {
	isWorkspaceTeam,
	WORKSPACE_LABELS,
	workspaceTeams,
	type WorkspaceTeam
} from '#lib/team-focus.js';

/**
 * The tabs: a workspace team (`av`, `creative`, `worship`), the key of a team made in the hub, or
 * "guest" for someone off the rota with no team (one plain list).
 */
export type PageTeam = string;

/** The counts the load reads, one query each. Everything optional: a missing count is a calm line. */
export interface TeamCounts {
	/** Gear faults not yet fixed. */
	faults: number;
	/** To-dos still open. */
	todos: number;
	/** Shoots from today on. */
	shoots: number;
	/** People still learning a job (the Training tab). */
	learning: number;
	/** New enquiries per team, split as `enquiryTeams` splits them. */
	enquiries: Record<WorkspaceTeam, number>;
	/** Requests to the Media Team: a leader's are the new ones waiting, anyone else's their own still open. */
	requests: number;
	/** Social posts marked ready to go out. */
	socialReady: number;
}

export const NO_COUNTS: TeamCounts = {
	faults: 0,
	todos: 0,
	shoots: 0,
	learning: 0,
	enquiries: { av: 0, creative: 0, worship: 0 },
	requests: 0,
	socialReady: 0
};

export interface TeamRow {
	id: string;
	label: string;
	href: string;
	group: NavGroupId;
	/** The current state in a few words ("2 open faults"); empty when there is none to say. */
	value: string;
	/** True when the state is something to do, not just a fact (an open fault). */
	alert: boolean;
}

export interface LeadRow {
	id: string;
	label: string;
	href: string;
	/** The current state in a few words; empty when there is none to say. */
	value: string;
	alert: boolean;
}

export interface TeamView {
	team: PageTeam;
	label: string;
	rows: TeamRow[];
	/** Null when the person does not lead this team: the section is not drawn at all. */
	lead: LeadRow[] | null;
}

export interface ToolsPage {
	/** The tabs; fewer than two means no tabs are drawn. */
	tabs: { id: PageTeam; label: string }[];
	views: TeamView[];
	/** Leader pages that are about no one team: the full queue, every leader page, Hub settings. */
	hub: LeadRow[];
	/** The person's own pages (my details, settings). */
	you: LeadRow[];
}

export interface TeamFlags {
	chatOn: boolean;
	youthOn: boolean;
	bandOn: boolean;
}

interface RowSpec {
	id: string;
	group: NavGroupId;
	label: string;
	/** Where the row opens, when it is not the menu item's own address. */
	to?: string;
	/** Sort place inside its group (lower first). */
	rank: number;
	say: (c: TeamCounts) => { value: string; alert: boolean };
}

const plain = (value: string) => () => ({ value, alert: false });
const count = (n: number, one: string, many: string, none: string) => ({
	value: n === 0 ? none : n === 1 ? `1 ${one}` : `${n} ${many}`,
	alert: n > 0
});

/**
 * The menu items that become rows, by their address. Anything the menus hold that is a date
 * (My Sundays, This Sunday, the full rota), a person, learning or talk is left to Services, the
 * Academy and Chat; the person's own foot items (details, settings) are the page's `you` rows.
 */
const SPECS: Record<string, RowSpec> = {
	'/my/faith': {
		id: 'prayer',
		group: 'talk',
		label: 'Prayer',
		rank: 2,
		say: plain('')
	},
	'/my/requests': {
		id: 'requests',
		group: 'work',
		label: 'Requests',
		rank: 0,
		say: (c) => count(c.requests, 'open', 'open', '')
	},
	'/my/shoots': {
		id: 'shoots',
		group: 'work',
		label: 'Shoots',
		rank: 1,
		say: (c) => count(c.shoots, 'shoot coming up', 'shoots coming up', 'None planned')
	},
	'/my/social': {
		id: 'social',
		group: 'work',
		label: 'Social',
		rank: 2,
		say: (c) => count(c.socialReady, 'post ready', 'posts ready', '')
	},
	'/my/todos': {
		id: 'todos',
		group: 'work',
		label: 'To-dos',
		rank: 3,
		say: (c) => count(c.todos, 'open', 'open', 'Nothing open')
	},
	'/my/events': {
		id: 'events',
		group: 'work',
		label: 'Events',
		rank: 4,
		say: plain('')
	},
	'/my/gear': {
		id: 'gear',
		group: 'kit',
		label: 'Gear and kit',
		rank: 0,
		say: (c) => count(c.faults, 'open fault', 'open faults', 'No open faults')
	},
	'/my/brand': {
		id: 'brand',
		group: 'kit',
		label: 'Brand kit',
		rank: 1,
		say: plain('')
	},
	'/my/galleries': {
		id: 'galleries',
		group: 'kit',
		label: 'Galleries',
		rank: 2,
		say: plain('')
	},
	'/my/help': {
		id: 'help',
		group: 'kit',
		label: "Something's wrong?",
		rank: 3,
		say: plain('')
	},
	'/worship-team': {
		id: 'worship-home',
		group: 'work',
		label: 'Worship home',
		rank: 0,
		say: plain('')
	},
	'/worship-team/band': {
		id: 'band',
		group: 'work',
		label: 'Band',
		rank: 1,
		say: plain('')
	},
	'/wiki': {
		id: 'guides',
		group: 'kit',
		label: 'Guides',
		rank: 1,
		say: plain('')
	},
	'/worship-team/help': {
		id: 'help',
		group: 'kit',
		label: "Something's wrong?",
		rank: 3,
		say: plain('')
	},
	'/my/insights': {
		id: 'insights',
		group: 'people',
		label: 'Insights',
		rank: 1,
		say: plain('')
	},
	'/my/series': {
		id: 'series',
		group: 'people',
		label: 'Series',
		rank: 2,
		say: plain('')
	}
};

function mayOpen(i: NavItem, roles: readonly AnyRole[], f: TeamFlags): boolean {
	if (i.cap && !can(roles, i.cap)) return false;
	if (i.anyCap && !i.anyCap.some((c) => can(roles, c))) return false;
	if (i.chat && !f.chatOn) return false;
	if (i.band && !f.bandOn) return false;
	if (i.youth && !f.youthOn) return false;
	return !i.focusOnly;
}

/** The menu items a team's rows are made from. */
function sourceFor(team: PageTeam, roles: readonly AnyRole[]): readonly NavItem[] {
	// A worship leader with no team area has the guests' places too (Insights, Guides): the band
	// workspace alone never held them, so they ride along here and nobody loses a way to them.
	if (team === 'worship')
		return can(roles, 'team.enter')
			? worshipWorkspace
			: [
					...worshipWorkspace,
					...guestWorkspace.filter((g) => !worshipWorkspace.some((w) => w.href === g.href))
				];
	if (team === 'guest') return guestWorkspace;
	return teamWorkspace.filter((i) => !i.teams || i.teams.includes(team));
}

export { dataTeamsOf };

/** The words on a tab: a workspace's own name, a hub-made team's switcher name, else its name. */
export function teamLabel(team: PageTeam): string {
	if (team === 'guest') return 'Your team';
	if (isWorkspaceTeam(team)) return WORKSPACE_LABELS[team];
	return teamNameIn(currentTeamNames(), team, 'workspaceName') ?? TEAM_LABELS[team] ?? team;
}

/** What a team made in the hub gives this person through its features (a leader also holds a member's). */
export function dataTeamCaps(team: string, roles: readonly AnyRole[]): Set<Capability> {
	const caps = featureCapabilities(team, 'member');
	if (roles.includes(`${team}:lead` as AnyRole))
		for (const c of featureCapabilities(team, 'lead')) caps.add(c);
	return caps;
}

/**
 * The rows a hub-made team can have, by the capability its feature gives. Only pages whose content
 * is already the team's own or shared (the galleries, and the Creative and AV pages while the team
 * has those features). To-dos, Events and Requests read every team's rows,
 * so they are left out until they are scoped per team.
 */
const DATA_TEAM_ROWS: Record<string, Capability> = {
	galleries: 'galleries.read',
	gear: 'gear.read',
	shoots: 'shoots.read',
	social: 'social.read',
	brand: 'brand.read'
};

function dataTeamRows(team: string, roles: readonly AnyRole[], counts: TeamCounts): TeamRow[] {
	const caps = dataTeamCaps(team, roles);
	const rows: { rank: number; row: TeamRow }[] = [];
	const seen = new Set<string>();
	for (const i of teamWorkspace) {
		const spec = SPECS[i.href];
		const need = spec && DATA_TEAM_ROWS[spec.id];
		if (!spec || !need || seen.has(spec.id)) continue;
		if (!caps.has(need) || !can(roles, need)) continue;
		seen.add(spec.id);
		const s = spec.say(counts);
		rows.push({
			rank: spec.rank,
			row: {
				id: spec.id,
				label: spec.label,
				href: spec.to ?? i.href,
				group: spec.group,
				value: s.value,
				alert: s.alert
			}
		});
	}
	const order = NAV_GROUPS.map((g) => g.id) as readonly NavGroupId[];
	return rows
		.sort((a, b) => order.indexOf(a.row.group) - order.indexOf(b.row.group) || a.rank - b.rank)
		.map((r) => r.row);
}

/** The rows for one team, in group order, each a place this person may open. */
export function teamRows(
	team: PageTeam,
	roles: readonly AnyRole[],
	flags: TeamFlags,
	counts: TeamCounts = NO_COUNTS
): TeamRow[] {
	if (team !== 'guest' && !isWorkspaceTeam(team)) return dataTeamRows(team, roles, counts);
	const seen = new Set<string>();
	const rows: { rank: number; row: TeamRow }[] = [];
	// Events is in the AV Team and Creative menus' Schedule area (shelved since 2026-12-06); it is
	// a team thing, not a date, so `SPECS` makes it a row here like the rest.
	const items = sourceFor(team, roles);
	const home = hubHome(roles, '/');
	for (const i of items) {
		const spec = SPECS[i.href];
		if (!spec || seen.has(spec.id) || !mayOpen(i, roles, flags)) continue;
		// A place that is already this person's Home is not a row as well.
		if (spec.id === 'worship-home' && home === i.href) continue;
		seen.add(spec.id);
		const s = spec.say(counts);
		rows.push({
			rank: spec.rank,
			row: {
				id: spec.id,
				label: spec.label,
				href: spec.to ?? i.href,
				group: spec.group,
				value: s.value,
				alert: s.alert
			}
		});
	}
	const order = NAV_GROUPS.map((g) => g.id) as readonly NavGroupId[];
	return rows
		.sort((a, b) => order.indexOf(a.row.group) - order.indexOf(b.row.group) || a.rank - b.rank)
		.map((r) => r.row);
}

/** The tabs of the Today destination that are not the queue itself: each is a row of its own. */
const QUEUE_TABS: string[] = LEADER_TEAMS.map((t) => leadDeskLanding(t));

/**
 * What a leader does on a team's own page (2026-12-19): the lists that were leader pages of their own.
 * Each is a row of "Leading this team" for whoever may run it, unless the team's own rows hold the page
 * already, so nothing is listed twice.
 */
const LEAD_PLACES: {
	id: string;
	label: string;
	href: string;
	/** The leader's view of the page. */
	view?: string;
	cap: Capability;
	unless?: Capability;
	/** Only under this team's tab (the place is that team's alone). */
	team?: WorkspaceTeam;
}[] = [
	{
		id: 'people-av',
		label: 'People and the roster',
		href: '/my/team/people',
		view: 'team=av&view=roster',
		cap: 'rota.read',
		team: 'av'
	},
	{
		id: 'people-creative',
		label: 'People and the rota',
		href: '/my/team/people',
		view: 'team=creative&view=roster',
		cap: 'rota.read',
		team: 'creative'
	},
	{
		id: 'band-people',
		label: 'Band people',
		href: '/my/team/people',
		view: 'team=worship&view=band',
		cap: 'band.people',
		team: 'worship'
	},
	{
		id: 'choir',
		label: 'Choir',
		href: '/my/team/people',
		view: 'team=worship&view=choir',
		cap: 'choir.manage',
		team: 'worship'
	},
	{
		id: 'requests',
		label: 'Requests',
		href: '/my/requests',
		view: 'view=board',
		cap: 'requests.manage'
	},
	{ id: 'shoots', label: 'Shoots', href: '/my/shoots', cap: 'shoots.manage' },
	{ id: 'news', label: 'Team news', href: '/my/news', view: 'manage=1', cap: 'news.write' },
	{ id: 'events', label: 'Events', href: '/my/events', view: 'tab=manage', cap: 'events.manage' },
	{
		id: 'series',
		label: 'Sermon series',
		href: '/my/series',
		view: 'view=manage',
		cap: 'prep.manage'
	},
	{
		id: 'worship-files',
		label: 'Worship file settings',
		href: '/admin/switches',
		cap: 'worship.manage',
		// Whoever holds every switch has the page in Setup already.
		unless: 'search.manage'
	},
	{ id: 'loop', label: 'Announcement slides', href: '/admin/prep/loop', cap: 'loop.manage' }
];

/** Where each team's sign-ups are: the one Sign-ups page, on that team's part. */
const SIGN_UPS: Record<WorkspaceTeam, string> = {
	av: '/admin/enquiries',
	creative: '/admin/enquiries?team=creative',
	worship: '/admin/enquiries?view=band'
};

/** A leader's own team: its members and their levels, on Roles and teams. */
const YOUR_TEAM = '/admin/people/roles?view=team';

function leadPlaces(
	roles: readonly AnyRole[],
	held: readonly TeamRow[],
	team: PageTeam
): LeadRow[] {
	return LEAD_PLACES.filter(
		(p) =>
			(!p.team || p.team === team) &&
			can(roles, p.cap, p.team === 'worship' ? undefined : p.team) &&
			!(p.unless && can(roles, p.unless)) &&
			!held.some((r) => r.href === p.href)
	).map((p) => ({
		id: `lead:${p.id}`,
		label: p.label,
		href: `${p.id === 'news' ? (newsHref(roles) ?? p.href) : p.href}${p.view ? `?${p.view}` : ''}`,
		value: '',
		alert: false
	}));
}

/**
 * "Leading this team": the leader destinations that run this team, each with its state where
 * there is one (new enquiries, people learning, open faults) and its own tabs otherwise. Null for
 * someone who does not lead the team (a pastor reads the pages but leads nothing).
 */
export function leadRows(
	team: PageTeam,
	roles: readonly AnyRole[],
	flags: TeamFlags,
	counts: TeamCounts = NO_COUNTS
): LeadRow[] | null {
	if (team === 'guest' || !mayLead(roles, team)) return null;
	const adminFlags = { chat: flags.chatOn };
	if (!isWorkspaceTeam(team)) return dataLeadRows(team, flags);
	const groups =
		team === 'worship' ? worshipLeadGroups(roles, adminFlags) : leadGroups(roles, team, adminFlags);
	const rows: LeadRow[] = [];
	// The band has no destination of its own: its sign-ups are a part of the one Sign-ups page.
	if (team === 'worship' && can(roles, 'band.enquiries') && !groups.some((g) => g.key === 'people'))
		rows.push({
			id: 'people',
			label: 'Sign-ups',
			href: SIGN_UPS.worship,
			...count(counts.enquiries.worship ?? 0, 'new enquiry', 'new enquiries', '')
		});
	// The AV team's training, faults and help cards are views of pages the team reads (2026-12-19).
	if (team === 'av' && can(roles, 'rota.read'))
		rows.push({
			id: 'training',
			label: 'Training',
			href: TEAM_TRAINING,
			...count(counts.learning, 'learning', 'learning', ''),
			alert: false
		});
	if (team === 'av' && can(roles, 'faults.manage'))
		rows.push({
			id: 'faults',
			label: 'Faults',
			href: '/my/gear/faults',
			...count(counts.faults, 'open fault', 'open faults', 'No open faults')
		});
	if (team === 'av' && can(roles, 'panic.edit'))
		rows.push({
			id: 'help-cards',
			label: 'Help cards',
			href: '/my/help?view=manage',
			value: '',
			alert: false
		});
	for (const g of groups) {
		if (g.key === 'today') {
			// Needs you is a row of `hub` (it is every team's queue at once); what else Today holds (Creative's
			// emails, the Sunday record) is a row each, here.
			for (const t of g.tabs) {
				if (QUEUE_TABS.includes(t.href)) continue;
				rows.push({ id: `today:${t.href}`, label: t.label, href: t.href, value: '', alert: false });
			}
			continue;
		}
		if (g.key === 'people') {
			// The board's own check names no team, so someone who leads only Creative is refused there:
			// no row that opens on a refusal (the Worship row is the band's own part).
			if (!can(roles, team === 'worship' ? 'band.enquiries' : 'enquiries.read')) continue;
			const s = count(counts.enquiries[team] ?? 0, 'new enquiry', 'new enquiries', '');
			rows.push({ id: g.key, label: 'Sign-ups', href: SIGN_UPS[team], ...s });
			continue;
		}
		rows.push({ id: g.key, label: g.label, href: g.href, value: '', alert: false });
	}
	// An admin changes every team in Roles and teams instead.
	if (can(roles, 'teams.lead') && !can(roles, 'roles.manage'))
		rows.push({ id: 'your-team', label: 'Your team', href: YOUR_TEAM, value: '', alert: false });
	return [...leadPlaces(roles, teamRows(team, roles, flags, counts), team), ...rows];
}

/**
 * "Leading this team" for a team made in the hub: the leader destinations a leader of that team
 * opens today, read from a leader's own roles so an admin looking at the tab sees the team's list,
 * not the whole hub's. Hub settings (Content, Setup) stay under the person menu.
 */
function dataLeadRows(team: string, flags: TeamFlags): LeadRow[] {
	const asLeader = ['guest', `${team}:lead`, `${team}:member`] as AnyRole[];
	const rows: LeadRow[] = leadPlaces(asLeader, dataTeamRows(team, asLeader, NO_COUNTS), team);
	for (const g of adminGroupsFor(asLeader, { chat: flags.chatOn })) {
		if (HUB_GROUPS.includes(g.key)) continue;
		const first = g.tabs[0];
		rows.push({
			id: `lead:${g.key}`,
			label: g.key === 'people' ? 'Your team' : (first?.label ?? g.label),
			href: g.key === 'people' ? YOUR_TEAM : g.href,
			value: '',
			alert: false
		});
	}
	return rows;
}

/** The tabs a person gets: the team workspaces they can enter, the band when they may, else none. */
export function teamTabs(roles: readonly AnyRole[]): PageTeam[] {
	const tabs: PageTeam[] = workspaceTeams(roles).filter((t) => t !== 'worship');
	if (can(roles, 'worship.enter')) tabs.push('worship');
	return [...tabs, ...dataTeamsOf(roles)];
}

/** The leader pages that belong to no one team. Each is left out unless the person may open it. */
function hubRows(roles: readonly AnyRole[], flags: TeamFlags): LeadRow[] {
	if (!can(roles, 'admin.enter')) return [];
	const row = (id: string, label: string, href: string | null): LeadRow[] =>
		href ? [{ id, label, href, value: '', alert: false }] : [];
	const adminFlags = { chat: flags.chatOn };
	return [
		...row('needs', 'Needs you', needsHref(roles, adminFlags)),
		...row('all', 'All leader pages', '/admin/all'),
		...row('hub', HUB_SETTINGS, hubSettingsHref(roles, adminFlags))
	];
}

/** Everything the page draws, for every tab at once (the tab is chosen in the page). */
export function buildToolsPage(input: {
	roles: readonly AnyRole[];
	flags: TeamFlags;
	counts: TeamCounts;
}): ToolsPage {
	const { roles, flags, counts } = input;
	const teams = teamTabs(roles);
	const list: PageTeam[] = teams.length ? teams : ['guest'];
	const views = list.map((team): TeamView => ({
		team,
		label: teamLabel(team),
		rows: teamRows(team, roles, flags, counts),
		lead: leadRows(team, roles, flags, counts)
	}));
	return {
		tabs: teams.length > 1 ? views.map((v) => ({ id: v.team, label: v.label })) : [],
		views,
		hub: hubRows(roles, flags),
		// Help is a row of the kit, where the booth looks for it.
		you: footLinks(roles)
			.filter((f) => f.href !== '/my/help')
			.map((f) => ({ id: f.href, label: f.label, href: f.href, value: '', alert: false }))
	};
}
