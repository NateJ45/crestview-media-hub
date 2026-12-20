// The booth maps, one per room (docs/BOOTH-MAP-PLAN.md). One map goes straight to it. Read:
// `gear.read`, the same as the Gear list. Leaders add and edit maps in the editor (`gear.manage`).
// `?view=manage` (step 11, part 3) is the leaders' list: every map, "New map" and the plans, for
// `gear.manage` only (it was /admin/gear/map and /admin/gear/plans). Anyone else who adds it gets
// this page as it always was, and the one-map redirect stands for everyone else.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { mapHref } from '#lib/gear-map.js';
import { requireCan } from '#lib/server/guards.js';
import { listMaps } from '#lib/server/gear-maps.js';
import { boothMapActions, manageLoad, wantsManage } from '#lib/server/gear-maps-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'gear.read', url);
	const manage = wantsManage(locals.roles, url);
	const [maps, leaders] = await Promise.all([
		listMaps(env.DB, { kind: 'signal' }),
		manage ? manageLoad(url) : null
	]);
	if (maps.length === 1 && !manage) redirect(303, mapHref(maps[0].id));
	return {
		maps,
		canEdit: can(locals.roles, 'gear.manage'),
		...(leaders ? { manage: leaders } : {})
	};
};

export const actions: Actions = boothMapActions;
