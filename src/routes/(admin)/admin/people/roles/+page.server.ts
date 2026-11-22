// Roles: admins give someone on the rota an extra role (editor or church staff) or take it
// away again. The Sheet's roles (Setup C10 coordinators, ADMIN_EMAILS admins) show beside
// them but are changed in the Sheet and the secret, never here. Every action re-checks.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { isEligible, isGrantRole, parseCoordinators, parseEmails } from '#lib/server/access.js';
import { getMeta, listPeople } from '#lib/server/db.js';
import { grantRole, listGrants, revokeGrant } from '#lib/server/role-grants.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'roles.manage', url);
	depends('rota:data');
	const [people, meta, grants] = await Promise.all([
		listPeople(env.DB),
		getMeta(env.DB),
		listGrants(env.DB)
	]);
	const coordinators = parseCoordinators(meta?.setup?.coordinators);
	const admins = parseEmails(env.ADMIN_EMAILS);
	const onRota = people.filter(isEligible);
	const byRota = new Map(onRota.map((p) => [p.rota.trim().toLowerCase(), p.rota]));
	const byEmail = new Map(onRota.map((p) => [p.email.trim().toLowerCase(), p.rota]));
	const nameOf = (g: { kind: string; subject: string }) =>
		(g.kind === 'rota' ? byRota.get(g.subject) : byEmail.get(g.subject)) ?? null;
	return {
		people: onRota.map((p) => ({
			rota: p.rota,
			// Roles from the Sheet and the ADMIN_EMAILS secret (shown, not changed here).
			sheet: admins.includes(p.email.trim().toLowerCase())
				? ('admin' as const)
				: coordinators.includes(p.rota.trim().toLowerCase())
					? ('coordinator' as const)
					: null
		})),
		grants: grants.map((g) => ({
			id: g.id,
			role: g.role,
			// Who it is for: the rota name, or (for an email grant) the email, if nobody matches.
			name: nameOf(g),
			subject: g.kind === 'email' ? g.subject : null,
			grantedBy: g.grantedBy,
			grantedAt: g.grantedAt,
			revokedBy: g.revokedBy,
			revokedAt: g.revokedAt
		}))
	};
};

export const actions: Actions = {
	grant: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const form = await request.formData();
		const person = String(form.get('person') ?? '').trim();
		const role = form.get('role');
		if (!isGrantRole(role)) return fail(400, { message: 'Choose Editor or Church staff.' });
		// Only someone who can sign in (On rota on the Roster) may be given a role.
		const people = await listPeople(env.DB);
		const match = people.find(
			(p) => isEligible(p) && p.rota.trim().toLowerCase() === person.toLowerCase()
		);
		if (!match) return fail(400, { message: 'Choose someone from the list.' });
		const r = await grantRole(env.DB, { subject: match.rota, kind: 'rota', role }, rota);
		if (!r.ok) {
			return fail(r.reason === 'exists' ? 409 : 400, {
				message:
					r.reason === 'exists'
						? `${match.rota} already has that role.`
						: 'That did not work. Try again.'
			});
		}
		return {
			ok: true,
			message: `${match.rota} is now ${role === 'editor' ? 'an editor' : 'church staff'}.`
		};
	},
	revoke: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0) return fail(400, { message: 'No role given.' });
		const ok = await revokeGrant(env.DB, id, rota);
		return ok
			? { ok: true, message: 'Role taken away. It stays in the history below.' }
			: fail(404, { message: 'That role has already been taken away. Reload the page.' });
	}
};
