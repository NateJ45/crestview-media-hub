// /admin/content/brand opens the first list.
import { redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'brand.edit', url);
	redirect(303, '/admin/content/brand/logos');
};
