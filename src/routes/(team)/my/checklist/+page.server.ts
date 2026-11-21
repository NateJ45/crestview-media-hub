// My checklist: the role checklists for one Sunday. Ticks are saved through ./ticks
// (and queued on the phone while offline); without scripts the form posts here.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { applyTicks, cleanOp, loadChecklist } from '#lib/server/team-ticks.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	return {
		checklist: await loadChecklist(env.DB, locals.rota!, todayIso(), url.searchParams.get('id'))
	};
};

export const actions: Actions = {
	/** No-script fallback: one tick or untick per post. */
	tick: async ({ locals, request }) => {
		const f = await request.formData();
		const op = cleanOp({
			serviceId: f.get('serviceId'),
			step: f.get('step'),
			ticked: f.get('ticked') === '1',
			at: new Date().toISOString()
		});
		if (!op) return fail(400, { message: 'That tick could not be saved.' });
		const r = await applyTicks(env.DB, locals.rota!, [op]);
		if (!r.applied) return fail(400, { message: 'That step is not on your checklist.' });
		return { saved: true };
	}
};
