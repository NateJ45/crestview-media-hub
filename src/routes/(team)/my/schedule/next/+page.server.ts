// `/my/schedule/next`: the service page of the current day, for every undated way in (the menu,
// old addresses, email links). A 307 (the layout keeps every answer private, so never cached): the day moves on once the last service today
// is over, so a permanent redirect to a date would go stale in the browser. The query (`?tab=`)
// goes on to the page. A page route, not an endpoint, so the browser's router (which matches
// `next` to `[date]`) gets a redirect from its data request instead of a 404 when a link preloads.
import { env } from 'cloudflare:workers';
import { ACTING_ROLE } from '#lib/capabilities.js';
import { error, redirect } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { childDay } from '#lib/server/child-day.js';
import { requireCan } from '#lib/server/guards.js';
import { currentRun } from '#lib/server/live.js';
import { nextServiceDate } from '#lib/server/service-page/next-day.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'service.read', url);
	const today = todayIso();
	// A guardian is sent to their child's next day, never to one the child is not on. Everyone else
	// goes to a run that is live now, else the first date with a service or an event (never a
	// weekday with nothing on it). With nothing planned at all they see the Schedule list.
	if (locals.roles.includes(ACTING_ROLE)) {
		const child = await childDay(env.DB, rota, '', today);
		if (!child) error(404, 'Not found');
		redirect(307, `/my/schedule/${child}${url.search}`);
	}
	const run = await currentRun(env.DB, new Date());
	const date = run?.state === 'live' ? run.date.slice(0, 10) : await nextServiceDate(env.DB, today);
	if (!date) redirect(307, `/my/schedule${url.search}`);
	redirect(307, `/my/schedule/${date}${url.search}`);
};
