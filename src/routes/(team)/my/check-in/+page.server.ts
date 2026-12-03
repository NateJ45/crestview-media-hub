// In-app check-in (replaces the quarterly Google Form): services, how often, how to reach you,
// away dates. Off (404) unless FORMS_IN_APP is "on". `by` is the session, never a field.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { getMeta, listPeople, servicesInRange, todayIso } from '#lib/server/db.js';
import {
	CHECK_IN_LAST_DAY,
	OFTEN,
	checkInDates,
	checkInDefaults,
	checkInPayload,
	resultMessage,
	sendForm,
	type CheckInContext
} from '#lib/server/forms.js';
import { formsDeps, requireFormsOn } from '#lib/server/forms-route.js';
import { requireRole } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

async function context(): Promise<CheckInContext> {
	const today = todayIso();
	const [meta, rows] = await Promise.all([
		getMeta(env.DB),
		servicesInRange(env.DB, today, CHECK_IN_LAST_DAY)
	]);
	return {
		servicesChoices: meta?.choices?.services ?? [],
		contactChoices: meta?.choices?.contact ?? [],
		dates: checkInDates(rows, today)
	};
}

export const load: PageServerLoad = async ({ locals, depends }) => {
	requireFormsOn();
	depends('rota:data');
	const [ctx, people] = await Promise.all([context(), listPeople(env.DB)]);
	const me = people.find((p) => p.rota === locals.rota);
	return {
		often: OFTEN,
		...ctx,
		defaults: checkInDefaults(me, ctx)
	};
};

export const actions: Actions = {
	default: async ({ locals, request, url }) => {
		// Layouts do not guard form actions: only a signed-in rota person may send this.
		const { rota } = requireRole(locals, 'volunteer', url);
		requireFormsOn();
		const f = await request.formData();
		const text = (k: string) => String(f.get(k) ?? '');
		const values = {
			services: text('services'),
			often: text('often'),
			contact: text('contact'),
			away: f.getAll('away').map(String),
			later: text('later'),
			phone: text('phone'),
			note: text('note')
		};
		const r = await sendForm(formsDeps(), rota, checkInPayload(rota, values, await context()));
		if (r.state === 'ok') return { sent: true as const };
		return fail(r.state === 'invalid' ? 400 : 409, {
			state: r.state,
			message: resultMessage(r),
			values
		});
	}
};
