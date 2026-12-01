// The Academy home: the one thing to carry on with, your progress job by job, the quick fixes
// and every kind of help. Only your own progress (locals.rota). A worship-only reader gets
// their courses and the guides, nothing from the rota. Old ?job= links go to the job paths.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { academyGuides, academyJobs, jobsFrom, loadCourses } from '#lib/server/academy.js';
import { todayIso } from '#lib/server/db.js';
import { firstRunFor } from '#lib/server/first-run.js';
import { requireCan } from '#lib/server/guards.js';
import { nextLearningStep, nextStepFrom } from '#lib/server/my-dashboard.js';
import { personKey } from '#lib/server/person-key.js';
import { loadXp } from '#lib/server/xp.js';
import { loadDeskPicture } from '#lib/server/desk-entry.js';
import { mayOpenTrainers, trainerCardsFor } from '#lib/trainers.js';
import { listPages } from '#lib/server/wiki.js';
import type { PageServerLoad } from './$types';

async function trainerCards(jobs: { job: string; mine: boolean }[], next: string | null) {
	const cards = trainerCardsFor(jobs, next);
	return {
		...cards,
		picture: cards.lead === 'desk' ? await loadDeskPicture(env.MEDIA) : null
	};
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const job = url.searchParams.get('job');
	if (job) redirect(307, `/my/learn/paths?job=${encodeURIComponent(job)}`);
	requireCan(locals, 'guides.read', url);
	depends('rota:data');
	const person = personKey(locals);
	const rota = can(locals.roles, 'team.enter') ? (locals.rota ?? null) : null;
	// Everything that does not depend on another read starts together.
	const pages = rota ? listPages(env.DB) : null;
	// The trainer cards: only for people who may open the trainers (their own capability).
	const trainersOn = mayOpenTrainers(locals.roles);
	const [xpFull, firstRun] = await Promise.all([
		loadXp(locals, env.DB, {
			person,
			rota: locals.rota ?? null,
			roles: locals.roles,
			today: todayIso()
		}).catch(() => null),
		rota ? firstRunFor(env.DB, rota).catch(() => null) : Promise.resolve(null)
	]);
	// The courses are the ones the XP read already loaded (the layout asked for it too); only if
	// that read failed are they read here.
	const courses = xpFull?.courseRead ?? (await loadCourses(env.DB, locals.roles, person));
	// The next step comes from the paths the XP read already worked out; only if that read
	// failed is it read again.
	const step = !rota
		? null
		: xpFull
			? nextStepFrom(xpFull.paths)
			: await nextLearningStep(env.DB, rota);
	const live = pages ? await pages : undefined;
	const jobs =
		rota && live
			? xpFull
				? jobsFrom(xpFull.paths, live, courses.list)
				: await academyJobs(env.DB, rota, live, courses.list)
			: [];
	const guides = await academyGuides(
		env.DB,
		jobs.filter((j) => j.mine).map((j) => j.tone),
		live
	);
	const fresh = courses.list.find((c) => c.progress.state === 'not-started') ?? null;
	return {
		xp: xpFull && {
			total: xpFull.total,
			level: xpFull.level,
			reward: xpFull.reward,
			earned: xpFull.earned,
			quests: xpFull.quests,
			facts: {
				sundays: xpFull.badgeFacts.sundays,
				lessons: xpFull.badgeFacts.lessons,
				trained: xpFull.badgeFacts.trainedJobs.length
			}
		},
		name: locals.rota ?? '',
		resume: courses.resume,
		step,
		// "Start here" when nothing is on the go: the first course not begun.
		start: fresh ? { slug: fresh.slug, title: fresh.title, summary: fresh.summary } : null,
		courses: {
			total: courses.list.length,
			passed: courses.list.filter((c) => c.progress.passed).length,
			// One ring each on the home: lessons done of lessons in the course.
			rings: courses.list.map((c) => ({
				slug: c.slug,
				title: c.title,
				done: c.progress.done,
				total: c.progress.total,
				passed: c.progress.passed
			}))
		},
		jobs,
		guides: {
			count: guides.count,
			fixCount: guides.fixCount,
			fixes: guides.fixes,
			troubleHref: guides.troubleHref,
			recent: guides.recent
		},
		// The trainer cards (DESIGN.md "Trainers"): at most one lead, for a job the person is
		// learning or trained on, and the rest in one compact card. The desk render is read only
		// when the desk is the lead (the compact card draws its pictures).
		trainers: trainersOn ? await trainerCards(jobs, step?.job ?? null) : null,
		// The invitation to join Churchfront, until the person says they have.
		inviteChurchfront: !!firstRun && !firstRun.done.includes('churchfront')
	};
};
