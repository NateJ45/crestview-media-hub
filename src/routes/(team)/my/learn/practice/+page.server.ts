// Practice (docs/REFERENCE.md "Practice"): the drill cards with your own best and last. Warm-ups only.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { drillResults } from '#lib/server/practice.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'practice.play', url);
	depends('rota:data');
	return { results: await drillResults(env.DB, personKey(locals)) };
};
