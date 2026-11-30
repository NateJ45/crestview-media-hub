// The sound desk trainer, Explore (DESIGN.md "Sound desk trainer"): under the Sound job path and
// Practice, never a tab of its own. The render set comes from R2; null shows the drawing.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { loadDeskSet } from '#lib/server/desk-set.js';
import { DESK_IDS, DESK_VIEWS } from '#lib/content/desk-controls.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'practice.play', url);
	const set = await loadDeskSet(
		env.MEDIA,
		DESK_IDS,
		DESK_VIEWS.map((v) => v.id)
	);
	return { set };
};
