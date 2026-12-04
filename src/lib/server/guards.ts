// The server guards every layout, load and action runs. They throw SvelteKit's redirect or error.
// Layout loads do not cover form actions or +server.ts files, so those call a guard too.
import { error, redirect } from '@sveltejs/kit';
import { CAPABILITIES, guard, guardCan, landingFor, type Capability, type Role } from './access.js';

function who(locals: App.Locals) {
	return {
		user: locals.user!,
		rota: locals.rota!,
		role: locals.role!,
		myRoles: locals.roles,
		shared: locals.shared
	};
}

export function requireRole(locals: App.Locals, needed: Role, url: URL) {
	// Church staff and editors off the rota have no Sundays: send them to their own page.
	if (locals.role === 'guest' && needed !== 'guest') {
		redirect(303, landingFor({ role: locals.role, roles: locals.roles }));
	}
	const g = guard({ role: locals.role }, needed, url);
	if (!g.ok) {
		if (g.status === 303) redirect(303, g.location);
		error(403, 'This part is for leaders.');
	}
	return who(locals);
}

/** The one check for anything a capability decides (CAPABILITIES in access.ts). */
export function requireCan(locals: App.Locals, capability: Capability, url: URL) {
	const g = guardCan({ role: locals.role, roles: locals.roles }, capability, url);
	if (!g.ok) {
		if (g.status === 303) redirect(303, g.location);
		// A capability only admins hold: the refusal says so, and the error pages word it for the
		// hub's admins instead of "leaders only" (docs/DESIGN.md "Error pages").
		const only = CAPABILITIES[capability].every((r) => r === 'admin');
		if (only) error(403, { message: "This part is for the hub's admins.", adminOnly: true });
		error(403, 'This part is not open to you. Ask an admin if you think it should be.');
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
