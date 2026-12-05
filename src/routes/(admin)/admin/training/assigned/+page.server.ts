// Assigned learning, the leaders' side (docs/REFERENCE.md "Assigned learning"): give a course, a guide, a
// job path or a link to people, and see each person's place in calm words. The giver is always
// locals.rota; the people are Roster names checked on the server. Nothing here touches the
// Training tab, the rota, email or push.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { assignLearning, boardFor, catalogue, endAssignment } from '#lib/server/learning-assign.js';
import { todayIso } from '#lib/server/db.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'learning.assign', url);
	depends('rota:data');
	const [board, things] = await Promise.all([boardFor(env.DB), catalogue(env.DB)]);
	return { board, things, today: todayIso() };
};

export const actions: Actions = {
	give: async ({ locals, request, url }) => {
		const { rota } = requireCan(locals, 'learning.assign', url);
		const f = await request.formData();
		const r = await assignLearning(env.DB, {
			by: rota,
			kind: f.get('kind'),
			ref: f.get('ref'),
			to: f.getAll('to').filter((v): v is string => typeof v === 'string'),
			note: f.get('note'),
			due: f.get('due')
		});
		return r.ok ? { message: r.message } : fail(r.status, { message: r.message });
	},
	end: async ({ locals, request, url }) => {
		const { rota } = requireCan(locals, 'learning.assign', url);
		const id = String((await request.formData()).get('id') ?? '');
		const done = await endAssignment(env.DB, id, rota);
		return done
			? { message: 'Taken off their list.' }
			: fail(404, { message: 'Already taken off.' });
	}
};
