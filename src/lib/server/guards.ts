// The server guards every layout, load and action runs. They throw SvelteKit's redirect or error.
// Layout loads do not cover form actions or +server.ts files, so those call a guard too.
import { error, redirect } from '@sveltejs/kit';
import {
	ACTING_ROLE,
	CAPABILITIES,
	can,
	guard,
	guardCan,
	landingFor,
	mayLead,
	mayView,
	type Capability,
	type LeaderTeam,
	type Role
} from './access.js';
import { reachesAll } from '#lib/team-reach.js';
import { shutTo } from './guest-pages.js';

function who(locals: App.Locals) {
	return {
		user: locals.user!,
		rota: locals.rota!,
		role: locals.role!,
		myRoles: locals.roles,
		shared: locals.shared
	};
}

/** The calm refusal for a page a guardian may not use while looking at a child's hub. */
export function actingRefusal(rota: string | null): string {
	const first = (rota ?? '').trim().split(/\s+/)[0] || 'They';
	return `${first} can do this when they sign in themselves: "My guardian gets my emails" on the sign-in page.`;
}

/**
 * Refuses an action a guardian may never do for a child (an exam, a lesson check): the child does
 * those themselves. Nothing happens, nothing is stored. Call it first in the action.
 */
export function requireNotActing(locals: App.Locals): void {
	if (locals.actor) error(403, actingRefusal(locals.rota));
}

export function requireRole(locals: App.Locals, needed: Role, url: URL) {
	// Church staff and editors off the rota have no Sundays: send them to their own page.
	if (locals.role === 'guest' && needed !== 'guest') {
		// With one line saying why on the page they land on (`?shut=`), never a silent bounce; `/my`
		// is everyone's door after sign-in, so it carries no reason.
		const to = landingFor({ role: locals.role, roles: locals.roles });
		redirect(303, url.pathname === '/my' || to === '/welcome' ? to : shutTo(to));
	}
	const g = guard({ role: locals.role }, needed, url);
	if (!g.ok) {
		if (g.status === 303) redirect(303, g.location);
		error(403, 'This part is for leaders.');
	}
	return who(locals);
}

/** The one check for anything a capability decides (CAPABILITIES in access.ts). */
export function requireCan(locals: App.Locals, capability: Capability, url: URL, team?: string) {
	const g = guardCan({ role: locals.role, roles: locals.roles }, capability, url, team);
	if (!g.ok) {
		if (g.status === 303) redirect(303, g.location);
		// A guardian looking at a child's hub, and the child could do this themselves: say so calmly.
		if (locals.actor) {
			const own = guardCan(
				{ role: locals.role, roles: locals.roles.filter((r) => r !== ACTING_ROLE) },
				capability,
				url,
				team
			);
			if (own.ok) error(403, actingRefusal(locals.rota));
		}
		// A capability only admins hold: the refusal says so, and the error pages word it for the
		// hub's admins instead of "leaders only" (docs/DESIGN.md "Error pages").
		const only = CAPABILITIES[capability].every((r) => r === 'admin');
		if (only) error(403, { message: "This part is for the hub's admins.", adminOnly: true });
		error(403, 'This part is not open to you. Ask an admin if you think it should be.');
	}
	return who(locals);
}

/**
 * For things every team shares (the services, the places, a date's numbers): the capability, held
 * for every team. A leader whose capability comes only from a team added in the hub is refused
 * (team-reach.ts), whatever row they name.
 */
export function requireShared(locals: App.Locals, capability: Capability, url: URL) {
	const me = requireCan(locals, capability, url);
	if (!reachesAll(locals.roles, capability))
		error(403, 'Every team shares this, so an AV, Creative or Worship leader changes it.');
	return me;
}

/**
 * The check for a team's leader page or action (docs/CREATIVE-SPLIT-PLAN.md "The leader model"):
 * a lead of `team` (an admin leads every team), and, when given, the capability for that team.
 * Anyone else, a lead of another team included, gets the same plain 404, so a page never says
 * which team's work it holds. No session: sign in first.
 */
export function requireLead(
	locals: App.Locals,
	team: LeaderTeam,
	url: URL,
	capability?: Capability
) {
	if (!locals.role) {
		const g = guard({ role: null }, 'volunteer', url);
		if (!g.ok && g.status === 303) redirect(303, g.location);
	}
	// A pastor passes only a read guard (a capability whose row names `pastor`): a guard with no
	// capability, or a write one, stays the team's leads' (mayView, docs/REFERENCE.md "Accounts").
	const reads = !!capability && (CAPABILITIES[capability] as readonly string[]).includes('pastor');
	const allowed = reads ? mayView(locals, team) : mayLead(locals, team);
	if (!allowed || (capability && !can(locals.roles, capability, team))) {
		error(404, 'Not found');
	}
	return who(locals);
}

/** Any one of several capabilities is enough (the first one explains a refusal). */
export function requireAnyCan(locals: App.Locals, capabilities: Capability[], url: URL) {
	for (const c of capabilities) {
		if (guardCan({ role: locals.role, roles: locals.roles }, c, url).ok) return who(locals);
	}
	return requireCan(locals, capabilities[0], url);
}

/**
 * The Academy's course pages: anyone with the guides, the worship and Creative teams off the
 * rota (`academy.guest`), and a youth creator or approver (`social.youth.make`; the team layout
 * also checks the youth switch). What each may open inside is courseVisibleTo.
 */
export function requireAcademy(locals: App.Locals, url: URL) {
	return requireAnyCan(locals, ['guides.read', 'academy.guest', 'social.youth.make'], url);
}
