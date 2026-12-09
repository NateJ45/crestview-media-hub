// The next Sunday, kept on the phone for no signal (docs/REFERENCE.md "Next Sunday offline").
// The service worker saves this page (src/lib/sw/cache.ts `isSavedPath`), so it holds only what
// the full rota allows: first names, jobs, standby, learning and the service note, plus times
// and rooms. Never contacts, away dates or under-18 detail. Reads only.
import { env } from 'cloudflare:workers';
import { nextSunday } from '#lib/next-sunday.js';
import { addDays, getMeta, servicesInRange, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { currentTeamDay } from '#lib/server/team-sundays.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'team.enter', url);
	depends('rota:data', 'next-sunday:data');
	const [rows, meta] = await Promise.all([
		currentTeamDay(env.DB, todayIso()).then((from) =>
			servicesInRange(env.DB, from, addDays(from, 62))
		),
		getMeta(env.DB)
	]);
	return {
		days: nextSunday(rows, rota, meta?.setup ?? null, meta?.creativeSlots ?? []),
		madeAt: new Date().toISOString()
	};
};
