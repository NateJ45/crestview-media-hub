import { env } from 'cloudflare:workers';
import { sundayCalendar } from '#lib/content/hub.js';
import { linkCalendar } from '#lib/server/calendar-links.js';
import { todayIso } from '#lib/server/db.js';
import { publicOrigin } from '#lib/server/origin.js';
import { loadPublicSunday } from '#lib/server/public-sunday.js';

export const prerender = false;

export async function GET({ url }: { url: URL }) {
	const sunday = await loadPublicSunday(env.DB, todayIso());
	const to = { path: '/watch', words: 'Watch or find your way in' };
	const origin = publicOrigin(env, url) ?? '';
	return new Response(linkCalendar(sundayCalendar(sunday), { origin, to }), {
		headers: {
			'content-type': 'text/calendar; charset=utf-8',
			'content-disposition': 'attachment; filename="crestview-this-sunday.ics"'
		}
	});
}
