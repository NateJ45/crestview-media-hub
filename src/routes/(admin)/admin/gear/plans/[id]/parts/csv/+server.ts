// A plan's parts list as a CSV download (gear.manage): boxes to add and cables to add by kind.
// Words and counts only: no price or cost field exists. Read only.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { csvFileName, partsCsv, partsList } from '#lib/gear-cables.js';
import { requireCan } from '#lib/server/guards.js';
import { getViewMap } from '#lib/server/gear-maps.js';
import { getPlan } from '#lib/server/gear-plans.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url, params }) => {
	requireCan(locals, 'gear.manage', url);
	const plan = await getPlan(env.DB, params.id);
	if (!plan) error(404, 'That plan is not there any more.');
	const map = await getViewMap(env.DB, plan.mapId);
	if (!map) error(404, 'That plan has no map any more.');
	return new Response(partsCsv(partsList(map, plan.id)), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="${csvFileName(map.room, `${plan.name} parts`)}"`,
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
