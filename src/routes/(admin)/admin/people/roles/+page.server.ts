// Roles: admins give someone an extra role (editor or church staff) or take it away again.
// Someone on the Roster is chosen from the list; someone off the rota (the pastors, other
// church staff) is added by name and email, which is what lets them sign in. The Sheet's
// roles (Setup C10 coordinators, ADMIN_EMAILS admins) show beside them but are changed in
// the Sheet and the secret, never here. Every action re-checks.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { isGrantRole } from '#lib/server/access.js';
import { getMeta, listPeople } from '#lib/server/db.js';
import { grantRole, listGrants, revokeGrant } from '#lib/server/role-grants.js';
import { requireCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import {
	addPerson,
	ROLE_SAID,
	YOUTH_OFF_WORDS,
	rolesScreen,
	signInTimes
} from '#lib/server/roles-screen.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'roles.manage', url);
	depends('rota:data');
	const [people, meta, grants, signIns, youthOn] = await Promise.all([
		listPeople(env.DB),
		getMeta(env.DB),
		listGrants(env.DB),
		signInTimes(env.DB),
		youthAccountOn(env.DB)
	]);
	return rolesScreen(people, meta?.setup?.coordinators, env.ADMIN_EMAILS, grants, signIns, youthOn);
};

export const actions: Actions = {
	grant: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const form = await request.formData();
		const person = String(form.get('person') ?? '').trim();
		const role = form.get('role');
		if (!isGrantRole(role)) return fail(400, { message: 'Choose a role.' });
		// Anyone on the list: On rota, or named as a coordinator or admin, whatever their status.
		const [people, meta] = await Promise.all([listPeople(env.DB), getMeta(env.DB)]);
		const screen = rolesScreen(people, meta?.setup?.coordinators, env.ADMIN_EMAILS, []);
		const match = screen.people.find((p) => p.rota.toLowerCase() === person.toLowerCase());
		if (!match) return fail(400, { message: 'Choose someone from the list.' });
		const r = await grantRole(env.DB, { subject: match.rota, kind: 'rota', role }, rota);
		if (!r.ok && r.reason === 'youth-off') return fail(400, { message: YOUTH_OFF_WORDS });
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
			message: `${match.rota} is now ${ROLE_SAID[role]}.`
		};
	},
	add: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const form = await request.formData();
		const r = await addPerson(
			env.DB,
			{ name: form.get('name'), email: form.get('email'), role: form.get('role') },
			rota
		);
		return r.ok
			? { ok: true, add: true, message: r.message }
			: fail(r.status, { add: true, message: r.message });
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
