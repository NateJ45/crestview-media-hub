// One booth map: the picture and its text version (docs/BOOTH-MAP-PLAN.md). Read-only here;
// leaders edit in `/admin/gear/map/<id>`. `?pick=<box id>` opens with that box picked (a panic
// card's linked gear and the gear item page link to it).
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { gearPhotos } from '#lib/server/gear.js';
import { getViewMap } from '#lib/server/gear-maps.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'gear.read', url);
	const map = await getViewMap(env.DB, params.id);
	if (!map) error(404, 'That map is not here any more. Ask a leader.');
	return {
		map,
		photos: await gearPhotos(
			env.DB,
			map.boxes.map((b) => ({ photo: b.gear?.photo ?? '' }))
		),
		pick: url.searchParams.get('pick') ?? '',
		canEdit: can(locals.roles, 'gear.manage')
	};
};
