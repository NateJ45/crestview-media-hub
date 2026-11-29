// "Something's wrong": the panic cards, the viewer's own job (their next Sunday) first.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { loadPanicDeck, viewerJobs } from '#lib/server/panic-cards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'gear.read', url);
	const jobs = await viewerJobs(env.DB, rota, todayIso());
	return {
		deck: await loadPanicDeck(env.DB, { jobs }),
		start: url.searchParams.get('card')
	};
};
