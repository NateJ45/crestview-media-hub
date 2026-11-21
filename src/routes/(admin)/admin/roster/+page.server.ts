// Contact details are shown here only: the (admin) layout lets in coordinators and admins.
import { env } from 'cloudflare:workers';
import { rosterData } from '#lib/server/admin-data.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	return rosterData(env.DB);
};
