// "What this person sees" (docs/TEAMS-PLAN.md, the Roles screen). A pure function over a
// person's roles and the hub settings that returns the frame they would get: the sidebar's
// sections and items, the phone bar's places and its More rows for every workspace they may
// enter, and the plain list of what their roles let them do. It asks the SAME functions the
// real frame asks (`framePlan` in team.ts for the team, worship and guest frames,
// `adminGroupsFor` for the coordinator area, `can` for capabilities), so it cannot drift.
// Read only, nothing is sent, and it carries no contact detail: roles in, words out.
//
// Two slots are here for later steps and are empty or unchanged today:
// - `focus` (step 3): the frame as team focus orders it. Today it is the unfocused frame.
// - `home` (step 4): the home modules this person would get. Today null.
import { adminGroupsFor } from '#lib/admin-nav.js';
import { can, isYouthGrantRole, roleLabel, type AnyRole } from '#lib/capabilities.js';
import { canWords, type CanGroup } from '#lib/capability-words.js';
import { framePlan } from '#lib/team.js';
import {
	LEVEL_LABELS,
	TEAM_IDS,
	TEAM_LABELS,
	isTeamRole,
	isYouthTeamRole,
	parseTeamRole,
	type TeamId
} from '#lib/teams.js';

export interface PreviewSettings {
	/** The hub's Youth account setting: the youth places show only while it is on. */
	youthOn: boolean;
	/** The hub's Team focus setting (step 3 reads it; today it changes nothing). */
	teamFocusOn?: boolean;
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
}

export interface Preview {
	/** Short role words, strongest first: "Coordinator", "Creative lead", "AV member". */
	who: string[];
	/** The frame, whoever's teams: every workspace this person may enter. */
	views: PreviewView[];
	/** The frame as focus orders it (step 3). Today the same as `views`. */
	focus: PreviewView[];
	/** The home modules (step 4). Today null. */
	home: null;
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
	coordinator: 'Coordinator',
	volunteer: 'Media Team',
	editor: 'Editor',
	viewer: 'Church staff',
	worship: 'Worship team',
	worshipLead: 'Worship leader',
	creativeLead: 'Creative lead',
	youthCreator: 'Youth creator',
	youthApprover: 'Youth approver'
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
					? `${TEAM_LABELS[t]} lead`
					: `${TEAM_LABELS[t]} ${LEVEL_LABELS[l].toLowerCase()}`
			);
	}
	// Old grant strings that have no team role yet (nothing else says it): keep their words.
	if (!out.length) out.push(roleLabel(roles));
	return out;
}

/** The frame of every workspace these roles may enter, unfocused. */
export function framesFor(roles: readonly AnyRole[], settings: PreviewSettings): PreviewView[] {
	const views: PreviewView[] = [];
	const opts = { youthOn: settings.youthOn };
	const canTeam = can(roles, 'team.enter');
	const canWorship = can(roles, 'worship.enter');
	const section = (a: { label: string; items: readonly { href: string; label: string }[] }) => ({
		label: a.label,
		items: a.items.map((i) => place(i))
	});

	if (canTeam) {
		const p = framePlan(roles, 'team', opts);
		views.push({
			id: 'team',
			title: 'My Sundays',
			sections: p.areas.map(section),
			bar: p.bar.map((i) => place(i, true)),
			more: p.rest.map((i) => place(i))
		});
	}
	if (canWorship) {
		const p = framePlan(roles, 'worship', opts);
		views.push({
			id: 'worship',
			title: 'Worship',
			sections: p.areas.map(section),
			bar: p.bar.map((i) => place(i, true)),
			more: p.rest.map((i) => place(i))
		});
	}
	if (!canTeam && !canWorship) {
		const p = framePlan(roles, 'guest', opts);
		if (p.items.length) {
			views.push({
				id: 'guest',
				title: 'Read',
				sections: p.areas.map(section),
				bar: p.bar.map((i) => place(i, true)),
				more: []
			});
		}
	}
	if (can(roles, 'admin.enter')) {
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
				title: can(roles, 'rota.read') ? 'Coordinators' : 'Editing',
				sections: [
					{ label: 'Run the team', items: g(groups.filter((x) => x.section === 'run')) },
					{ label: 'Manage', items: g(groups.filter((x) => x.section === 'manage')) }
				].filter((s) => s.items.length),
				bar: g(groups.slice(0, 3)),
				more: g(groups.slice(3))
			});
		}
	}
	return views;
}

/**
 * Team focus (step 3) orders and hides navigation by the person's teams. Today there is no
 * focus, so this returns the unfocused frame untouched; step 3 changes this one function.
 */
export function focusFrames(
	views: PreviewView[],
	_roles: readonly AnyRole[],
	_settings: PreviewSettings
): PreviewView[] {
	return views;
}

/** Everything the preview shows for one set of roles. Pure; never reads a person or a date. */
export function previewFor(allRoles: readonly AnyRole[], settings: PreviewSettings): Preview {
	// While the Youth account setting is off every youth page is a 404, so a youth role opens
	// nothing: leave those roles out, as `rolesOf` does for the team roles.
	const roles = settings.youthOn
		? allRoles
		: allRoles.filter((r) => !isYouthGrantRole(r) && !(isTeamRole(r) && isYouthTeamRole(r)));
	const views = framesFor(roles, settings);
	return {
		who: whoWords(roles),
		views,
		focus: focusFrames(views, roles, settings),
		home: null,
		can: canWords(roles),
		empty: views.length === 0
	};
}
