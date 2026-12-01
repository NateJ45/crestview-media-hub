// One meeting as a calendar file (?id=<slug>). Only an upcoming meeting meant for the viewer:
// anything else is a 404.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { meetingCalendar } from '#lib/server/calendar-feed.js';
import { requireCan } from '#lib/server/guards.js';
import { meetingsFor, personalReader } from '#lib/server/meetings.js';
import { noticeViewer } from '#lib/server/notice-viewer.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'notices.read', url);
	const v = await noticeViewer(locals);
	const reader = await personalReader(env.DB, v.rota, v.roles, v.today);
	const meeting = (await meetingsFor(env.DB, reader, v.today)).find(
		(m) => m.slug === url.searchParams.get('id')
	);
	if (!meeting) error(404, 'That meeting is not on any more.');
	return new Response(meetingCalendar(meeting), {
		headers: {
			'content-type': 'text/calendar; charset=utf-8',
			'content-disposition': `attachment; filename="crestview-meeting-${meeting.date}.ics"`,
			'cache-control': 'private, no-store'
		}
	});
};
