// The Creative team's shoots for coordinators: post, edit, mark done, archive (never delete).
// App-owned in D1 (src/lib/server/shoots.ts); nothing goes to the Sheet and nobody is emailed.
// Layout guards do not cover form actions, so every action checks 'shoots.manage' again.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { createShoot, listShoots, setShootStatus, updateShoot } from '#lib/server/shoots.js';
import { SHOOT_PROBLEM_WORDS, type ShootStatus } from '#lib/shoots.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'shoots.manage', url);
	return { shoots: await listShoots(env.DB, { includeArchived: true }), today: todayIso() };
};

const STATUSES: ShootStatus[] = ['open', 'done', 'archived'];

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const f = await request.formData();
		const id = url.searchParams.get('id') ?? '';
		const raw = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
		const r = id ? await updateShoot(env.DB, id, raw, rota) : await createShoot(env.DB, raw, rota);
		if (!r.ok)
			return fail(400, {
				message:
					r.problem === 'missing'
						? 'That shoot is not on the board any more.'
						: SHOOT_PROBLEM_WORDS[r.problem],
				values: raw
			});
		return { saved: r.shoot.id };
	},
	status: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const to = (url.searchParams.get('to') ?? '') as ShootStatus;
		if (!STATUSES.includes(to)) return fail(400, { message: 'Pick open, done or archived.' });
		const ok = await setShootStatus(env.DB, url.searchParams.get('id') ?? '', to, rota);
		if (!ok) return fail(404, { message: 'That shoot is not on the board any more.' });
		return { changed: to };
	}
};
