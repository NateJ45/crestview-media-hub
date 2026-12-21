// The person's checklist for one Sunday, from an email link: tick steps without signing in.
// A tick can only land for the token's person and row (applyTicks checks the job and the step).
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { audit } from '#lib/server/db.js';
import { openGo } from '#lib/server/go-pages.js';
import { readForm, UNREADABLE_POST } from '#lib/server/read-form.js';
import { rowNow } from '#lib/server/team-actions.js';
import { applyTicks, cleanOp, loadChecklist } from '#lib/server/team-ticks.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params, locals }) => {
	const o = await openGo({ env, rota: locals.rota }, 'checklist', params.token);
	if (o.state === 'expired') return { state: 'expired' as const, viewer: o.viewer };
	if (o.state === 'gone') return { state: 'gone' as const, viewer: o.viewer, words: o.words };
	const { p, today } = o;
	const c = await loadChecklist(env.DB, p.person, today, p.service);
	// loadChecklist falls back to their next Sunday; this link is for one row only.
	if (!c.card || c.card.id !== p.service) {
		return {
			state: 'gone' as const,
			viewer: o.viewer,
			words: await rowNow(env.DB, p.service, p.person)
		};
	}
	return { state: 'ok' as const, viewer: o.viewer, name: p.person, checklist: c };
};

export const actions: Actions = {
	/** One tick or untick per post (works without scripts; enhanced with them). */
	tick: async ({ params, locals, request }) => {
		const o = await openGo({ env, rota: locals.rota }, 'checklist', params.token);
		if (o.state !== 'ok') return fail(403, { message: 'This link has run out.' });
		const f = await readForm(request);
		if (!f) return fail(400, { message: UNREADABLE_POST });
		const op = cleanOp({
			serviceId: o.p.service,
			step: f.get('step'),
			ticked: f.get('ticked') === '1',
			at: new Date().toISOString()
		});
		if (!op) return fail(400, { message: 'That tick could not be saved.' });
		const r = await applyTicks(env.DB, o.p.person, [op]);
		if (!r.applied) return fail(400, { message: 'That step is not on your checklist.' });
		await audit(env.DB, o.p.person, 'go:ticks', {
			id: o.p.service,
			step: op.step,
			ticked: op.ticked
		});
		return { saved: true };
	}
};
