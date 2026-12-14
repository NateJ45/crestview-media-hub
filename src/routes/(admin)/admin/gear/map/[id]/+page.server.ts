// The booth map editor (gear.manage): `/admin/gear/map/new` or one map. Save sends the whole
// map once, guarded by the `updated_at` the page loaded (docs/REFERENCE.md "Gear, faults and panic cards");
// the server checks it again. The person is `locals.rota`. Nothing goes to the Sheet or emails.
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { MAP_DEFAULT_SIZE, MAP_LIMITS, parseMapJson, type GearMap } from '#lib/gear-map.js';
import { copyLayout, MAP_STARTERS, starterLayout, type MapStarter } from '#lib/gear-map-edit.js';
import { doneMapSuggestion, mapSuggestions } from '#lib/server/feedback.js';
import { requireCan } from '#lib/server/guards.js';
import { placeNames } from '#lib/catalog.js';
import { listGear } from '#lib/server/gear.js';
import { getMap, getViewMap, listMaps, saveMap } from '#lib/server/gear-maps.js';
import { replacementRows } from '#lib/server/gear-impact.js';
import { openPlansFor } from '#lib/server/gear-plans.js';
import { portsForMany } from '#lib/server/gear-ports.js';
import { MAP_ID_RE } from '#lib/gear-map.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'gear.manage', url);
	const isNew = params.id === 'new';
	const [map, gear, maps] = await Promise.all([
		isNew ? null : getMap(env.DB, params.id),
		listGear(env.DB),
		listMaps(env.DB)
	]);
	// Every item's ports, so a box added in the editor shows its sockets at once.
	const ports = await portsForMany(
		env.DB,
		gear.map((g) => g.id)
	);
	if (!isNew && !map) error(404, 'That map is not there any more.');
	// "New map" starts from a blank page, another map's layout or one of two starters
	// (`?start=`, `?from=`, `?room=`). The layout only fills the editor: nothing saves until Save.
	const start = url.searchParams.get('start') ?? 'blank';
	const room = (url.searchParams.get('room') ?? '').trim().slice(0, MAP_LIMITS.room);
	let layout: Pick<GearMap, 'boxes' | 'lines'> = { boxes: [], lines: [] };
	if (isNew && start === 'copy') {
		const from = await getMap(env.DB, url.searchParams.get('from') ?? '');
		if (!from || from.kind !== 'signal') error(404, 'That map is not there to copy.');
		const names = new Map(gear.map((g) => [g.id, g]));
		const here = (id: string) =>
			!!room && (names.get(id)?.room ?? '').toLowerCase() === room.toLowerCase();
		layout = copyLayout(from, here, (id) => names.get(id)?.name ?? '');
	} else if (isNew && (MAP_STARTERS as readonly string[]).includes(start)) {
		layout = starterLayout(start as MapStarter);
	}
	const blank: GearMap = {
		id: '',
		// A room that is known names the map; the person can still change it.
		name: room ? `${room} booth`.slice(0, MAP_LIMITS.name) : '',
		room,
		kind: 'signal',
		...MAP_DEFAULT_SIZE,
		updatedAt: '',
		updatedBy: '',
		...layout
	};
	// "Worth replacing?" is for a saved map of signals only: a shots map has no downstream.
	// The three things a saved map adds are read together, not one after another.
	const [replacing, suggestions, plans] = await Promise.all([
		map && map.kind === 'signal'
			? getViewMap(env.DB, map.id).then((view) => (view ? replacementRows(env.DB, view) : null))
			: null,
		map ? mapSuggestions(env.DB, map.id) : [],
		map ? openPlansFor(env.DB, map.id) : []
	]);
	return {
		ports,
		replacing,
		map: map ?? blank,
		gear: gear.map((g) => ({
			id: g.id,
			name: g.name,
			kind: g.kind,
			job: g.job,
			state: g.state,
			photo: g.photo,
			room: g.room
		})),
		/** Rooms to suggest, with the ones that already have a map marked so the editor can say so. */
		rooms: [...new Set([...placeNames(), ...gear.map((g) => g.room).filter(Boolean)])],
		taken: maps
			.filter((m) => m.id !== map?.id && m.kind === (map?.kind ?? 'signal'))
			.map((m) => m.room),
		suggestions,
		plans: plans.map((p) => ({ id: p.id, name: p.name }))
	};
};

export const actions: Actions = {
	// A suggestion is done: a leader has looked at it. Only for this map's own suggestions.
	done: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		if (!MAP_ID_RE.test(params.id))
			return fail(404, { message: 'That map is not there any more.' });
		const id = String((await request.formData()).get('id') ?? '');
		return (await doneMapSuggestion(env.DB, params.id, id, rota))
			? { message: 'Marked done.' }
			: fail(404, { message: 'That suggestion is not there any more.' });
	},

	// Layout loads do not guard form actions, so check here too.
	save: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const f = await request.formData();
		const input = parseMapJson(String(f.get('map') ?? ''));
		if (!input) return fail(400, { message: 'That map could not be read. Reload the page.' });
		const id = params.id === 'new' ? '' : params.id;
		const r = await saveMap(env.DB, rota, id, input, String(f.get('expected') ?? ''));
		if (r.ok) {
			if (!id) redirect(303, `/admin/gear/map/${r.id}`);
			return { saved: true, updatedAt: r.updatedAt, message: 'Saved.' };
		}
		if ('problems' in r) return fail(400, { problems: r.problems });
		if ('missing' in r) return fail(404, { message: 'That map is not there any more.' });
		return fail(409, {
			message:
				'Someone saved this map after you opened it. Your changes are still on screen: copy what you need, then reload.'
		});
	}
};
