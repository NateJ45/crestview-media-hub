// One booth map: the picture and its text version (docs/BOOTH-MAP-PLAN.md). Read-only here;
// leaders edit in `/admin/gear/map/<id>`. `?pick=<box id>` opens with that box picked and
// `?trace=<box id>` opens with the path through it lit (a panic card's linked gear, the gear item
// page and guides link to them). "Suggest a change" is a Feedback item that names the map and the
// box or line: it never changes the map, and nothing is emailed or pushed.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { isMapPartId } from '#lib/gear-map.js';
import { requireCan } from '#lib/server/guards.js';
import { sendFeedback } from '#lib/server/feedback.js';
import { gearPhotos } from '#lib/server/gear.js';
import { personKey } from '#lib/server/person-key.js';
import { getMap, getViewMap } from '#lib/server/gear-maps.js';
import { cardsForGear } from '#lib/server/panic-cards.js';
import { openPlansFor } from '#lib/server/gear-plans.js';
import { portsForMany } from '#lib/server/gear-ports.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'gear.read', url);
	// One step: the pictures chain onto the map, the open plans start beside it.
	const mapP = getViewMap(env.DB, params.id);
	const [map, photos, plans, ports, cards] = await Promise.all([
		mapP,
		mapP.then((m) =>
			m
				? gearPhotos(
						env.DB,
						m.boxes.map((b) => ({ photo: b.gear?.photo ?? '' }))
					)
				: {}
		),
		openPlansFor(env.DB, params.id),
		// The ports of every gear item on the map, in one query.
		mapP.then((m) => (m ? portsForMany(env.DB, m.boxes.map((b) => b.gearId).filter(Boolean)) : {})),
		// The help cards that name this map's gear, for "Find the fault".
		mapP.then((m) => (m ? cardsForGear(env.DB, m.boxes.map((b) => b.gearId).filter(Boolean)) : {}))
	]);
	if (!map) error(404, 'That map is not here any more. Ask a leader.');
	return {
		map,
		photos,
		ports,
		cards,
		pick: url.searchParams.get('pick') ?? '',
		trace: url.searchParams.get('trace') ?? '',
		plans: plans.map((p) => ({
			id: p.id,
			name: p.name,
			stage: p.stage
		})),
		plan: url.searchParams.get('plan') ?? '',
		canEdit: can(locals.roles, 'gear.manage'),
		canSuggest: can(locals.roles, 'feedback.send')
	};
};

export const actions: Actions = {
	suggest: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'feedback.send', url);
		requireCan(locals, 'gear.read', url);
		const f = await request.formData();
		const part = String(f.get('part') ?? '');
		const map = await getMap(env.DB, params.id);
		if (!map) return fail(404, { suggest: 'That map is not here any more.' });
		// The part is a box or line of this map, or empty for the map as a whole.
		if (
			part &&
			(!isMapPartId(part) ||
				![...map.boxes.map((b) => b.id), ...map.lines.map((l) => l.id)].includes(part))
		)
			return fail(400, { suggest: 'Pick a box or line from the list.' });
		const r = await sendFeedback(
			env.DB,
			{ person: personKey(locals), name: rota },
			{
				kind: 'idea',
				doing: 'Booth map suggestion',
				message: f.get('message'),
				path: `/my/gear/map/${map.id}`,
				map: { id: map.id, part }
			}
		);
		return r.ok ? { suggested: true } : fail(r.status, { suggest: r.message });
	}
};
