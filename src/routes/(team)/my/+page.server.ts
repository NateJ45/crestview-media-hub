// My Sundays: the get-ready card for the next Sunday with a job, everything coming up,
// and the whole team for the next service day. Also "I'll be there" and its undo, which
// live in D1 only (nothing goes to the Sheet, nobody is emailed).
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { confirm, unconfirm } from '#lib/server/confirmations.js';
import { requireRole } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { loadMySundays, loadThisSunday } from '#lib/server/team-sundays.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('rota:data');
	const today = todayIso();
	const [sundays, team] = await Promise.all([
		loadMySundays(env.DB, locals.rota!, today),
		loadThisSunday(env.DB, locals.rota!, today)
	]);
	return { today, sundays, team };
};

export const actions: Actions = {
	// The person is always the signed-in one, never a form field.
	confirm: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const id = String((await request.formData()).get('id') ?? '');
		const r = await confirm(env.DB, rota, id, todayIso(), 'app');
		if (!r.ok) return fail(409, { id, message: r.message });
		return { id, confirmed: true, message: r.message };
	},
	unconfirm: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const id = String((await request.formData()).get('id') ?? '');
		const r = await unconfirm(env.DB, rota, id);
		return { id, confirmed: false, message: r.message };
	}
};
