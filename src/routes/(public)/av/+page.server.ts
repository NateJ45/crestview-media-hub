// The AV Team page (/av, today's old home): its blocks, and the live values they need (counts per job and Sunday
// dates, never names): see src/lib/server/public-live.ts.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadPublicLive } from '#lib/server/public-live.js';
import { loadPage } from '#lib/server/public-pages.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	const page = await loadPage(env.DB, 'av');
	return { ...page, live: await loadPublicLive(env.DB, page.meta.blocks, todayIso()) };
};
