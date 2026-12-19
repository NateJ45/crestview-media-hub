// The checklists list is a view of Academy editing now (/admin/wiki?kind=checklists). Same capability check as before,
// then a 308 with the query kept (`academyEditingForward`).
import { redirect } from '@sveltejs/kit';
import { academyEditingForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'checklists.edit', url);
	redirect(308, academyEditingForward(url, 'checklists'));
};
