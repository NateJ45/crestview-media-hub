// Practice (docs/REFERENCE.md "Practice"): your own best and last a round, and the names of the
// panels the page offers beside the trainers (never their drawings). Warm-ups only.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { drillResults } from '#lib/server/practice.js';
import { PANELS } from '#lib/panels/index.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'practice.play', url);
	depends('rota:data');
	return {
		results: await drillResults(env.DB, personKey(locals)),
		panels: PANELS.map(({ id, name, line, job }) => ({ id, name, line, job }))
	};
};
