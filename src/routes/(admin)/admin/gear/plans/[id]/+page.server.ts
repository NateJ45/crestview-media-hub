// One booth map plan (gear.manage): its words and stage, the "To check before ordering" list, and
// the two ends, Mark installed and Drop. The person is `locals.rota`; nothing goes to the Sheet or
// emails anyone. Every action re-checks the capability (layout guards do not cover actions).
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { partsList } from '#lib/gear-cables.js';
import { boxName } from '#lib/gear-map.js';
import { requireCan } from '#lib/server/guards.js';
import { getViewMap } from '#lib/server/gear-maps.js';
import {
	addCheck,
	archiveCheck,
	dropPlan,
	getPlan,
	markInstalled,
	savePlan,
	setCheckDone
} from '#lib/server/gear-plans.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'gear.manage', url);
	const plan = await getPlan(env.DB, params.id);
	if (!plan) error(404, 'That plan is not there any more.');
	const map = await getViewMap(env.DB, plan.mapId);
	const mine = (p?: string) => p === plan.id;
	const parts = {
		planned: (map?.boxes ?? [])
			.filter((b) => mine(b.planId) && b.status === 'planned')
			.map(boxName),
		retiring: (map?.boxes ?? [])
			.filter((b) => mine(b.planId) && b.status === 'retiring')
			.map(boxName),
		cables: (map?.lines ?? []).filter((l) => mine(l.planId)).length
	};
	return {
		plan,
		room: map?.room ?? '',
		mapName: map?.name ?? '',
		parts,
		list: partsList(map ?? { boxes: [], lines: [] }, plan.id)
	};
};

const GONE = 'That plan is not there any more. Reload the page.';

export const actions: Actions = {
	save: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const f = await request.formData();
		const r = await savePlan(env.DB, rota, {
			id: params.id,
			mapId: '',
			input: {
				name: String(f.get('name') ?? ''),
				stage: String(f.get('stage') ?? ''),
				notes: String(f.get('notes') ?? ''),
				sheetUrl: String(f.get('sheetUrl') ?? '')
			},
			expected: String(f.get('expected') ?? '')
		});
		if (r.ok) return { message: 'Saved.' };
		if ('problems' in r) return fail(400, { problems: r.problems });
		if ('missing' in r) return fail(404, { message: GONE });
		return fail(409, {
			message:
				'This plan changed after you opened it, or it is already installed or dropped. Reload the page.'
		});
	},
	addcheck: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const r = await addCheck(
			env.DB,
			rota,
			params.id,
			String((await request.formData()).get('text') ?? '')
		);
		return r.ok ? { message: 'Added.' } : fail(400, { problems: { check: r.problem } });
	},
	tick: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const f = await request.formData();
		const done = String(f.get('done') ?? '') === '1';
		await setCheckDone(env.DB, rota, params.id, String(f.get('id') ?? ''), done);
		return { message: done ? 'Ticked.' : 'Unticked.' };
	},
	removecheck: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		await archiveCheck(env.DB, rota, params.id, String((await request.formData()).get('id') ?? ''));
		return { message: 'Taken off the list.' };
	},
	install: async ({ locals, url, params }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const r = await markInstalled(env.DB, rota, params.id);
		if (r.ok)
			return {
				message: r.created
					? `Installed. ${r.created} new ${r.created === 1 ? 'item was' : 'items were'} added to the gear list.`
					: 'Installed.'
			};
		return r.reason === 'missing'
			? fail(404, { message: GONE })
			: fail(409, { message: 'This plan was already installed or dropped.' });
	},
	drop: async ({ locals, url, params }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const r = await dropPlan(env.DB, rota, params.id);
		if (r.ok) return { message: 'Dropped. The map is as it was.' };
		return r.reason === 'missing'
			? fail(404, { message: GONE })
			: fail(409, { message: 'This plan was already installed or dropped.' });
	}
};
