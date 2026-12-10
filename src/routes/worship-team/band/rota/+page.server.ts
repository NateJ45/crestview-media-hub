// The band rota by first name (docs/REFERENCE.md "Worship band rota", step 3): every needed band
// service for the next eight Sundays, each seat by first name. Nothing private: no surnames, no
// contacts, no away dates, no answers. Dark behind `bandRota`.
import { env } from 'cloudflare:workers';
import { addDays, todayIso } from '#lib/server/db.js';
import { listPositions } from '#lib/server/band-rota.js';
import { bandRotaByFirst } from '#lib/server/band-member.js';
import { requireBand, bandWho } from '#lib/server/band-route.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	await requireBand(locals, url, 'band.read');
	depends('band:data');
	const today = todayIso();
	const [positions, services] = await Promise.all([
		listPositions(env.DB),
		bandRotaByFirst(env.DB, bandWho(locals), today, addDays(today, 8 * 7 - 1))
	]);
	return { positions: positions.map((p) => ({ id: p.id, name: p.name })), services };
};
