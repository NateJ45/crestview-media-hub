// The Team page (/my/team; docs/REFERENCE.md "Team page", calmer hub step 6, Nathan 2026-12-14):
// everything about a person's teams that is not a date and not learning, as plain rows that each
// say where they stand. Pure: no D1, no clock. The rows come from the items the menus hold today
// (`teamWorkspace`, `worshipWorkspace`, `guestWorkspace` in team.ts), each kept only when the
// person may open it (`cap` and `anyCap`, exactly as the menus ask), so a row a person may not
// open is never in the page data. A leader of a team also gets "Leading this team": that team's
// leader destinations (`leadGroups`, `worshipLeadGroups`), each with its state. Hub-wide settings
// stay under the person menu for admins and are never rows here.
//
// A team made in the hub (slice 9 of docs/TEAMS-AS-DATA-AUDIT.md) is a tab too, for a person who
// holds its role: its rows are the few pages a data team has today, each shown only while the team
// has the feature that gives it (`featureCapabilities`), and its leader's "Leading this team" is
// what `teamdesk`, `ownteam` and `services` open (Team news, Events, Your team).
import { can, LEADER_TEAMS, mayLead, type AnyRole, type Capability } from '#lib/capabilities.js';
import { adminGroupsFor, leadDeskLanding } from '#lib/admin-nav.js';
import { HUB_GROUPS, leadGroups, worshipLeadGroups } from '#lib/lead-nav.js';
import { featureCapabilities } from '#lib/team-features.js';
import { currentTeamNames, teamNameIn } from '#lib/team-names.js';
import { isBuiltInTeam, parseTeamRole, TEAM_LABELS } from '#lib/teams.js';
import { hubHome } from '#lib/hub-home.js';
import { newsTeamOf } from '#lib/news-view.js';
import { NAV_GROUPS, guestWorkspace, teamWorkspace, worshipWorkspace } from '#lib/team.js';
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
	/** Team news this person has not opened yet. */
	newsUnread: number;
	/** People on the rota. */
	people: number;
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
	newsUnread: 0,
	people: 0,
	faults: 0,
	todos: 0,
	shoots: 0,
	learning: 0,
	enquiries: { av: 0, creative: 0, worship: 0 },
	requests: 0,
	socialReady: 0
};

export interface NewsLine {
	slug: string;
	title: string;
	by: string;
	publishedAt: string;
	unread: boolean;
	audience: string;
}

export interface TeamRow {
	id: string;
	label: string;
	href: string;
	group: NavGroupId;
	/** The current state in a few words ("2 open faults"); empty when there is none to say. */
	value: string;
	/** Chat only: the newest line the person may read, shown under the row. */
	line?: string;
	/** Chat only: the number is the frame's live unread count, drawn in place of `value`. */
	badge?: 'chat';
	/** True when the state is something to do, not just a fact (an open fault, a new post). */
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
	news: (NewsLine & { href: string })[];
	/** Where "All news" opens, or null when the person has no news page. */
	newsHref: string | null;
}

