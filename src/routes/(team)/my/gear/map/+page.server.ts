// The booth maps, one per room (docs/BOOTH-MAP-PLAN.md). One map goes straight to it. Read:
// `gear.read`, the same as the Gear list. Leaders add and edit maps in the editor (`gear.manage`).
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { mapHref } from '#lib/gear-map.js';
import { requireCan } from '#lib/server/guards.js';
import { listMaps } from '#lib/server/gear-maps.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'gear.read', url);
	const maps = await listMaps(env.DB, { kind: 'signal' });
	if (maps.length === 1) redirect(303, mapHref(maps[0].id));
	return { maps, canEdit: can(locals.roles, 'gear.manage') };
};
