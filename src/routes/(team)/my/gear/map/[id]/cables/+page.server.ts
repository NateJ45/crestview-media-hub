// One map's cable schedule (gear.read): every line as a row, to read, filter, print or take as
// CSV. Read only, no names of people, nothing written. The plain-text version of the same rows is
// `cables/csv`. docs/REFERENCE.md "Gear, faults and panic cards".
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { cableRows } from '#lib/gear-cables.js';
import { requireCan } from '#lib/server/guards.js';
import { getViewMap } from '#lib/server/gear-maps.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'gear.read', url);
	const map = await getViewMap(env.DB, params.id);
	if (!map) error(404, 'That map is not here any more. Ask a leader.');
	return {
		map: { id: map.id, name: map.name, room: map.room, updatedAt: map.updatedAt },
		rows: cableRows(map),
		printed: new Date().toISOString().slice(0, 10)
	};
};
