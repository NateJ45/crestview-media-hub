// The order of service for the worship team: the same run sheet as the team's, with first names
// only and nothing marked as the viewer's own job (worship-view.ts).
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { loadWorshipOrder } from '#lib/server/worship-view.js';
import { loadLivePage } from '#lib/server/live-page.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'worship.enter', url);
	depends('rota:data', 'live:data');
	const [order, live] = await Promise.all([
		loadWorshipOrder(env.DB, todayIso()),
		loadLivePage(env.DB, { rota: locals.rota, roles: locals.roles })
	]);
	return { ...order, ...live };
};
