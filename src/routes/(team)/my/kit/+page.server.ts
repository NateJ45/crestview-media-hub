// The kit bag's form actions (docs/REFERENCE.md "Gear, faults and panic cards"): "Take it", "Take kit for
// this shoot" and "Bring it back", posted from the gear item page and the "What I have" block on
// the shoot board. No page of its own: a GET goes to the board, or, for someone without it (an AV
// volunteer following a "kit is due" email), to the item named by ?item= or the gear list. The person is ALWAYS locals.rota
// (never a form field); layout guards do not cover form actions, so each one checks again.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { gearHref } from '#lib/gear.js';
import { TAKE_WORDS } from '#lib/kit.js';
import { todayIso } from '#lib/server/db.js';
import { returnItem, takeKit } from '#lib/server/gear-loans.js';
import { requireCan } from '#lib/server/guards.js';
import { isKitLeader } from '#lib/server/kit-access.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'team.enter', url);
	if (can(locals.roles, 'shoots.read')) redirect(303, '/my/shoots');
	const item = url.searchParams.get('item');
	redirect(303, item ? gearHref(item) : '/my/gear');
};

export const actions: Actions = {
	take: async ({ request, locals, url }) => {
		requireCan(locals, 'shoots.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const f = await request.formData();
		const ids = f.getAll('gear').map(String).filter(Boolean);
		if (!ids.length) return fail(400, { message: TAKE_WORDS.none });
		const r = await takeKit(env.DB, ids, rota, {
			today: todayIso(),
			shootId: String(f.get('shoot') ?? '') || undefined,
			dueOn: String(f.get('dueOn') ?? '') || undefined
		});
		if (!r.taken.length) {
			const why = r.refused[0]?.reason;
			return fail(400, {
				message:
					why === 'shoot'
						? 'Take a spot on that shoot first.'
						: (TAKE_WORDS[why ?? 'taken'] ?? TAKE_WORDS.taken)
			});
		}
		return {
			done: 'took' as const,
			taken: r.taken.length,
			left: r.refused.length
		};
	},
	bring: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		const f = await request.formData();
		const ids = [...new Set(f.getAll('gear').map(String).filter(Boolean))].slice(0, 24);
		let back = 0;
		for (const id of ids) {
			const r = await returnItem(env.DB, id, rota, { leader: isKitLeader(locals.roles) });
			if (r.ok) back++;
		}
		if (!back) return fail(400, { message: 'That one is not out under your name.' });
		return { done: 'back' as const, back };
	}
};
