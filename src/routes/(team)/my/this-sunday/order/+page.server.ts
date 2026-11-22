// The usual order: a fixed template per service, with this Sunday's team beside it.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadOrder } from '#lib/server/team-order.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('rota:data');
	return loadOrder(env.DB, locals.rota!, todayIso());
};
