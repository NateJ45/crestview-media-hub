// One shoot as a calendar file (?id=<shoot id>): "Add just this one" on the shoot sheet. Only
// for a shoot the viewer holds a spot on; anything else is a 404. The file carries the title,
// the place and their own job, never anyone else's name (`shootEvent`). A GET that writes nothing.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { oneEventCalendar, shootEvent } from '#lib/server/calendar-feed.js';
import { requireCan } from '#lib/server/guards.js';
import { getShoot } from '#lib/server/shoots.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const GONE = 'That shoot is not one of yours.';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'shoots.read', url);
	const { rota } = requireCan(locals, 'team.enter', url);
	const shoot = await getShoot(env.DB, url.searchParams.get('id') ?? '');
	if (!shoot || !rota) error(404, GONE);
	const file = oneEventCalendar((stamp) => shootEvent(shoot, rota, stamp));
	if (!file) error(404, GONE);
	return new Response(file, {
		headers: {
			'content-type': 'text/calendar; charset=utf-8',
			'content-disposition': `attachment; filename="crestview-shoot-${shoot.date}.ics"`,
			'cache-control': 'private, no-store'
		}
	});
};
