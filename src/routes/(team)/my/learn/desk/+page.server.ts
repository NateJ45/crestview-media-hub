// The sound desk trainer (DESIGN.md "Sound desk trainer"): Explore, Try it and Check yourself,
// under the Sound job path and Practice, never a tab of its own. The render set comes from R2;
// null shows the drawing. Check yourself is the "Find the control" practice drill: the rounds
// the signed-in person has already played pick which six prompts come next.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { loadDeskSet } from '#lib/server/desk-set.js';
import { personKey } from '#lib/server/person-key.js';
import { drillResults } from '#lib/server/practice.js';
import { DESK_IDS, DESK_VIEWS } from '#lib/content/desk-controls.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'practice.play', url);
	const [set, results] = await Promise.all([
		loadDeskSet(
			env.MEDIA,
			DESK_IDS,
			DESK_VIEWS.map((v) => v.id)
		),
		drillResults(env.DB, personKey(locals))
	]);
	return { set, plays: results.find((r) => r.drill === 'find-the-control')?.plays ?? 0 };
};
