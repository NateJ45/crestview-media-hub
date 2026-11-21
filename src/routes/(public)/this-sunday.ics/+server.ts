import { env } from 'cloudflare:workers';
import { sundayCalendar } from '#lib/content/hub.js';
import { todayIso } from '#lib/server/db.js';
import { loadPublicSunday } from '#lib/server/public-sunday.js';

export const prerender = false;

export async function GET() {
	const sunday = await loadPublicSunday(env.DB, todayIso());
	return new Response(sundayCalendar(sunday), {
		headers: {
			'content-type': 'text/calendar; charset=utf-8',
			'content-disposition': 'attachment; filename="crestview-this-sunday.ics"'
		}
	});
}
