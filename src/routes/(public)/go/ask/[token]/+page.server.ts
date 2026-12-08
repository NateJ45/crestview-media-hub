// "Can you cover?" from the email (docs/REFERENCE.md "Member emails", server/ask-link.ts). A GET
// only shows the ask. The page's POST answers it through the same path as My Sundays, so the claim,
// the "expected empty" write and the 48-hour expiry all hold. No sign-in; the token names one ask.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { SLOT_INFO } from '#lib/admin-info.js';
import type { SlotKey } from '#lib/rota-types.js';
import { longDate } from '#lib/team.js';
import { verifyAskToken } from '#lib/server/ask-link.js';
import { advanceAfterAnswer } from '#lib/server/cover-cascade.js';
import { getService, todayIso } from '#lib/server/db.js';
import { queuePush } from '#lib/server/push-run.js';
import { answerRequest } from '#lib/server/requests.js';
import { teamDeps } from '#lib/server/team-env.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

async function askFor(token: string) {
	const id = await verifyAskToken(env.LINK_SECRET, token);
	if (!id) return null;
	return await env.DB.prepare(
		`SELECT id, service_id, slot, asked, status, expires_at FROM slot_requests WHERE id = ?`
	)
		.bind(id)
		.first<{
			id: string;
			service_id: string;
			slot: SlotKey;
			asked: string;
			status: string;
			expires_at: string;
		}>();
}

export const load: PageServerLoad = async ({ params, url }) => {
	const ask = await askFor(params.token);
	const service = ask ? await getService(env.DB, ask.service_id) : null;
	if (!ask || !service) return { state: 'bad' as const };
	return {
		state:
			ask.status === 'open' && ask.expires_at > new Date().toISOString()
				? ('open' as const)
				: ('closed' as const),
		job: SLOT_INFO[ask.slot].job,
		day: longDate(service.date),
		lead: url.searchParams.get('a') === 'no' ? ('no' as const) : ('yes' as const)
	};
};

export const actions: Actions = {
	answer: async ({ params, request }) => {
		const ask = await askFor(params.token);
		if (!ask) return fail(403, { message: 'This link does not work. Ask a leader.' });
		const answer = (await request.formData()).get('answer') === 'yes' ? 'yes' : 'no';
		const r = await answerRequest(teamDeps(), ask.asked, ask.id, answer, todayIso());
		if (r.ok) {
			const next = await advanceAfterAnswer(env.DB, ask.id);
			if (next.length) queuePush(next);
		}
		const data = { message: r.message, done: r.ok };
		return r.ok ? data : fail(409, data);
	}
};
