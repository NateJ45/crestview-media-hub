// The leaders' booth map plans (gear.manage): a named change to one map. Nothing here goes to
// the Sheet or emails anyone, and there is no price anywhere. Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { listMaps } from '#lib/server/gear-maps.js';
import { archivePlan, listPlans, savePlan } from '#lib/server/gear-plans.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'gear.manage', url);
	const [plans, maps] = await Promise.all([
		listPlans(env.DB),
		listMaps(env.DB, { kind: 'signal' })
	]);
	const names = new Map(maps.map((m) => [m.id, m.room]));
	// "Start a plan" on the map editor's Worth replacing? list opens this page with a map and a name.
	const presetMap = url.searchParams.get('map') ?? '';
	return {
		preset: {
			map: maps.some((m) => m.id === presetMap) ? presetMap : '',
			name: (url.searchParams.get('name') ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, 80)
		},
		maps: maps.map((m) => ({ id: m.id, room: m.room, name: m.name })),
		plans: plans.map((p) => ({ ...p, room: names.get(p.mapId) ?? '' }))
	};
};

export const actions: Actions = {
	add: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const f = await request.formData();
		const r = await savePlan(env.DB, rota, {
			id: '',
			mapId: String(f.get('mapId') ?? ''),
			input: {
				name: String(f.get('name') ?? ''),
				stage: 'idea',
				notes: '',
				sheetUrl: ''
			},
			expected: ''
		});
		if (r.ok) redirect(303, `/admin/gear/plans/${r.id}`);
		if ('problems' in r) return fail(400, { problems: r.problems });
		return fail(404, { message: 'Pick a map that is still there.' });
	},
	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await archivePlan(env.DB, rota, id))
			? { message: 'Archived.' }
			: fail(409, { message: 'Only a plan that is installed or dropped can be archived.' });
	}
};
