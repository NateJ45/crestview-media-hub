// /admin/content/order: the usual order of service has one editor per service, so this just
// forwards to the first one, /admin/content/order/traditional (every holder of 'order.edit' may
// edit every service, so the first is always open to them). A plain 308 now; it was a 307. The
// permission check stays here (layout guards do not cover loads). The editors stay where they are.
import { redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'order.edit', url);
	redirect(308, '/admin/content/order/traditional');
};
