// The slides trainer (docs/REFERENCE.md "Slides trainer", DESIGN.md "Slides trainer"): under the
// ProPresenter job path and Practice, never a tab of its own. Same guard as the desk trainer.
// Everything on the page is typed placeholder data; nothing is read or written here.
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'practice.play', url);
	return {};
};
