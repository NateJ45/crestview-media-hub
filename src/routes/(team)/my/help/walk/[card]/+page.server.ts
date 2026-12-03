// A guided fix (docs/DESIGN.md "Guided fixes"): one help card worked through a step at a time.
// The card comes from the same deck as /my/help, so the steps are the card's own, in order.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { loadPanicDeck } from '#lib/server/panic-cards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'gear.read', url);
	const card = (await loadPanicDeck(env.DB)).cards.find((c) => c.slug === params.card);
	if (!card || !card.tries.length) error(404, 'That help card is not there any more.');
	const step = Number(url.searchParams.get('step'));
	return { card, step: Number.isInteger(step) && step > 0 ? step : null };
};
