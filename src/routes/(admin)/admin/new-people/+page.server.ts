// New people: everyone in their first eight weeks and where they are on the path
// (newcomers.manage). Read only here; the day and buddy are set on the person's page.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { newPeople } from '#lib/server/newcomer.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'newcomers.manage', url);
	depends('rota:data');
	return { people: await newPeople(env.DB, todayIso()) };
};
