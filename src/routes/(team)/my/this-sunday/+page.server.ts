// This Sunday: the whole team for the next service day, both services, and that Sunday's
// worship documents (orders of worship, blocking chart) when they have come in.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadMySundays, loadThisSunday } from '#lib/server/team-sundays.js';
import { worshipWeek } from '#lib/server/worship-docs.js';
import { requireCan } from '#lib/server/guards.js';
import { loadServiceDay } from '#lib/server/live-board.js';
import { loadLivePage } from '#lib/server/live-page.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'live.follow', url);
	depends('rota:data', 'live:data');
	const today = todayIso();
	const [team, mine] = await Promise.all([
		loadThisSunday(env.DB, locals.rota!, today),
		// Your own checklist progress for the aside's ring (only when this is your next Sunday).
		loadMySundays(env.DB, locals.rota!, today)
	]);
	const yours = !!mine.next && mine.next.date === team.date;
	const viewer = { rota, roles: locals.roles };
	const [day, live] = await Promise.all([
		loadServiceDay(env.DB, team),
		loadLivePage(env.DB, viewer)
	]);
	return {
		team,
		day,
		...live,
		worship: team.date ? await worshipWeek(env.DB, team.date) : null,
		ready: yours ? mine.ready : null,
		mineId: yours ? mine.next!.id : null
	};
};
