// The stream trainer (DESIGN.md "Stream trainer"): a closed practice screen for the Stream and
// Camera jobs, under the job paths and Practice, never a tab of its own. Same guard as the desk
// trainer. Nothing here reads or writes the real stream; `?s=` picks the set-up.
import { requireCan } from '#lib/server/guards.js';
import { isSetupId } from '#lib/content/stream-trainer.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'practice.play', url);
	const s = url.searchParams.get('s');
	return { setup: isSetupId(s) ? s : ('trad' as const) };
};
