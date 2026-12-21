// A calendar file for one of my Sundays (?id=), arrival to after the service: the AV and Creative
// jobs from the rota, and the person's own band seats that day (2026-12-21: a band-only person got
// "You are not on a job that day"), read the same way as the calendar feed (`bandCalendarEvents`).
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { linkCalendar } from '#lib/server/calendar-links.js';
import { requireRole } from '#lib/server/guards.js';
import { publicOrigin } from '#lib/server/origin.js';
import { getMeta, getService, listChecklists, todayIso } from '#lib/server/db.js';
import { toCard } from '#lib/server/team-sundays.js';
import { calendarEvents } from '#lib/team.js';
import { bandCalendarEvents } from '#lib/server/band-member.js';
import { bandOn } from '#lib/server/band-rota.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { personKey } from '#lib/server/person-key.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	const { rota } = requireRole(locals, 'volunteer', url);
	const row = await getService(env.DB, url.searchParams.get('id') ?? '');
	if (!row) error(404, 'That Sunday is not on the rota.');
	const date = row.date.slice(0, 10);
	const stamp = `${date.replaceAll('-', '')}T000000Z`;
	const key = personKey(locals);
	const [meta, lists, band] = await Promise.all([
		getMeta(env.DB),
		listChecklists(env.DB),
		getHubSettings(env.DB).then((s) =>
			bandOn(s) && key ? bandCalendarEvents(env.DB, key, date, date, stamp).catch(() => []) : []
		)
	]);
	const card = toCard(row, rota, meta?.setup ?? null, lists, todayIso());
	const events = [...(card.jobs.length ? calendarEvents(card) : []), ...band];
	if (!events.length) error(404, 'You are not on a job that day.');
	const ics = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Crestview Media Team//Hub//EN',
		...events,
		'END:VCALENDAR',
		''
	].join('\r\n');
	const origin = publicOrigin(env, url) ?? '';
	return new Response(linkCalendar(ics, { origin }), {
		headers: {
			'content-type': 'text/calendar; charset=utf-8',
			'content-disposition': `attachment; filename="crestview-${row.date}.ics"`,
			'cache-control': 'private, no-store'
		}
	});
};
