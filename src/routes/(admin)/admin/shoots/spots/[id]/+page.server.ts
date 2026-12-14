// The shots map editor (shoots.manage, docs/REFERENCE.md "Shot spots"): `/admin/shoots/spots/new` or one
// map. Save sends the whole map and every spot's details once, guarded by the `updated_at` the
// page loaded; the server checks again, including that every sample picture is cleared for
// showing. The person is `locals.rota`. Nothing goes to the Sheet or emails.
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { parseMapJson } from '#lib/gear-map.js';
import { placeNames } from '#lib/catalog.js';
import { requireCan } from '#lib/server/guards.js';
import {
	getShotMap,
	listShotMaps,
	samplePhotos,
	samplePicker,
	saveShotMap,
	type ShotMap
} from '#lib/server/shot-spots.js';
import { SHOTS_MAP_SIZE } from '#lib/shot-spots.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'shoots.manage', url);
	const isNew = params.id === 'new';
	const [map, maps, picker] = await Promise.all([
		isNew ? null : getShotMap(env.DB, params.id),
		listShotMaps(env.DB),
		samplePicker(env.DB)
	]);
	if (!isNew && !map) error(404, 'That spot map is not there any more.');
	const blank: ShotMap = {
		id: '',
		name: '',
		room: '',
		...SHOTS_MAP_SIZE,
		updatedAt: '',
		boxes: [],
		spots: {}
	};
	// Samples already on the map stay pickable even when they are older than the picker's list.
	const used = map ? Object.values(map.spots).flatMap((s) => s.samples) : [];
	const extra = Object.values(await samplePhotos(env.DB, used)).filter(
		(p) => !picker.some((q) => q.id === p.id)
	);
	return {
		title: map ? `Edit spots: ${map.room}` : 'Draw a spot map',
		map: map ?? blank,
		rooms: [...new Set([...placeNames(), ...maps.map((m) => m.room)])],
		taken: maps.filter((m) => m.id !== map?.id).map((m) => m.room),
		picker: [...extra, ...picker]
	};
};

export const actions: Actions = {
	// Layout loads do not guard form actions, so check here too.
	save: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const f = await request.formData();
		const input = parseMapJson(String(f.get('map') ?? ''));
		if (!input) return fail(400, { message: 'That map could not be read. Reload the page.' });
		let spots: unknown = {};
		try {
			spots = JSON.parse(String(f.get('spots') ?? '{}'));
		} catch {
			return fail(400, { message: 'The spots could not be read. Reload the page.' });
		}
		const id = params.id === 'new' ? '' : params.id;
		const r = await saveShotMap(env.DB, rota, id, input, spots, String(f.get('expected') ?? ''));
		if (r.ok) {
			if (!id) redirect(303, `/admin/shoots/spots/${r.id}`);
			return { saved: true, updatedAt: r.updatedAt };
		}
		if ('problems' in r)
			return fail(400, {
				message: Object.values(r.problems)[0] ?? 'Something needs a change.',
				problems: r.problems,
				spotProblems: r.spotProblems ?? {}
			});
		if ('missing' in r) return fail(404, { message: 'That spot map is not there any more.' });
		return fail(409, {
			message:
				'Someone saved this map after you opened it. Your changes are still on screen: copy what you need, then reload.'
		});
	}
};
