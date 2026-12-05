// In-app problem report (replaces the "something went wrong on Sunday" Google Form).
// Off (404) unless FORMS_IN_APP is "on". Any rota person may send one; `by` is the session.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { addDays, getMeta, servicesInRange, todayIso } from '#lib/server/db.js';
import {
	OTHER_DAY,
	PROBLEM_DAYS_AHEAD,
	PROBLEM_DAYS_BACK,
	STREAM_ANSWERS,
	problemDays,
	problemPayload,
	problemServices,
	resultMessage,
	sendForm
} from '#lib/server/forms.js';
import { formsDeps, requireFormsOn } from '#lib/server/forms-route.js';
import { prefillFor } from '#lib/server/chat-prefill.js';
import { requireRole } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

async function context() {
	const today = todayIso();
	const [meta, rows] = await Promise.all([
		getMeta(env.DB),
		servicesInRange(env.DB, addDays(today, -PROBLEM_DAYS_BACK), addDays(today, PROBLEM_DAYS_AHEAD))
	]);
	return { days: problemDays(rows, today), services: problemServices(meta?.setup) };
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireFormsOn();
	depends('rota:data');
	const ctx = await context();
	// ?id= (from a Sunday's checklist) pre-selects that day when it is on the list.
	const id = url.searchParams.get('id') ?? '';
	return {
		...ctx,
		otherDay: OTHER_DAY,
		streamAnswers: [...STREAM_ANSWERS],
		day: ctx.days.some((d) => d.id === id) ? id : '',
		// A chat message's "Report a fault": its words for "What happened?" (chat-prefill.ts).
		prefill: await prefillFor(locals, url)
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
			day: text('day'),
			service: text('service'),
			what: text('what'),
			stream: text('stream'),
			anonymous: f.get('anonymous') === 'yes'
		};
		const r = await sendForm(formsDeps(), rota, problemPayload(rota, values, await context()));
		if (r.state === 'ok') return { sent: true as const };
		return fail(r.state === 'invalid' ? 400 : 409, {
			state: r.state,
			message: resultMessage(r),
			values
		});
	}
};
