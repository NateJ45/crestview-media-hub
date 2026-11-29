// For you: what needs this person, newest first (src/lib/server/for-you.ts). Opening it moves
// the read cursor forward; the items that were new still say so on this visit. In-app only:
// nothing is emailed. Always the signed-in person (locals.rota), never a form field.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { openForYou } from '#lib/server/for-you.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	const { rota } = requireCan(locals, 'team.enter', url);
	const list = await openForYou(env.DB, {
		rota,
		roles: locals.roles,
		today: todayIso(),
		now: new Date().toISOString(),
		owner: locals
	});
	return list;
};
