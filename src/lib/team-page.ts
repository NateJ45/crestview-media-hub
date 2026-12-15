// The Team page (/my/team; docs/REFERENCE.md "Team page", calmer hub step 6, Nathan 2026-12-14):
// everything about a person's teams that is not a date and not learning, as plain rows that each
// say where they stand. Pure: no D1, no clock. The rows come from the items the menus hold today
// (`teamWorkspace`, `worshipWorkspace`, `guestWorkspace` in team.ts), each kept only when the
// person may open it (`cap` and `anyCap`, exactly as the menus ask), so a row a person may not
// open is never in the page data. A leader of a team also gets "Leading this team": that team's
// leader destinations (`leadGroups`, `worshipLeadGroups`), each with its state. Hub-wide settings
// stay under the person menu for admins and are never rows here.
import { can, mayLead, type AnyRole } from '#lib/capabilities.js';
import { leadGroups, worshipLeadGroups } from '#lib/lead-nav.js';
import { newsTeamOf } from '#lib/news-view.js';
import { NAV_GROUPS, guestWorkspace, teamWorkspace, worshipWorkspace } from '#lib/team.js';
import type { NavGroupId, NavItem } from '#lib/team.js';
import { WORKSPACE_LABELS, workspaceTeams, type WorkspaceTeam } from '#lib/team-focus.js';

/** The tabs: a workspace team, or "guest" for someone off the rota with no team (one plain list). */
export type PageTeam = WorkspaceTeam | 'guest';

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
}

export const NO_COUNTS: TeamCounts = {
	newsUnread: 0,
	people: 0,
	faults: 0,
	todos: 0,
	shoots: 0,
	learning: 0,
	enquiries: { av: 0, creative: 0, worship: 0 }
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
	/** The current state in a few words ("2 open faults"), never empty. */
	value: string;
	/** Chat only: the number is the frame's live unread count, drawn in place of `value`. */
	badge?: 'chat';
	/** True when the state is something to do, not just a fact (an open fault, a new post). */
	alert: boolean;
}

export interface LeadRow {
	id: string;
	label: string;
	href: string;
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
		say: plain('Rooms and direct messages')
	},
	'/my/news': {
		id: 'news',
		group: 'talk',
		label: 'News',
		rank: 1,
		say: (c) => count(c.newsUnread, 'new post', 'new posts', 'Nothing new')
	},
	'/worship-team/news': {
		id: 'news',
		group: 'talk',
		label: 'News',
		rank: 1,
		say: (c) => count(c.newsUnread, 'new post', 'new posts', 'Nothing new')
	},
	'/my/faith': {
		id: 'prayer',
		group: 'talk',
		label: 'Prayer',
		rank: 2,
		say: plain("Today's reading and prayer")
	},
	'/my/requests': {
		id: 'requests',
		group: 'work',
		label: 'Requests',
		rank: 0,
		say: plain('Ask the Media Team for something')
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
		say: plain('Posts, formats and the playbook')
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
		say: plain('Events your team runs')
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
		say: plain('Logos, colours and templates')
	},
	'/my/galleries': {
		id: 'galleries',
		group: 'kit',
		label: 'Galleries',
		rank: 2,
		say: plain('Shared photo galleries')
	},
	'/my/help': {
		id: 'help',
		group: 'kit',
		label: "Something's wrong?",
		rank: 3,
		say: plain('Find the right card fast')
	},
	'/worship-team/help': {
		id: 'help',
		group: 'kit',
		label: "Something's wrong?",
		rank: 3,
		say: plain('Find the right card fast')
	},
	'/my/team': {
		id: 'people',
		group: 'people',
		label: 'People',
		to: '/my/team/people',
		rank: 0,
		say: (c) => ({
			value: c.people === 0 ? 'Who is on the team' : `${c.people} on the rota`,
			alert: false
		})
	},
	'/my/insights': {
		id: 'insights',
		group: 'people',
		label: 'Insights',
		rank: 1,
		say: plain("Your numbers and the team's year")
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
function sourceFor(team: PageTeam): readonly NavItem[] {
	if (team === 'worship') return worshipWorkspace;
	if (team === 'guest') return guestWorkspace;
	return teamWorkspace.filter((i) => !i.teams || i.teams.includes(team));
}

/** The rows for one team, in group order, each a place this person may open. */
export function teamRows(
	team: PageTeam,
	roles: readonly AnyRole[],
	flags: TeamFlags,
	counts: TeamCounts = NO_COUNTS
): TeamRow[] {
	const seen = new Set<string>();
	const rows: { rank: number; row: TeamRow }[] = [];
	// Events is in the AV Team and Creative menus' Schedule area (shelved since 2026-12-06); it is
	// a team thing, not a date, so `SPECS` makes it a row here like the rest.
	const items = sourceFor(team);
	for (const i of items) {
		const spec = SPECS[i.href];
		if (!spec || seen.has(spec.id) || !mayOpen(i, roles, flags)) continue;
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

const tabNames = (g: { tabs: { label: string }[] }) =>
	g.tabs
		.slice(0, 3)
		.map((t) => t.label)
		.join(', ');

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
	const groups =
		team === 'worship' ? worshipLeadGroups(roles, adminFlags) : leadGroups(roles, team, adminFlags);
	const rows = groups.map((g): LeadRow => {
		if (g.key === 'people') {
			const n = counts.enquiries[team];
			const s = count(n, 'new enquiry', 'new enquiries', 'No new enquiries');
			return { id: g.key, label: 'New people', href: g.href, ...s };
		}
		if (g.key === 'academy' && team !== 'worship') {
			const s = {
				...count(counts.learning, 'learning', 'learning', 'No one learning'),
				alert: false
			};
			return { id: g.key, label: g.label, href: g.href, ...s };
		}
		if (g.key === 'booth') {
			const s = count(counts.faults, 'open fault', 'open faults', 'No open faults');
			return { id: g.key, label: g.label, href: g.href, ...s };
		}
		return { id: g.key, label: g.label, href: g.href, value: tabNames(g), alert: false };
	});
	return rows;
}

/** The tabs a person gets: the team workspaces they can enter, the band when they may, else none. */
export function teamTabs(roles: readonly AnyRole[]): WorkspaceTeam[] {
	const tabs: WorkspaceTeam[] = workspaceTeams(roles).filter((t) => t !== 'worship');
	if (can(roles, 'worship.enter')) tabs.push('worship');
	return tabs;
}

/** Everything the page draws, for every tab at once (the tab is chosen in the page). */
export function buildTeamPage(input: {
	roles: readonly AnyRole[];
	flags: TeamFlags;
	counts: TeamCounts;
	news: NewsLine[];
}): TeamPage {
	const { roles, flags, counts, news } = input;
	const teams = teamTabs(roles);
	const list: PageTeam[] = teams.length ? teams : ['guest'];
	const views = list.map((team): TeamView => {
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
			label: team === 'guest' ? 'Your team' : WORKSPACE_LABELS[team],
			rows: teamRows(team, roles, flags, counts),
			lead: leadRows(team, roles, flags, counts),
			news: can(roles, 'news.read') ? mine : [],
			newsHref: can(roles, 'news.read')
				? team === 'worship'
					? '/worship-team/news'
					: '/my/news'
				: null
		};
	});
	return {
		tabs: teams.length > 1 ? views.map((v) => ({ id: v.team, label: v.label })) : [],
		views
	};
}
