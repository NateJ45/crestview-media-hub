// My Sundays: the get-ready card for the next Sunday with a job, everything coming up,
// and the whole team for the next service day. Also "I'll be there" and its undo, which
// live in D1 only (nothing goes to the Sheet, nobody is emailed), and "Can you cover?":
// a coordinator's in-app ask, answered Yes (fills the slot through the Sheet) or No.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { confirm, unconfirm } from '#lib/server/confirmations.js';
import { requireRole } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { newsCard } from '#lib/server/announcements.js';
import { answerRequest, coverForPerson, myRequests } from '#lib/server/requests.js';
import { teamDeps } from '#lib/server/team-env.js';
import { loadMySundays, loadThisSunday } from '#lib/server/team-sundays.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('rota:data');
	const today = todayIso();
	const [sundays, team, requests, cover, news] = await Promise.all([
		loadMySundays(env.DB, locals.rota!, today),
		loadThisSunday(env.DB, locals.rota!, today),
		myRequests(env.DB, locals.rota!, today),
		coverForPerson(env.DB, locals.rota!, today),
		newsCard(env.DB, locals.rota!, locals.roles, today)
	]);
	return { today, sundays, team, requests, cover, news };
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
	},
	answer: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const f = await request.formData();
		const request_ = String(f.get('request') ?? '');
		const answer = f.get('answer') === 'yes' ? 'yes' : 'no';
		const r = await answerRequest(teamDeps(), rota, request_, answer, todayIso());
		const data = { request: request_, answer, filled: !!r.filled, message: r.message };
		return r.ok ? data : fail(409, data);
	}
};
