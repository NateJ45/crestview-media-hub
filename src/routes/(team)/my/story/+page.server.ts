// Your month and your year as a short story (docs/CHAT-NEXT-PLAN.md section 5): the signed-in
// person's own served days, in a few plain sentences. Own numbers only, no one else is shown, and
// nothing is written, counted or ranked. Someone with no rota name sees the calm empty story.
import { env } from 'cloudflare:workers';
import { requireRole } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { loadMyYear } from '#lib/server/my-dashboard.js';
import { storyOf, storyRange } from '#lib/story.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'volunteer', url);
	const today = todayIso();
	const range = storyRange(url.searchParams.get('range'));
	const year = locals.rota ? await loadMyYear(env.DB, locals.rota, today) : null;
	return { story: storyOf(year?.days ?? [], range, today) };
};
