// "What this person sees" (docs/TEAMS-PLAN.md, the Roles screen). A pure function over a
// person's roles and the hub settings that returns the frame they would get: the sidebar's
// sections and items, the phone bar's places and its More rows for every workspace they may
// enter, and the plain list of what their roles let them do. It asks the SAME functions the
// real frame asks (`focusNav` in team-focus.ts for the team and guest frames, `worshipWorkspace`
// for worship, `adminGroupsFor` for the coordinator area, `can` for capabilities), so it cannot
// drift: a test holds the two together. Read only, nothing is sent, and it carries no contact
// detail: roles in, words out.
//
// Two frames per person: `views` is the frame with Team focus off (today), `focus` the frame
// with it on, using the person's own "Show everything" choice. `home` lists the home modules in
// the order this kind of home has them (persona order, from home/persona.ts).
import { adminGroupsFor } from '#lib/admin-nav.js';
import { worshipLeadGroups } from '#lib/lead-nav.js';
import { can, isYouthGrantRole, roleLabel, type AnyRole } from '#lib/capabilities.js';
import { canWords, type CanGroup } from '#lib/capability-words.js';
import { NAV_SECTIONS, worshipBar, worshipItemsFor, type NavItem } from '#lib/team.js';
import { focusNav, showEverythingFor } from '#lib/team-focus.js';
import { ORDERS, personaOf } from '#lib/home/persona.js';
import { defOf } from '#lib/home/registry.js';
import type { ModuleId, Persona } from '#lib/home/types.js';
import {
	LEVEL_LABELS,
	TEAM_IDS,
	type Membership,
	TEAM_LABELS,
	isTeamRole,
	isYouthTeamRole,
	parseTeamRole,
	type TeamId
} from '#lib/teams.js';

export interface PreviewSettings {
	/** The hub's Youth account setting: the youth places show only while it is on. */
	youthOn: boolean;
	/** The hub's Team focus setting: shown as "live now" beside the two frames. */
	teamFocusOn?: boolean;
	/** This person's stored "Show everything" choice (null: the role's default). */
	showEverything?: boolean | null;
	/** Creative members: do they have Sundays (a Photo or Video job or Training mark)? */
	creativeSundays?: boolean;
	/** The Roster name and teams (from `teamsFor`), for the home's persona. Optional. */
	rota?: string;
	teams?: readonly Membership[];
}

export interface PreviewPlace {
	href: string;
	label: string;
	/** A quiet second line (the tabs of a coordinator destination). */
	detail?: string;
}

export interface PreviewView {
	id: 'team' | 'worship' | 'guest' | 'admin';
	/** What the workspace is called in the sidebar's switcher. */
	title: string;
	/** The sidebar: sections with their items. */
	sections: { label: string; items: PreviewPlace[] }[];
	/** The phone bar's places beside More. */
	bar: PreviewPlace[];
	/** The rows inside More. */
	more: PreviewPlace[];
	/** Pages they may open that belong to none of their teams ("Other teams"), when focus is on. */
	other: PreviewPlace[];
	/** True when focus really changes this frame (on, a team, and not "Show everything"). */
	focused: boolean;
}

export interface PreviewHomeModule {
	id: ModuleId;
	title: string;
}

export interface Preview {
	/** Short role words, strongest first: "AV leader", "Creative leader", "AV member". */
	who: string[];
	/** The frame, whoever's teams: every workspace this person may enter. */
	views: PreviewView[];
	/** The same frames with Team focus on, using this person's own "Show everything" choice. */
	focus: PreviewView[];
	/** True when this person has chosen "Show everything" (or their role defaults to it). */
	showsEverything: boolean;
	/** Is Team focus on in the hub now (so `focus` is what they get today)? */
	live: boolean;
	/** The home: the kind of home and its modules in order. Null when there is no team home. */
	home: { persona: Persona; modules: PreviewHomeModule[] } | null;
	/** What their roles let them do, in plain words, by area. */
	can: CanGroup[];
	/** True when there is nothing to open at all (a role with no workspace). */
	empty: boolean;
}

