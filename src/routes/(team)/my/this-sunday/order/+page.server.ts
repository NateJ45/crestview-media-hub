// The usual order: a fixed template per service, with this Sunday's team beside it.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadLivePage } from '#lib/server/live-page.js';
import { requireCan } from '#lib/server/guards.js';
import { loadOrder } from '#lib/server/team-order.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'live.follow', url);
	depends('rota:data', 'live:data');
	const [order, live] = await Promise.all([
		loadOrder(env.DB, rota, todayIso()),
		loadLivePage(env.DB, { rota, roles: locals.roles })
	]);
	return { ...order, ...live };
};
