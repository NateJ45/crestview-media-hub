// The admin area: coordinators (Setup C10) and admins (ADMIN_EMAILS). Others get the 403 page.
import { requireRole } from '#lib/server/guards.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

export const load: LayoutServerLoad = ({ locals, url, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	return requireRole(locals, 'coordinator', url);
};