const place = (i: { href: string; label: string; short?: string }, bar = false): PreviewPlace => ({
	href: i.href,
	label: bar ? (i.short ?? i.label) : i.label
});

const BASE_WORDS: Partial<Record<AnyRole, string>> = {
	admin: 'Admin',
	coordinator: 'AV leader',
	volunteer: 'Team member',
	editor: 'Editor',
	viewer: 'Church staff',
	worship: 'Worship team',
	worshipLead: 'Worship leader',
	creativeLead: 'Creative leader',
	youthCreator: 'Youth social member',
	youthApprover: 'Youth social leader'
};

/** Role words for the header of a preview: the base role, extra grants and one line per team. */
export function whoWords(roles: readonly AnyRole[]): string[] {
	const out: string[] = [];
	for (const key of ['admin', 'coordinator', 'volunteer'] as const) {
		if (roles.includes(key)) {
			out.push(BASE_WORDS[key]!);
			break;
		}
	}
	for (const key of ['editor', 'viewer'] as const)
		if (roles.includes(key)) out.push(BASE_WORDS[key]!);
	// One entry per team, at the highest level held.
	const level = new Map<TeamId, 'member' | 'lead'>();
	for (const r of roles) {
		const p = parseTeamRole(r);
		if (p && (p.level === 'lead' || !level.has(p.team))) level.set(p.team, p.level);
	}
	for (const t of TEAM_IDS) {
		const l = level.get(t);
		if (l)
			out.push(
				l === 'lead'
					? `${TEAM_LABELS[t]} leader`
					: `${TEAM_LABELS[t]} ${LEVEL_LABELS[l].toLowerCase()}`
			);
	}
	// Old grant strings that have no team role yet (nothing else says it): keep their words.
	if (!out.length) out.push(roleLabel(roles));
	return out;
}

const MODULE_TITLES: Record<ModuleId, string> = {
	greeting: 'Welcome line',
	next: 'Your next Sunday',
	creative: 'Shoots, posts, reviews, kit and field card (in the Creative workspace)',
	resume: 'Pick up where you left off',
	note: 'A note for the team',
	'new-since': 'New since your last visit',
	'team-week': 'Your team this week',
	together: 'This month, together',
	pray: 'Pray now (with the Daily Office turned on)',
	faith: 'Today’s reading',
	invite: 'Invite someone',
	help: "Something's wrong?",
	'set-up': 'Get set up',
	chat: 'Chat: what is waiting for you',
	places: 'Go to: a tile for every place in their menu',
	'shoot-day': 'Shoot day (when they hold a spot on a shoot)',
	'sunday-eve': 'Tomorrow (the evening before a service)',
	'sunday-arrive': 'Today (arriving)',
	'sunday-during': 'On now (during a service)',
	'sunday-after': 'Thank you (after a service)'
};

/** The home modules for this person's persona, in order, leaving out ones not built yet. */
function homeFor(
	roles: readonly AnyRole[],
	settings: PreviewSettings
): { persona: Persona; modules: PreviewHomeModule[] } | null {
	if (!can(roles, 'team.enter')) return null;
	const persona = personaOf({ rota: settings.rota ?? '', roles, teams: settings.teams ?? [] });
	const modules = ORDERS[persona]
		.filter((id) => defOf(id))
		.map((id) => ({ id, title: MODULE_TITLES[id] }));
	return { persona, modules };
}

