// The "Get set up" card's form actions (first-run.ts). No page of its own: a visit goes back
// to My Sundays. `step` ticks one step and, with `next` (a same-origin path), goes there:
// "Open your learning path" works without scripts. The person is always locals.rota.
import { fail, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { isFirstRunStep } from '#lib/first-run.js';
import { dismissFirstRun, markStep } from '#lib/server/first-run.js';
import { requireCan } from '#lib/server/guards.js';
import { safeNext } from '#lib/theme.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => redirect(303, '/my');

export const actions: Actions = {
	step: async ({ locals, request, url }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		const f = await request.formData();
		const step = f.get('step');
		if (!isFirstRunStep(step)) return fail(400, { message: 'That step is not on the list.' });
		const state = await markStep(env.DB, rota, step);
		const next = String(f.get('next') ?? '');
		if (next) redirect(303, safeNext(next));
		return { firstRun: state };
	},
	dismiss: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		await dismissFirstRun(env.DB, rota);
		return { dismissed: true };
	}
};
