// Your month and your year as a short story (docs/CHAT-NEXT-PLAN.md section 5): the signed-in
// person's own served days, in a few plain sentences. Own numbers only, no one else is shown, and
// nothing is written, counted or ranked. Someone with no rota name sees the calm empty story.
import { env } from 'cloudflare:workers';
import { requireRole } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { loadMyYear } from '#lib/server/my-dashboard.js';
import { storyOf } from '#lib/story.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'volunteer', url);
	const today = todayIso();
	const year = locals.rota ? await loadMyYear(env.DB, locals.rota, today) : null;
	const days = year?.days ?? [];
	// Both stories come from the one read, and the page picks by ?range= (never read here), so
	// Month to Year and back makes no request (src/lib/view-param.ts).
	return { stories: { month: storyOf(days, 'month', today), year: storyOf(days, 'year', today) } };
};
