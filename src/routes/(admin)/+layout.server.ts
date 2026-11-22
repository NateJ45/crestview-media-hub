// The admin area: coordinators (Setup C10), admins (ADMIN_EMAILS) and granted editors and
// viewers (role_grants). Each page load and action checks its own capability too.
// Form actions are guarded again in #lib/server/admin-route.ts (layout loads do not cover them).
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { getMeta } from '#lib/server/db.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

export const load: LayoutServerLoad = async ({ locals, url, setHeaders, depends }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	depends('rota:data');
	const who = requireCan(locals, 'admin.enter', url);
	const meta = await getMeta(env.DB);
	return { ...who, version: meta?.version ?? null, syncedAt: meta?.syncedAt ?? '' };
};
