// The page's blocks: the published page document, or the code default (public-pages.ts), and
// the live values its blocks need (public-live.ts: counts and dates, never names).
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadPublicLive } from '#lib/server/public-live.js';
import { loadPage } from '#lib/server/public-pages.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	const page = await loadPage(env.DB, 'watch');
	return {
		...page,
		live: await loadPublicLive(env.DB, page.meta.blocks, todayIso(), { subsplash: env })
	};
};
