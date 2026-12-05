// The shot spot maps, one per room (docs/REFERENCE.md "Shot spots"). With one map this page goes straight
// to it. `?for=<shoot id>` carries a leader's "Choose spots" from the shoot board to the map.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { listShotMaps } from '#lib/server/shot-spots.js';
import { spotMapHref } from '#lib/shot-spots.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'shoots.read', url);
	const maps = await listShotMaps(env.DB);
	const forShoot = url.searchParams.get('for') ?? '';
	if (maps.length === 1)
		redirect(
			303,
			spotMapHref(maps[0].id) + (forShoot ? `?for=${encodeURIComponent(forShoot)}` : '')
		);
	return { title: 'Shot spots', maps, forShoot, canEdit: can(locals.roles, 'shoots.manage') };
};
