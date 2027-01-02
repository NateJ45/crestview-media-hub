// Who to ask about a place on a date, as JSON, for somebody who may not fill it
// (docs/REFERENCE.md "Who to ask about a place"). Read only, when they press the place.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { ACTING_ROLE } from '#lib/capabilities.js';
import { viewerOf as chatViewerOf } from '#lib/server/chat.js';
import { todayIso } from '#lib/server/db.js';
import { viewerOf } from '#lib/server/many-weeks.js';
import { personKey } from '#lib/server/person-key.js';
import { placeHelp } from '#lib/server/place-help.js';
import { isServiceDate } from '#lib/service-page.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params, url }) => {
	const who = viewerOf(locals, url, 'service.read');
	const team = url.searchParams.get('team') ?? '';
	if (!isServiceDate(params.date) || !/^[a-z0-9][a-z0-9_-]{0,40}$/i.test(team)) error(404, 'Not found');
	const help = await placeHelp(
		env.DB,
		{
			roles: locals.roles,
			rota: who.rota,
			person: personKey(locals),
			acting: locals.roles.includes(ACTING_ROLE)
		},
		chatViewerOf(locals),
		{
			date: params.date,
			today: todayIso(),
			team,
			row: url.searchParams.get('row') ?? '',
			seat: url.searchParams.get('seat') ?? ''
		},
		env.BETTER_AUTH_SECRET ?? ''
	);
	return json(help, { headers: { 'cache-control': 'private, no-store' } });
};
