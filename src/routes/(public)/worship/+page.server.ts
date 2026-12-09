// The public worship page's blocks (src/lib/content/pages/worship.ts). Always on (Nathan,
// 2026-12-09): band and choir enquiries never depend on the band rota switch.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadPublicLive } from '#lib/server/public-live.js';
import { loadPage } from '#lib/server/public-pages.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	const page = await loadPage(env.DB, 'worship');
	return { ...page, live: await loadPublicLive(env.DB, page.meta.blocks, todayIso()) };
};
