// In-app problem report ("something went wrong on Sunday").
// Off (404) unless FORMS_IN_APP is "on". Any rota person may send one; `by` is the session.
import { serviceName } from '#lib/catalog.js';
import { currentService, dayServices } from '#lib/day-services.js';
import { specialName } from '#lib/service-words.js';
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
	// A report on the day itself starts with today and the service on now (flow audit round 2).
	const todays = rows.filter((r) => r.date === today);
	const now = currentService(new Date(), dayServices(todays, meta?.setup));
	const row = todays.find((r) => dayServices([r], meta?.setup).some((s) => s.name === now?.name));
	return {
		days: problemDays(rows, today),
		services: problemServices(
			meta?.setup,
			todays.filter((r) => r.special).map((r) => specialName(r.note))
		),
		today:
			now && row
				? { day: row.id, service: now.special ? now.name : `${serviceName(now.name)} service` }
				: null
	};
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireFormsOn();
	depends('rota:data');
	const ctx = await context();
	// ?id= (from a Sunday's checklist) pre-selects that day when it is on the list; with none,
	// today's service day is picked, and today's service with it.
	const id = url.searchParams.get('id') ?? '';
	const day = ctx.days.some((d) => d.id === id) ? id : (ctx.today?.day ?? '');
	return {
		days: ctx.days,
		services: ctx.services,
		otherDay: OTHER_DAY,
		streamAnswers: [...STREAM_ANSWERS],
		day,
		service: day && day === ctx.today?.day ? ctx.today.service : '',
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
