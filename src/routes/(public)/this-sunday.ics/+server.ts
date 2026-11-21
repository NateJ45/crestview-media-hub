import { sundayCalendar, thisSunday } from '#lib/content/hub.js';

export const prerender = true;

export function GET() {
	return new Response(sundayCalendar(thisSunday), {
		headers: {
			'content-type': 'text/calendar; charset=utf-8',
			'content-disposition': 'attachment; filename="crestview-this-sunday.ics"'
		}
	});
}
