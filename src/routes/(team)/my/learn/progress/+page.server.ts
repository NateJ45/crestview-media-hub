// Progress, the Academy's game view: your level, XP over time, every badge, where the XP came
// from and the rewards your level unlocks. Only your own numbers (personKey); no one else is
// shown and nothing ranks anyone. Worship-only readers get XP from the worship courses only.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireAcademy } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { loadXp, markXpSeen, saveReward, setXpQuiet } from '#lib/server/xp.js';
import { can } from '#lib/capabilities.js';
import { closeToEarning } from '#lib/badges.js';
import { thanksFor } from '#lib/server/thanks.js';
import { loadMyYear } from '#lib/server/my-dashboard.js';
import { loadLearningProgress, loadWhatsDone } from '#lib/server/learning-progress.js';
import type { Actions, PageServerLoad } from './$types';

const who = (locals: App.Locals) => ({
	person: personKey(locals),
	rota: locals.rota ?? null,
	roles: locals.roles,
	today: todayIso()
});

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireAcademy(locals, url);
	depends('rota:data');
	// The profile and the thanks list are independent reads: start both.
	const today = todayIso();
	const [p, thanks, year, learning, done] = await Promise.all([
		loadXp(locals, env.DB, who(locals)),
		// Your own thanks only; null where there is no such thing (church staff, worship).
		can(locals.roles, 'thanks.receive') && locals.rota ? thanksFor(env.DB, locals.rota) : null,
		// Your Sundays by month (the chart that used to sit on My Sundays); own numbers only.
		locals.rota ? loadMyYear(env.DB, locals.rota, today) : null,
		// Weekly rhythm and milestones (moved here from the courses, ACADEMY-PLAN phase 2).
		loadLearningProgress(env.DB, locals.roles, personKey(locals)).catch(() => null),
		// How much of each kind of content you have done and what is left (docs/REFERENCE.md "Reading progress").
		loadWhatsDone(env.DB, locals.roles, personKey(locals)).catch(() => null)
	]);
	return {
		learning,
		done,
		thanks,
		year,
		today,
		// Badges you have started on, nearest first, with the numbers.
		close: closeToEarning(p.badgeFacts, p.earned),
		name: locals.rota ?? 'You',
		total: p.total,
		level: p.level,
		totals: p.totals,
		history: p.history,
		earned: p.earned,
		quests: p.quests,
		reward: p.reward,
		moment: p.moment,
		// Celebrations off: the person's own choice (the switch on this page and on a moment).
		quiet: p.quiet,
		facts: {
			sundays: p.badgeFacts.sundays,
			lessons: p.badgeFacts.lessons,
			// Passed, as the row under it counts them (a badge counts lessons ticked instead).
			courses: done?.rows.find((r) => r.id === 'course')?.done ?? p.badgeFacts.coursesFinished,
			trained: p.badgeFacts.trainedJobs.length
		}
	};
};

export const actions: Actions = {
	// The Celebrations switch (works without script too). Off keeps the moment cards away and
	// marks what is waiting as seen, so For you does not keep listing it; XP is never touched.
	celebrations: async ({ locals, url, request }) => {
		requireAcademy(locals, url);
		const f = await request.formData();
		const on = f.get('on') === 'yes';
		const w = who(locals);
		await setXpQuiet(env.DB, w.person, !on);
		if (!on) {
			const p = await loadXp(locals, env.DB, w);
			await markXpSeen(env.DB, w.person, p.level.def.level, p.earned);
		}
		return { celebrations: on };
	},
	reward: async ({ locals, url, request }) => {
		requireAcademy(locals, url);
		const p = await loadXp(locals, env.DB, who(locals));
		const f = await request.formData();
		const r = await saveReward(
			env.DB,
			personKey(locals),
			p.level.def.level,
			String(f.get('accent') ?? ''),
			String(f.get('frame') ?? '')
		);
		if (!r.ok) return fail(400, { message: r.message });
		return { message: 'Saved. Your ring looks like this now.' };
	}
};
