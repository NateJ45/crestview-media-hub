// The Creative Sunday brief (src/lib/server/sunday-brief.ts). shoots.read only: nothing here is
// the booth's, and nothing gated by live.follow is read.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { sundayBrief } from '#lib/server/sunday-brief.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'shoots.read', url);
	depends('rota:data');
	return {
		brief: await sundayBrief(
			env.DB,
			{ rota, names: can(locals.roles, 'team.enter') },
			url.searchParams.get('date') ?? ''
		),
		booth: can(locals.roles, 'live.follow')
	};
};
