// The AV crew by first name (docs/REFERENCE.md "Worship band rota", step 3): the booth team for the
// next few service days, cut down by worship-view.ts (first names, jobs, rooms: no surnames,
// standby, learning or away). Dark behind `bandRota`.
import { env } from 'cloudflare:workers';
import { addDays, todayIso } from '#lib/server/db.js';
import { requireBand } from '#lib/server/band-route.js';
import { loadWorshipSunday } from '#lib/server/worship-view.js';
import type { PageServerLoad } from './$types';

const DAYS = 4;

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	await requireBand(locals, url, 'band.read');
	depends('rota:data');
	const days = [];
	let from = todayIso();
	for (let i = 0; i < DAYS; i++) {
		const d = await loadWorshipSunday(env.DB, from);
		if (!d.date) break;
		days.push(d);
		from = addDays(d.date, 1);
	}
	return { days };
};
