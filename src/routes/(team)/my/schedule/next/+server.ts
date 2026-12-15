// `/my/schedule/next`: the service page of the current day, for every undated way in (the menu,
// old addresses, email links). A 307, never cached: the day moves on once the last service today
// is over, so a permanent redirect to a date would go stale in the browser. The query (`?tab=`)
// goes on to the page.
import { env } from 'cloudflare:workers';
import { ACTING_ROLE } from '#lib/capabilities.js';
import { error } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { childDay } from '#lib/server/child-day.js';
import { requireCan } from '#lib/server/guards.js';
import { liveTeamDay } from '#lib/server/live-page.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'service.read', url);
	const today = todayIso();
	// A guardian is sent to their child's next day, never to one the child is not on.
	const date = locals.roles.includes(ACTING_ROLE)
		? await childDay(env.DB, rota, '', today)
		: (await liveTeamDay(env.DB, today)).slice(0, 10);
	if (!date) error(404, 'Not found');
	return new Response(null, {
		status: 307,
		headers: { location: `/my/schedule/${date}${url.search}`, 'cache-control': 'private, no-store' }
	});
};
