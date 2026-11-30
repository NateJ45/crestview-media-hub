// Feedback about the hub: a simple triage list (new, noted, done), archive never delete.
// Every load and action checks feedback.triage. Nothing here sends anything.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { listFeedback, setFeedbackArchived, setFeedbackState } from '#lib/server/feedback.js';
import { requireCan } from '#lib/server/guards.js';
import { tourCounts } from '#lib/server/tours.js';
import { can } from '#lib/capabilities.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'feedback.triage', url);
	return {
		items: await listFeedback(env.DB),
		// Counts only, never who.
		tourCounts: can(locals.roles, 'tours.counts') ? await tourCounts(env.DB) : null
	};
};

export const actions: Actions = {
	state: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'feedback.triage', url);
		const f = await request.formData();
		const r = await setFeedbackState(env.DB, String(f.get('id') ?? ''), f.get('state'), rota);
		return r.ok ? { ok: true } : fail(r.status, { message: r.message });
	},
	archive: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'feedback.triage', url);
		const f = await request.formData();
		const r = await setFeedbackArchived(
			env.DB,
			String(f.get('id') ?? ''),
			f.get('archived') === '1',
			rota
		);
		return r.ok ? { ok: true, message: r.message } : fail(r.status, { message: r.message });
	}
};
