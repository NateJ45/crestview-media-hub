// Clips waiting for the preacher's OK (step 11: moved from /admin/clips to Church overview's
// "Clips to OK", `#clips`; docs/REFERENCE.md "Social desk"). The reads and the two actions, for the
// people who hold `clips.approve` (the pastor, church staff, leaders, the Creative leader). The
// sermon link opens at the clip's start where the link allows it. Layout guards do not cover the
// actions, so each checks `clips.approve` itself; the person is always `locals.rota`. Spread into
// /admin/staff (`giveOk`, `takeBackOk` only: the pastor's hook allows that path for these two and
// nothing else, so Church overview must never gain another action) and into the old /admin/clips.
import { fail } from '@sveltejs/kit';
import type { Actions } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireCan } from './guards.js';
import {
	giveOk,
	listClipsOkd,
	listClipsWaiting,
	takeBackOk,
	type ClipWaiting
} from './social-clips.js';
import { linkAt } from '#lib/social-clips.js';
import { firstOf, weekWords } from '#lib/social.js';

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

export type ClipOk = ReturnType<typeof shape>;

/** The clips waiting and the ones given the OK. The caller has checked `clips.approve`. */
export async function loadClipsOk(db: D1Database) {
	const [waiting, given] = await Promise.all([listClipsWaiting(db), listClipsOkd(db)]);
	return { waiting: waiting.map(shape), given: given.map(shape) };
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const clipsOkActions: Actions = {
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
