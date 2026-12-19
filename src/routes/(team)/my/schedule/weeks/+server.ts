// Many weeks' dates across (docs/REFERENCE.md "Many weeks"): one span of service days as JSON, read
// with one set of queries however many days it holds.
//   GET                      the next few from the church's current service day
//   GET ?from=<date>         the next few from that day
//   GET ?after= | ?before=   the few after, or before, a day already on screen
//   GET ?from=&to=           what is on screen, again, after a change
// Opens with `service.read`, like the page. What a viewer may not see is left out here.
import { json, error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { ACTING_ROLE } from '#lib/capabilities.js';
import { addDays, todayIso } from '#lib/server/db.js';
import { viewerOf } from '#lib/server/many-weeks.js';
import { personKey } from '#lib/server/person-key.js';
import { currentTeamDay } from '#lib/server/team-sundays.js';
import { loadWeeks, type WeeksAsk } from '#lib/server/weeks-grid.js';
import { isServiceDate } from '#lib/service-page.js';
import type { RequestHandler } from './$types';

/** The most one request reads again: two years of days already opened. */
const MOST_DAYS = 731;

export const GET: RequestHandler = async ({ locals, url }) => {
	const who = viewerOf(locals, url, 'service.read');
	const day = (key: string) => {
		const v = url.searchParams.get(key);
		if (v !== null && !isServiceDate(v)) error(400, 'That is not a date.');
		return v;
	};
	const [from, to, after, before] = ['from', 'to', 'after', 'before'].map(day);
	const today = todayIso();
	let ask: WeeksAsk;
	if (after) ask = { after };
	else if (before) ask = { before };
	else if (from && to) {
		if (to < from) error(400, 'Those dates are the wrong way round.');
		const last = addDays(from, MOST_DAYS);
		ask = { from, to: to > last ? last : to };
	} else ask = { from: from ?? (await currentTeamDay(env.DB, today)) };
	const viewer = {
		roles: locals.roles,
		rota: who.rota,
		person: personKey(locals),
		acting: locals.roles.includes(ACTING_ROLE)
	};
	return json(await loadWeeks(env.DB, viewer, ask, today), {
		headers: { 'cache-control': 'private, no-store' }
	});
};
