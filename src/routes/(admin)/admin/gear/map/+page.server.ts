// The leaders' booth maps (gear.manage): one live map per room, add, edit, archive. Nothing
// here goes to the Sheet or emails anyone. Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { MAP_ID_RE } from '#lib/gear-map.js';
import { requireCan } from '#lib/server/guards.js';
import { placeNames } from '#lib/catalog.js';
import { listGear } from '#lib/server/gear.js';
import { listMaps, setMapArchived } from '#lib/server/gear-maps.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'gear.manage', url);
	const [maps, archived, gear] = await Promise.all([
		listMaps(env.DB),
		listMaps(env.DB, { archived: true }),
		listGear(env.DB)
	]);
	// "New map" asks for a room (gear in it comes across on a copy), the same suggestions as the editor.
	return {
		maps,
		archived,
		rooms: [...new Set([...placeNames(), ...gear.map((g) => g.room).filter(Boolean)])]
	};
};

const GONE = 'That map is not there any more. Reload the page.';

export const actions: Actions = {
	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		if (!MAP_ID_RE.test(id)) return fail(404, { message: GONE });
		return (await setMapArchived(env.DB, rota, id, true))
			? { message: 'Archived. Its room is free for a new map.' }
			: fail(404, { message: GONE });
	},
	unarchive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		if (!MAP_ID_RE.test(id)) return fail(404, { message: GONE });
		return (await setMapArchived(env.DB, rota, id, false))
			? { message: 'Back on the list.' }
			: fail(409, { message: 'Another map has taken that room. Archive it first.' });
	}
};
