// One month of the rota on a page that prints (replaces the old monthly poster PDF). The same cut
// as the full rota (`fullRota`): first names and jobs, never contacts, away dates or training.
import { env } from 'cloudflare:workers';
import { fullRota } from '#lib/full-rota.js';
import { getMeta, servicesInRange, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'team.enter', url);
	const asked = url.searchParams.get('month') ?? '';
	const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : todayIso().slice(0, 7);
	const [rows, meta] = await Promise.all([
		servicesInRange(env.DB, `${month}-01`, `${month}-31`),
		getMeta(env.DB)
	]);
	const cut = fullRota(rows, rota, meta?.creativeSlots ?? []);
	return { month, days: cut.months.flatMap((m) => m.days) };
};
