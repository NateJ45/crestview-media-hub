// One month of Many weeks on a page that prints (docs/SERVICE-PAGE-PLAN.md slice 10). The same
// loader as the old month address, which forwards here.
import { loadMonth } from '#lib/server/many-weeks.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) =>
	loadMonth(locals, url, 'service.read');