/** The frame of every workspace these roles may enter, with Team focus on or off. */
export function framesFor(
	roles: readonly AnyRole[],
	settings: PreviewSettings,
	focusOn: boolean
): PreviewView[] {
	const views: PreviewView[] = [];
	const canTeam = can(roles, 'team.enter');
	const canWorship = can(roles, 'worship.enter');
	const canAdmin = can(roles, 'admin.enter');
	const items = (list: readonly NavItem[], bar = false) => list.map((i) => place(i, bar));

	if (canTeam || (!canWorship && roles.length)) {
		const f = focusNav({
			roles,
			focusOn,
			showEverything: settings.showEverything,
			youthOn: settings.youthOn,
			creativeSundays: settings.creativeSundays
		});
		const sections = f.sections.map((s) => ({ label: s.label, items: items(s.items) }));
		if (canTeam) {
			views.push({
				id: 'team',
				title: 'My Sundays',
				sections,
				bar: items(f.bar, true),
				more: items(f.more),
				other: items(f.other),
				focused: f.focused
			});
		} else if (f.sections.length) {
			// Church staff and editors off the rota: the guide places, as HubNav draws them. A
			// focused guest keeps the bar to three places and Overview leads More.
			const overview: PreviewPlace[] = canAdmin ? [{ href: '/admin', label: 'Overview' }] : [];
			views.push({
				id: 'guest',
				title: 'Read',
				sections,
				bar: f.focused ? items(f.bar, true) : [...overview, ...items(f.bar, true)],
				more: f.focused ? [...overview, ...items(f.more)] : items(f.more),
				other: items(f.other),
				focused: f.focused
			});
		}
	}
	if (canWorship) {
		// The Worship workspace's Lead group (lead-nav.ts worshipLeadGroups), as the frame draws it:
		// a headed section in the sidebar and one more place, Lead, in the phone bar.
		const lead = worshipLeadGroups(roles).map((x) => ({
			href: x.href,
			label: x.label,
			detail: x.tabs.length > 1 ? x.tabs.map((t) => t.label).join(', ') : undefined
		}));
		views.push({
			id: 'worship',
			title: 'Worship',
			sections: [
				...NAV_SECTIONS.map((s) => ({
					label: s.label,
					items: items(worshipItemsFor(roles, false).filter((i) => i.section === s.id))
				})),
				{ label: 'Lead', items: lead }
			].filter((s) => s.items.length),
			bar: [
				...items(worshipBar(worshipItemsFor(roles, false)), true),
				...(lead.length ? [{ href: lead[0].href, label: 'Lead' }] : [])
			],
			more: items(
				worshipItemsFor(roles, false).filter(
					(i) => !worshipBar(worshipItemsFor(roles, false)).includes(i)
				)
			),
			other: [],
			focused: false
		});
	}
	if (canAdmin) {
		const groups = adminGroupsFor(roles);
		if (groups.length) {
			const g = (list: typeof groups): PreviewPlace[] =>
				list.map((x) => ({
					href: x.href,
					label: x.label,
					detail: x.tabs.length > 1 ? x.tabs.map((t) => t.label).join(', ') : undefined
				}));
			views.push({
				id: 'admin',
				title: can(roles, 'rota.read') ? 'Leaders' : 'Editing',
				sections: [
					{ label: 'Run the team', items: g(groups.filter((x) => x.section === 'run')) },
					{ label: 'Manage', items: g(groups.filter((x) => x.section === 'manage')) }
				].filter((s) => s.items.length),
				bar: g(groups.slice(0, 3)),
				more: g(groups.slice(3)),
				other: [],
				focused: false
			});
		}
	}
	return views;
}

/** Everything the preview shows for one set of roles. Pure; never reads a person or a date. */
export function previewFor(allRoles: readonly AnyRole[], settings: PreviewSettings): Preview {
	// While the Youth account setting is off every youth page is a 404, so a youth role opens
	// nothing: leave those roles out, as `rolesOf` does for the team roles.
	const roles = settings.youthOn
		? allRoles
		: allRoles.filter((r) => !isYouthGrantRole(r) && !(isTeamRole(r) && isYouthTeamRole(r)));
	const views = framesFor(roles, settings, false);
	return {
		who: whoWords(roles),
		views,
		focus: framesFor(roles, settings, true),
		showsEverything: showEverythingFor(roles, settings.showEverything),
		live: settings.teamFocusOn === true,
		home: homeFor(roles, settings),
		can: canWords(roles),
		empty: views.length === 0
	};
}
