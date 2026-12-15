// One event as a calendar file (?id=<event id>): "Add just this one" on the event sheet. Only
// for an event the viewer holds a place on, on a team they may read; anything else is a 404.
// The file carries the title, their own roles, the times and the room: never anyone else's
// name and never the notes (`myEventEvent`). A GET that writes nothing.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { onTeams, readableTeams } from '#lib/events.js';
import { myEventEvent, oneEventCalendar } from '#lib/server/calendar-feed.js';
import { getEvent } from '#lib/server/events.js';
import { requireCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const GONE = 'That event is not one of yours.';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'events.read', url);
	const { rota } = requireCan(locals, 'team.enter', url);
	const event = await getEvent(env.DB, url.searchParams.get('id') ?? '');
	if (!event || event.status !== 'open' || event.draft || !rota) error(404, GONE);
	if (!onTeams(event, readableTeams(locals.roles, await youthAccountOn(env.DB)))) error(404, GONE);
	const roles = event.roles
		.filter((r) => r.places.some((p) => p.person === rota))
		.map((r) => r.name);
	if (!roles.length) error(404, GONE);
	const file = oneEventCalendar((stamp) => myEventEvent({ event, roles }, stamp));
	if (!file) error(404, GONE);
	return new Response(file, {
		headers: {
			'content-type': 'text/calendar; charset=utf-8',
			'content-disposition': `attachment; filename="crestview-event-${event.date}.ics"`,
			'cache-control': 'private, no-store'
		}
	});
};
