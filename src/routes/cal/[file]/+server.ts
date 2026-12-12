// The personal calendar feed (calendar-feed.ts): /cal/<token>.ics, polled by calendar apps with
// no session. 404 for anything but a valid, unreset, unexpired link, and while LINK_SECRET is
// unset. Reads only: nothing is written for any caller.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { buildFeed, feedSalt, verifyFeedToken } from '#lib/server/calendar-feed.js';
import { todayIso } from '#lib/server/db.js';
import { publicOrigin } from '#lib/server/origin.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ params, url }) => {
	const file = params.file;
	if (!env.LINK_SECRET || !file.endsWith('.ics')) error(404, 'Not found');
	const person = await verifyFeedToken(env.LINK_SECRET, file.slice(0, -4), (p) =>
		feedSalt(env.DB, p)
	);
	if (!person) error(404, 'Not found');
	const ics = await buildFeed(env.DB, person, todayIso(), new Date(), publicOrigin(env, url) ?? '');
	if (!ics) error(404, 'Not found');
	return new Response(ics, {
		headers: {
			'content-type': 'text/calendar; charset=utf-8',
			'content-disposition': 'inline; filename="crestview-my-sundays.ics"',
			'cache-control': 'private, max-age=900',
			'referrer-policy': 'no-referrer',
			'x-robots-tag': 'noindex'
		}
	});
};
