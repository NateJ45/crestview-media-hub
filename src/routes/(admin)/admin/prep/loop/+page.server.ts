// The announcement loop for leaders (docs/REFERENCE.md "Sunday prep"): slides and clips from the library with
// a start and end date and an order. A slide past its end date drops off the player by itself;
// leaders see "3 slides end this week". App-owned; archive, never delete. Every action checks
// 'loop.manage' again.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { archiveSlide, listSlides, moveSlide, prepChoices, saveSlide } from '#lib/server/prep.js';
import { PREP_PROBLEM_WORDS } from '#lib/prep.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'loop.manage', url);
	const [slides, choices] = await Promise.all([
		listSlides(env.DB),
		prepChoices(env.DB, 'any', can(locals.roles, 'media.upload'))
	]);
	return { today: todayIso(), slides, choices };
};

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'loop.manage', url);
		const f = await request.formData();
		const raw = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
		const r = await saveSlide(env.DB, url.searchParams.get('id') ?? '', raw, rota);
		if (!r.ok) return fail(400, { message: PREP_PROBLEM_WORDS[r.problem], values: raw });
		return { saved: r.value.id };
	},
	move: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'loop.manage', url);
		const dir = url.searchParams.get('dir') === 'up' ? 'up' : 'down';
		const ok = await moveSlide(env.DB, url.searchParams.get('id') ?? '', dir, rota);
		if (!ok) return fail(400, { message: 'That slide cannot move any further.' });
		return { moved: true };
	},
	archive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'loop.manage', url);
		const ok = await archiveSlide(env.DB, url.searchParams.get('id') ?? '', rota);
		if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
		return { archived: true };
	}
};
