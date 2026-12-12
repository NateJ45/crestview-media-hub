// A calendar file for one of my Sundays (?id=), arrival to after the service.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { linkCalendar } from '#lib/server/calendar-links.js';
import { requireRole } from '#lib/server/guards.js';
import { publicOrigin } from '#lib/server/origin.js';
import { getMeta, getService, listChecklists, todayIso } from '#lib/server/db.js';
import { toCard } from '#lib/server/team-sundays.js';
import { myCalendar } from '#lib/team.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	const { rota } = requireRole(locals, 'volunteer', url);
	const row = await getService(env.DB, url.searchParams.get('id') ?? '');
	if (!row) error(404, 'That Sunday is not on the rota.');
	const [meta, lists] = await Promise.all([getMeta(env.DB), listChecklists(env.DB)]);
	const card = toCard(row, rota, meta?.setup ?? null, lists, todayIso());
	if (!card.jobs.length) error(404, 'You are not on a job that day.');
	const origin = publicOrigin(env, url) ?? '';
	return new Response(linkCalendar(myCalendar(card), { origin }), {
		headers: {
			'content-type': 'text/calendar; charset=utf-8',
			'content-disposition': `attachment; filename="crestview-${row.date}.ics"`,
			'cache-control': 'private, no-store'
		}
	});
};
