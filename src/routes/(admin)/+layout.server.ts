// The admin area: coordinators (Setup C10) and admins (ADMIN_EMAILS). Others get the 403 page.
// Form actions are guarded again in #lib/server/admin-route.ts (layout loads do not cover them).
import { env } from 'cloudflare:workers';
import { requireRole } from '#lib/server/guards.js';
import { getMeta } from '#lib/server/db.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

export const load: LayoutServerLoad = async ({ locals, url, setHeaders, depends }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	depends('rota:data');
	const who = requireRole(locals, 'coordinator', url);
	const meta = await getMeta(env.DB);
	return { ...who, version: meta?.version ?? null, syncedAt: meta?.syncedAt ?? '' };
};