export interface TeamPage {
	/** The tabs; fewer than two means no tabs are drawn. */
	tabs: { id: PageTeam; label: string }[];
	views: TeamView[];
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
/** How many are waiting, in a leader's words ("2 waiting"); nothing when none. */
const waiting = (n: number) => ({ value: n > 0 ? `${n} waiting` : '', alert: n > 0 });

/**
 * The menu items that become rows, by their address. Anything the menus hold that is a date
 * (My Sundays, This Sunday, the full rota, the series) or learning (the Academy) is left to
 * Schedule and Learn; the person's own foot items (details, settings) stay in the person menu.
 */
const SPECS: Record<string, RowSpec> = {
	'/my/chat': {
		id: 'chat',
		group: 'talk',
		label: 'Chat',
		rank: 0,
		say: plain('')
	},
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
	'/my/team': {
		id: 'people',
		group: 'people',
		label: 'People',
		to: '/my/team/people',
		rank: 0,
		say: (c) => ({
			value: c.people === 0 ? '' : `${c.people} on the rota`,
			alert: false
		})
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

/** The teams made in the hub that this person is on (a role of a team in use that is not one of the four). */
export function dataTeamsOf(roles: readonly AnyRole[]): string[] {
	const out: string[] = [];
	for (const r of roles) {
		const p = parseTeamRole(r);
		if (p && !isBuiltInTeam(p.team) && !out.includes(p.team)) out.push(p.team);
	}
	return out;
}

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
 * is already the team's own or shared (the directory, chat, the galleries, and the Creative and
 * AV pages while the team has those features). To-dos, Events and Requests read every team's rows,
 * so they are left out until they are scoped per team.
 */
const DATA_TEAM_ROWS: Record<string, Capability> = {
	chat: 'chat.read',
	people: 'team.directory',
	galleries: 'galleries.read',
	gear: 'gear.read',
	shoots: 'shoots.read',
	social: 'social.read',
	brand: 'brand.read'
};

function dataTeamRows(
	team: string,
	roles: readonly AnyRole[],
	flags: TeamFlags,
	counts: TeamCounts
): TeamRow[] {
	const caps = dataTeamCaps(team, roles);
	const rows: { rank: number; row: TeamRow }[] = [];
	const seen = new Set<string>();
	for (const i of teamWorkspace) {
		const spec = SPECS[i.href];
		const need = spec && DATA_TEAM_ROWS[spec.id];
		if (!spec || !need || seen.has(spec.id)) continue;
		if (!caps.has(need) || !can(roles, need) || (i.chat && !flags.chatOn)) continue;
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
				alert: s.alert,
				...(spec.id === 'chat' ? { badge: 'chat' as const } : {})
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
	if (team !== 'guest' && !isWorkspaceTeam(team)) return dataTeamRows(team, roles, flags, counts);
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
				alert: s.alert,
				...(spec.id === 'chat' ? { badge: 'chat' as const } : {})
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
	for (const g of groups) {
		if (g.key === 'today') {
			// Needs you is a place of its own now (main-nav.ts); what else the old Today strip held
			// (Requests, Prep, Team news, Emails, the Sunday record) is a row each, here.
			for (const t of g.tabs) {
				if (QUEUE_TABS.includes(t.href)) continue;
				const s =
					t.href === '/admin/requests' ? waiting(counts.requests) : { value: '', alert: false };
				// A leader's Requests are the ones to answer: named apart from their own (Work > Requests).
				const label = t.href === '/admin/requests' ? 'Requests to answer' : t.label;
				rows.push({ id: `today:${t.href}`, label, href: t.href, ...s });
			}
			continue;
		}
		if (g.key === 'people') {
			const s = count(counts.enquiries[team] ?? 0, 'new enquiry', 'new enquiries', '');
			rows.push({ id: g.key, label: 'New people', href: g.href, ...s });
			continue;
		}
		if (g.key === 'academy' && team !== 'worship') {
			const s = { ...count(counts.learning, 'learning', 'learning', ''), alert: false };
			rows.push({ id: g.key, label: g.label, href: g.href, ...s });
			continue;
		}
		if (g.key === 'booth') {
			const s = count(counts.faults, 'open fault', 'open faults', 'No open faults');
			rows.push({ id: g.key, label: g.label, href: g.href, ...s });
			continue;
		}
		rows.push({ id: g.key, label: g.label, href: g.href, value: '', alert: false });
	}
	// Every leader page, whichever destination holds it: the way to the rest (no row is ever the
	// only door to a page without this index behind it).
	if (can(roles, 'admin.enter'))
		rows.push({
			id: 'all',
			label: 'All leader pages',
			href: '/admin/all',
			value: '',
			alert: false
		});
	return rows;
}

/**
 * "Leading this team" for a team made in the hub: the leader destinations a leader of that team
 * opens today, read from a leader's own roles so an admin looking at the tab sees the team's list,
 * not the whole hub's. Hub settings (Content, Setup) stay under the person menu.
 */
function dataLeadRows(team: string, flags: TeamFlags): LeadRow[] {
	const asLeader = ['guest', `${team}:lead`, `${team}:member`] as AnyRole[];
	const rows: LeadRow[] = [];
	for (const g of adminGroupsFor(asLeader, { chat: flags.chatOn })) {
		if (HUB_GROUPS.includes(g.key)) continue;
		const first = g.tabs[0];
		rows.push({
			id: `lead:${g.key}`,
			label: g.key === 'people' ? 'Your team' : (first?.label ?? g.label),
			href: g.href,
			value: '',
			alert: false
		});
	}
	rows.push({ id: 'all', label: 'All leader pages', href: '/admin/all', value: '', alert: false });
	return rows;
}

/** The tabs a person gets: the team workspaces they can enter, the band when they may, else none. */
export function teamTabs(roles: readonly AnyRole[]): PageTeam[] {
	const tabs: PageTeam[] = workspaceTeams(roles).filter((t) => t !== 'worship');
	if (can(roles, 'worship.enter')) tabs.push('worship');
	return [...tabs, ...dataTeamsOf(roles)];
}

/** Everything the page draws, for every tab at once (the tab is chosen in the page). */
export function buildTeamPage(input: {
	roles: readonly AnyRole[];
	flags: TeamFlags;
	counts: TeamCounts;
	news: NewsLine[];
	/** The newest chat line this person may read (server/chat-line.ts), for the Chat row. */
	chatLine?: string | null;
}): TeamPage {
	const { roles, flags, counts, news } = input;
	const teams = teamTabs(roles);
	const list: PageTeam[] = teams.length ? teams : ['guest'];
	const views = list.map((team): TeamView => {
		// A team made in the hub shows news only while its features carry it (`news.read`), and only
		// the posts for everyone: audiences are still the four teams' (docs/TEAMS-AS-DATA-AUDIT.md).
		const hasNews =
			can(roles, 'news.read') &&
			(team === 'guest' || isWorkspaceTeam(team) || dataTeamCaps(team, roles).has('news.read'));
		const mine = news
			.filter((n) => {
				const t = newsTeamOf(n.audience as Parameters<typeof newsTeamOf>[0]);
				return t === null || team === 'guest' || t === team;
			})
			.slice(0, 3)
			.map((n) => ({
				...n,
				href: team === 'worship' ? `/worship-team/news/${n.slug}` : `/my/news/${n.slug}`
			}));
		return {
			team,
			label: teamLabel(team),
			rows: teamRows(team, roles, flags, counts).map((r) =>
				r.id === 'chat' && input.chatLine ? { ...r, line: input.chatLine } : r
			),
			lead: leadRows(team, roles, flags, counts),
			news: hasNews ? mine : [],
			newsHref: hasNews ? (team === 'worship' ? '/worship-team/news' : '/my/news') : null
		};
	});
	return {
		tabs: teams.length > 1 ? views.map((v) => ({ id: v.team, label: v.label })) : [],
		views
	};
}
