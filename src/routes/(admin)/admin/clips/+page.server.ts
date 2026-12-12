// Clips waiting for the preacher's OK (docs/REFERENCE.md "Social desk"): the page that needs only
// `clips.approve`, for the pastor and church staff, who cannot open the board or Content. The sermon link
// opens at the clip's start where the link allows it. Layout guards do not cover the load or
// the actions, so each checks `clips.approve` itself; the person is always `locals.rota`.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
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
	// The pastor and church staff land on the church overview, so that is their way back; a
	// leader gets the header's own (the Overview).
	const back =
		can(locals.roles, 'staff.overview') && !can(locals.roles, 'content.list')
			? { href: '/admin/staff', label: 'Church overview' }
			: undefined;
	return { back, waiting: waiting.map(shape), given: given.map(shape) };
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
