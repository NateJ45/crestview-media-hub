// How to join and use Churchfront. Words only (src/lib/content/churchfront.ts); no D1.
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'guides.read', url);
	return {};
};
