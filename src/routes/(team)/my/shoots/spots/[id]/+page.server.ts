// One room's shot spots (docs/REFERENCE.md "Shot spots"). Read with `shoots.read`; leaders edit at
// `/admin/shoots/spots/<id>`. `?spots=a,b` lights those spots (a shoot's "Where to stand").
// `?for=<shoot id>` lets a `shoots.manage` reader tick the spots for that shoot (`?/choose`).
// "Suggest a change" is a Feedback item naming the map and the spot: it never changes the map,
// and nothing is emailed or pushed.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { isMapPartId } from '#lib/gear-map.js';
import { requireCan } from '#lib/server/guards.js';
import { sendFeedback } from '#lib/server/feedback.js';
import { personKey } from '#lib/server/person-key.js';
import { getShoot } from '#lib/server/shoots.js';
import {
	chosenSpots,
	getShotMap,
	samplePhotos,
	SET_SPOTS_WORDS,
	setShootSpots
} from '#lib/server/shot-spots.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'shoots.read', url);
	const map = await getShotMap(env.DB, params.id);
	if (!map) error(404, 'That spot map is not here any more. Ask a leader.');
	const onMap = new Set(map.boxes.map((b) => b.id));
	const lit = (url.searchParams.get('spots') ?? '').split(',').filter((id) => onMap.has(id));
	const canManage = can(locals.roles, 'shoots.manage');
	const forId = url.searchParams.get('for') ?? '';
	const shoot = forId && canManage ? await getShoot(env.DB, forId) : null;
	return {
		title: map.room,
		map,
		photos: await samplePhotos(
			env.DB,
			Object.values(map.spots).flatMap((s) => s.samples)
		),
		lit,
		choosing:
			shoot && shoot.status === 'open'
				? {
						shoot: shoot.id,
						title: shoot.title,
						picked: await chosenSpots(env.DB, shoot.id, map.id)
					}
				: null,
		canEdit: canManage,
		canSuggest: can(locals.roles, 'feedback.send')
	};
};

export const actions: Actions = {
	suggest: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'feedback.send', url);
		requireCan(locals, 'shoots.read', url);
		const f = await request.formData();
		const part = String(f.get('part') ?? '');
		const map = await getShotMap(env.DB, params.id);
		if (!map) return fail(404, { suggest: 'That spot map is not here any more.' });
		if (part && (!isMapPartId(part) || !map.boxes.some((b) => b.id === part)))
			return fail(400, { suggest: 'Pick a spot from the list.' });
		const r = await sendFeedback(
			env.DB,
			{ person: personKey(locals), name: rota },
			{
				kind: 'idea',
				doing: 'Shot spots suggestion',
				message: f.get('message'),
				path: `/my/shoots/spots/${map.id}`,
				map: { id: map.id, part }
			}
		);
		return r.ok ? { suggested: true } : fail(r.status, { suggest: r.message });
	},
	choose: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const f = await request.formData();
		const shoot = String(f.get('shoot') ?? '');
		const spots = String(f.get('spots') ?? '')
			.split(',')
			.filter(Boolean)
			.slice(0, 40);
		const r = await setShootSpots(env.DB, rota, shoot, params.id, spots);
		return r.ok ? { chosen: r.count } : fail(400, { choose: SET_SPOTS_WORDS[r.reason] });
	}
};
