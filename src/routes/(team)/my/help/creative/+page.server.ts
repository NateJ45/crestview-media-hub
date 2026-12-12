// Creative help: the kit bag (your own loans), the field cards' fixes and the Creative guides.
// Nothing from booth gear.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { myKit } from '#lib/server/gear-loans.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'shoots.read', url);
	// A guest's typed name must never match a loan.
	const mine = can(locals.roles, 'team.enter') ? await myKit(env.DB, rota) : [];
	return {
		kit: mine.map((k) => ({ id: k.gearId, name: k.name })),
		guides: can(locals.roles, 'guides.read'),
		booth: can(locals.roles, 'gear.read'),
		// What the Creative team makes for Sundays: the series (art due dates) and the loop slides.
		series: can(locals.roles, 'prep.read'),
		loop: can(locals.roles, 'loop.view')
	};
};
