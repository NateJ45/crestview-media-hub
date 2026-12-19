// One date's leader part as JSON, for Many weeks' fill panel (docs/REFERENCE.md "Many weeks"): who
// could take each place, read fresh each time a panel opens. The same part the service page streams
// to the same leaders, and `null` for everyone it is null for there. Reads only: every write is the
// service page's own action.
import { json, error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { ACTING_ROLE } from '#lib/capabilities.js';
import { todayIso } from '#lib/server/db.js';
import { viewerOf } from '#lib/server/many-weeks.js';
import { personKey } from '#lib/server/person-key.js';
import { leadOn } from '#lib/server/service-page/index.js';
import { isServiceDate } from '#lib/service-page.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params, url }) => {
	const who = viewerOf(locals, url, 'service.read');
	if (!isServiceDate(params.date)) error(404, 'Not found');
	const viewer = {
		roles: locals.roles,
		rota: who.rota,
		person: personKey(locals),
		acting: locals.roles.includes(ACTING_ROLE)
	};
	return json(await leadOn(env.DB, viewer, params.date, todayIso()), {
		headers: { 'cache-control': 'private, no-store' }
	});
};
