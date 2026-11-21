// The team area: anyone signed in from the rota. Not prerendered; never cached.
import { requireRole } from '#lib/server/guards.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

export const load: LayoutServerLoad = ({ locals, url, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	return requireRole(locals, 'volunteer', url);
};
