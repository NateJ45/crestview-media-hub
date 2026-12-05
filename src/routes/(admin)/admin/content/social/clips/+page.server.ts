// Clips waiting for the preacher's OK (docs/REFERENCE.md "Social desk"): the one place church staff, who
// have `clips.approve` but not `social.read`, can give or take back the OK. The sermon link
// opens at the clip's start where the link allows it. Layout guards do not cover the load or
// the actions, so each checks `clips.approve` itself; the person is always `locals.rota`.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import {
	giveOk,
	listClipsOkd,
	listClipsWaiting,
	takeBackOk,
	type ClipWaiting
} from '#lib/server/social-clips.js';
import { linkAt } from '#lib/social-clips.js';
import { firstOf, weekWords } from '#lib/social.js';
import type { Actions, PageServerLoad } from './$types';

const shape = (c: ClipWaiting) => ({
	id: c.id,
	weekWords: weekWords(c.week),
	start: c.start,
	end: c.end,
	hook: c.hook,
	note: c.note,
	sermonTitle: c.sermonTitle,
	link: c.link ? linkAt(c.link, c.start) : null,
	by: firstOf(c.createdBy),
	okBy: c.okBy ? firstOf(c.okBy) : null
});

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('social:clips');
	requireCan(locals, 'clips.approve', url);
	const [waiting, given] = await Promise.all([listClipsWaiting(env.DB), listClipsOkd(env.DB)]);
	return { waiting: waiting.map(shape), given: given.map(shape) };
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	giveOk: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'clips.approve', url);
		if (!(await giveOk(env.DB, text(await request.formData(), 'id'), rota)))
			return fail(400, { message: 'That clip is not waiting for an OK.' });
		return { ok: true };
	},

	takeBackOk: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'clips.approve', url);
		if (!(await takeBackOk(env.DB, text(await request.formData(), 'id'), rota)))
			return fail(400, { message: 'That clip has no OK to take back.' });
		return { ok: true };
	}
};
