// The gear wishlist (docs/REFERENCE.md "Gear, faults and panic cards"): things the team would like to get.
// Anyone with `gear.read` suggests and votes (one vote each, the person is always
// `locals.rota`, only counts are shown); `gear.manage` changes status and archives. No prices.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { sortWishes } from '#lib/gear-upkeep.js';
import { requireCan } from '#lib/server/guards.js';
import {
	addWish,
	archiveWish,
	listWishes,
	setWishStatus,
	setWishVote
} from '#lib/server/gear-upkeep.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'gear.read', url);
	return {
		wishes: sortWishes(await listWishes(env.DB, rota)),
		manage: can(locals.roles, 'gear.manage')
	};
};

const field = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	add: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.read', url);
		const f = await request.formData();
		const r = await addWish(env.DB, rota, {
			name: field(f, 'name'),
			why: field(f, 'why'),
			priority: field(f, 'priority'),
			link: field(f, 'link')
		});
		if (r.ok) return { added: r.id };
		if ('limited' in r)
			return fail(429, { message: 'That is a lot of ideas for one day. Try again tomorrow.' });
		return fail(400, { problems: r.problems });
	},
	vote: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.read', url);
		const f = await request.formData();
		if (!(await setWishVote(env.DB, rota, field(f, 'id'), field(f, 'on') === 'yes')))
			return fail(404, { message: 'That one is not on the list any more.' });
		return { voted: field(f, 'id') };
	},
	status: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const f = await request.formData();
		if (!(await setWishStatus(env.DB, rota, field(f, 'id'), field(f, 'status'))))
			return fail(400, { message: 'That did not save. Try again.' });
		return { statused: field(f, 'id') };
	},
	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const f = await request.formData();
		if (!(await archiveWish(env.DB, rota, field(f, 'id'))))
			return fail(404, { message: 'That one is not on the list any more.' });
		return { archived: true };
	}
};
