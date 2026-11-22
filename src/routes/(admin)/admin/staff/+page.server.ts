// Church overview: what the pastors see when they sign in. Read only (no actions), no
// contact details, counts only for enquiries. Coordinators and admins may open it too.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { staffData } from '#lib/server/staff-data.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'staff.overview', url);
	depends('rota:data');
	return { overview: await staffData(env.DB, todayIso()) };
};
