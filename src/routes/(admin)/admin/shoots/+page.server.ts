// The Creative team's shoots for coordinators: post, edit, mark done, archive (never delete).
// App-owned in D1 (src/lib/server/shoots.ts); nothing goes to the Sheet and nobody is emailed.
// Layout guards do not cover form actions, so every action checks 'shoots.manage' again.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { minorsNow } from '#lib/server/minors.js';
import { guestFirstNames } from '#lib/server/guest-names.js';
import { createShoot, listShoots, setShootStatus, updateShoot } from '#lib/server/shoots.js';
import { prefillFor } from '#lib/server/chat-prefill.js';
import { readShootTemplates } from '#lib/server/shoot-templates.js';
import { SHOOT_PROBLEM_WORDS, type ShootStatus } from '#lib/shoots.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'shoots.manage', url);
	const today = todayIso();
	const [prefill, shoots, minors, templates] = await Promise.all([
		// A chat message's "Add to the shoot board": its words for a new shoot's brief.
		prefillFor(locals, url),
		listShoots(env.DB, { includeArchived: true }),
		// Who gets the under-18 marker beside their claim (minors.read only).
		can(locals.roles, 'minors.read') ? minorsNow(env.DB, today) : null,
		// "Start from a template": the published list, else the built-in ones.
		readShootTemplates(env.DB)
	]);
	// A spot held off the rota is keyed guest:<sign-in id>: leaders see the first name, never the key.
	const names = await guestFirstNames(
		env.DB,
		shoots.flatMap((s) => s.claims.map((c) => c.person))
	);
	const shown = names.size
		? shoots.map((s) => ({
				...s,
				claims: s.claims.map((c) =>
					names.has(c.person) ? { ...c, person: `${names.get(c.person)} (off the rota)` } : c
				)
			}))
		: shoots;
	return {
		prefill,
		shoots: shown,
		today,
		templates,
		under18: minors ? [...minors.keys()] : []
	};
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
