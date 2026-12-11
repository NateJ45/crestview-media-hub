// All content: the rows come from the layout (+layout.server.ts), which the editors' pane shares.
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'content.list', url);
	return {};
};
