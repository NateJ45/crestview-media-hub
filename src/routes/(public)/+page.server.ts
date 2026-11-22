// The public home: its blocks, and where the team needs people (counts per job, never names).
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadPage } from '#lib/server/public-pages.js';
import { loadOpenRoles } from '#lib/server/public-sunday.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	const [page, roles] = await Promise.all([
		loadPage(env.DB, 'home'),
		loadOpenRoles(env.DB, todayIso())
	]);
	return { ...page, roles };
};
