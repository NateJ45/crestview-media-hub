// "This fixed it" / "Still broken" from a panic card: one fault with the card and the step
// reached. Called by PanicCards from wherever it is shown. The person is always
// `locals.rota`; the card's title comes from the server, never the request. Nothing goes to
// the Sheet and nobody is emailed.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { outcomeWords } from '#lib/panic.js';
import { requireCan } from '#lib/server/guards.js';
import { reportFault } from '#lib/server/faults.js';
import { loadPanicDeck } from '#lib/server/panic-cards.js';
import { queuePush } from '#lib/server/push-run.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const { rota } = requireCan(locals, 'faults.report', url);
	if (!request.headers.get('content-type')?.startsWith('application/json'))
		error(415, 'Send JSON.');
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const card = (await loadPanicDeck(env.DB)).cards.find((c) => c.slug === body?.card);
	if (!body || !card) return json({ message: 'That card is not there any more.' }, { status: 404 });

	const fixed = body.fixed === true;
	const raw = Number(body.step);
	const step = Number.isInteger(raw) && raw >= 1 && raw <= card.tries.length ? raw : null;
	const r = await reportFault(
		env.DB,
		rota,
		{
			// With one item on the card the fault is its; with several we do not guess.
			gearId: card.gear.length === 1 ? card.gear[0].id : null,
			card: card.slug,
			step,
			what: outcomeWords(card.title, { fixed, step }),
			stopping: !fixed && body.stopping === true ? 'yes' : 'no'
		},
		{ fixed }
	);
	if (!r.ok)
		return json(
			{ message: 'That did not log. Tell a coordinator in person.' },
			{ status: r.reason === 'limited' ? 429 : 400 }
		);
	if (!fixed && body.stopping === true) queuePush();
	return json({
		message: fixed
			? 'Good. It is noted, so we can see what keeps happening.'
			: `Logged for the coordinators. Nobody is emailed, so now grab ${card.grab.charAt(0).toLowerCase()}${card.grab.slice(1)}.`
	});
};
