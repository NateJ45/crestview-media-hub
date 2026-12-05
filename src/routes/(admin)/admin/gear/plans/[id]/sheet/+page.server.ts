// The plan sheet (gear.manage): a printable page for one plan. Read only; it writes nothing and
// shows no prices and no volunteer names (a check shows Checked or Not yet, never who).
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { getViewMap } from '#lib/server/gear-maps.js';
import { getPlan } from '#lib/server/gear-plans.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'gear.manage', url);
	const plan = await getPlan(env.DB, params.id);
	if (!plan) error(404, 'That plan is not there any more.');
	const map = await getViewMap(env.DB, plan.mapId);
	if (!map) error(404, 'That plan has no map any more.');
	return { plan, map, printed: new Date().toISOString().slice(0, 10) };
};
