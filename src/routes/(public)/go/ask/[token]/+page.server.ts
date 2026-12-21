// "Can you cover?" from the email (docs/REFERENCE.md "Member emails", server/ask-link.ts). A GET
// only shows the ask. The page's POST answers it through the same path as My Sundays, so the claim,
// the "expected empty" write and the 48-hour expiry all hold. No sign-in; the token names one ask:
// a leader's, or one that came from "I can't make it, but they could" on the AV rota, in the band or in
// the choir (suggested-asks.ts). An ask that is not needed any more says so and changes nothing.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { longDate } from '#lib/team.js';
import { verifyAskToken } from '#lib/server/ask-link.js';
import { advanceAfterAnswer } from '#lib/server/cover-cascade.js';
import { todayIso } from '#lib/server/db.js';
import { readForm, UNREADABLE_POST } from '#lib/server/read-form.js';
import { queuePush } from '#lib/server/push-run.js';
import { answerRequest } from '#lib/server/requests.js';
import { answerWorshipAsk, askView, factRows, findAsk } from '#lib/server/suggested-asks.js';
import { teamDeps } from '#lib/server/team-env.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

async function askFor(token: string) {
	const id = await verifyAskToken(env.LINK_SECRET, token);
	return id ? findAsk(env.DB, id) : null;
}

export const load: PageServerLoad = async ({ params, url }) => {
	const ask = await askFor(params.token);
	if (!ask) return { state: 'bad' as const };
	const { closed, facts } = await askView(env.DB, ask);
	const suggested = 'worship' in ask || !!ask.av.suggested_by;
	if (!facts && !closed) return { state: 'bad' as const };
	return {
		state: closed ? ('closed' as const) : ('open' as const),
		job: facts?.part ?? '',
		day: facts ? longDate(facts.date) : '',
		lead: url.searchParams.get('a') === 'no' ? ('no' as const) : ('yes' as const),
		closed,
		choir: 'worship' in ask && ask.worship.kind === 'choir',
		facts: suggested && facts ? factRows(facts) : null
	};
};

export const actions: Actions = {
	answer: async ({ params, request }) => {
		const ask = await askFor(params.token);
		if (!ask) return fail(403, { message: 'This link does not work. Ask a leader.' });
		const form = await readForm(request);
		if (!form) return fail(400, { message: UNREADABLE_POST });
		const answer = form.get('answer') === 'yes' ? 'yes' : 'no';
		if ('worship' in ask) {
			const r = await answerWorshipAsk(env.DB, ask.worship.id, answer);
			const data = { message: r.message, done: r.ok };
			return r.ok ? data : fail(409, data);
		}
		const { id, asked } = ask.av;
		const r = await answerRequest(teamDeps(), asked, id, answer, todayIso());
		if (r.ok) {
			const next = await advanceAfterAnswer(env.DB, id);
			if (next.length) queuePush(next);
		}
		const data = { message: r.message, done: r.ok };
		return r.ok ? data : fail(409, data);
	}
};
