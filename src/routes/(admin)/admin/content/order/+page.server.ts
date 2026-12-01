// /admin/content/order: the usual order of service has one editor per service, so this just
// forwards to the first. The permission check stays here (layout guards do not cover loads).
import { redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'order.edit', url);
	redirect(307, '/admin/content/order/traditional');
};
