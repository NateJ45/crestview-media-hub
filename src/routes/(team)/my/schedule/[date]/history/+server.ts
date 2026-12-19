// Who changed the people and times of a date, for its leaders (docs/REFERENCE.md "Service page").
// Each team's lines go only to that team's leaders: `dayHistory` leaves the rest out.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { isServiceDate } from '#lib/service-page.js';
import { requireCan } from '#lib/server/guards.js';
import { dayHistory, seesHistory } from '#lib/server/service-page/history.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params, url }) => {
	requireCan(locals, 'service.read', url);
	if (!isServiceDate(params.date) || !seesHistory(locals.roles)) error(404, 'Not found');
	return json(await dayHistory(env.DB, locals.roles, params.date), {
		headers: { 'cache-control': 'private, no-store' }
	});
};
