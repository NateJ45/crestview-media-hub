// The Academy home (docs/ACADEMY-PLAN.md phase 2): your next step, your jobs and the library
// links. Only your own progress (locals.rota). A worship-only reader gets
// their courses and the guides, nothing from the rota. Old ?job= links go to the job paths.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { assignedFor, tickLink } from '#lib/server/learning-assign.js';
import { can } from '#lib/capabilities.js';
import { academyGuides, academyJobs, jobsFrom, loadCourses } from '#lib/server/academy.js';
import { todayIso } from '#lib/server/db.js';
import { askToLearn, learnOptions, withdrawLearn } from '#lib/server/learn-requests.js';
import { firstRunFor } from '#lib/server/first-run.js';
import { requireAcademy } from '#lib/server/guards.js';
import { aheadJobs, nextLearningStep, nextStepFrom } from '#lib/server/my-dashboard.js';
import { personKey } from '#lib/server/person-key.js';
import { inCreativeWorkspace } from '#lib/server/nav-team.js';
import { loadXp } from '#lib/server/xp.js';
import { listPages } from '#lib/server/wiki.js';
import { readingFor } from '#lib/server/reading.js';
import { guideToResume } from '#lib/reading.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const job = url.searchParams.get('job');
	if (job) redirect(307, `/my/learn/paths?job=${encodeURIComponent(job)}`);
	requireAcademy(locals, url);
	depends('rota:data');
	const person = personKey(locals);
	const rota = can(locals.roles, 'team.enter') ? (locals.rota ?? null) : null;
	// Everything that does not depend on another read starts together.
	const guidesOn = can(locals.roles, 'guides.read');
	const pages = rota || guidesOn ? listPages(env.DB) : null;
	// Your own reading, for "Hop back in" on a guide you were part way through.
	const reading = guidesOn ? readingFor(env.DB, person).catch(() => null) : null;
	// The Academy speaks for the workspace you are in (flow audit package 5, Creative 4): in the
	// Creative frame the next step is a Photo or Video one, never the Sound path.
	const creativeP = inCreativeWorkspace(env.DB, { roles: locals.roles, person }, '/my/learn').catch(
		() => false
	);
	const [xpFull, firstRun, creative, ahead] = await Promise.all([
		loadXp(locals, env.DB, {
			person,
			rota: locals.rota ?? null,
			roles: locals.roles,
			today: todayIso()
		}).catch(() => null),
		rota ? firstRunFor(env.DB, rota).catch(() => null) : Promise.resolve(null),
		creativeP,
		// The jobs on their next dates: one they are not trained on yet is where they start.
		rota ? aheadJobs(env.DB, rota, todayIso()).catch(() => []) : []
	]);
	const prefer = creative ? ('creative' as const) : undefined;
	// The courses are the ones the XP read already loaded (the layout asked for it too); only if
	// that read failed are they read here.
	const courses = xpFull?.courseRead ?? (await loadCourses(env.DB, locals.roles, person));
	// The next step comes from the paths the XP read already worked out; only if that read
	// failed is it read again.
	const step = !rota
		? null
		: xpFull
			? nextStepFrom(xpFull.paths, prefer, ahead)
			: await nextLearningStep(env.DB, rota, prefer, ahead);
	const live = pages ? await pages : undefined;
	const read = reading ? await reading : null;
	const guide =
		read && live
			? guideToResume(
					read.list,
					live.filter((p) => p.area !== 'course' && !p.archivedAt)
				)
			: null;
	const jobs =
		rota && live
			? xpFull
				? jobsFrom(xpFull.paths, live, courses.list)
				: await academyJobs(env.DB, rota, live, courses.list)
			: [];
	// The trouble guide and what leaders gave this person (docs/REFERENCE.md "Assigned
	// learning": their own list only, rota people only, never a failure for the page) are read
	// together.
	const [guides, assigned, learn] = await Promise.all([
		academyGuides(
			env.DB,
			jobs.filter((j) => j.mine).map((j) => j.tone),
			live
		),
		rota ? assignedFor(env.DB, rota).catch(() => []) : [],
		// "Learn a job on a Sunday": only for someone on a rota (learn-requests.ts).
		rota ? learnOptions(env.DB, rota, todayIso()).catch(() => null) : null
	]);
	const fresh = courses.list.find((c) => c.progress.state === 'not-started') ?? null;
	return {
		assigned,
		learn,
		// A level or badges not shown yet, for the strip under the lead card (`Earned`).
		earned:
			xpFull && !xpFull.quiet && (xpFull.moment.level || xpFull.moment.badges.length)
				? { ...xpFull.moment, xp: xpFull.total }
				: null,
		name: locals.rota ?? '',
		resume: courses.resume,
		// The guide you were part way through, only when it is newer than the course on the go.
		guide: guide && (!courses.resume || guide.at > courses.resume.at) ? guide : null,
		step,
		// "Start here" when nothing is on the go: the first course not begun.
		start: fresh ? { slug: fresh.slug, title: fresh.title, summary: fresh.summary } : null,
		jobs,
		guides: { troubleHref: guides.troubleHref },
		// The invitation to join Churchfront, until the person says they have.
		inviteChurchfront: !!firstRun && !firstRun.done.includes('churchfront')
	};
};

// A person ticks (or takes back) a link they were given (only their own, only a link), and asks to
// learn a job on a Sunday (or takes the ask back). The person is always locals.rota.
const learner = (locals: App.Locals) => (can(locals.roles, 'team.enter') ? locals.rota : null);

export const actions: Actions = {
	askLearn: async ({ locals, request, url }) => {
		requireAcademy(locals, url);
		const rota = learner(locals);
		if (!rota) return fail(403, { message: 'Not for you.' });
		const f = await request.formData();
		const r = await askToLearn(
			env.DB,
			rota,
			{ serviceId: String(f.get('service') ?? ''), job: String(f.get('job') ?? '') },
			todayIso()
		);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	withdrawLearn: async ({ locals, request, url }) => {
		requireAcademy(locals, url);
		const rota = learner(locals);
		if (!rota) return fail(403, { message: 'Not for you.' });
		const id = String((await request.formData()).get('id') ?? '');
		const r = await withdrawLearn(env.DB, rota, id);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	tick: async ({ locals, request, url }) => {
		requireAcademy(locals, url);
		const rota = can(locals.roles, 'team.enter') ? locals.rota : null;
		if (!rota) return fail(403, { message: 'Not for you.' });
		const f = await request.formData();
		const ok = await tickLink(env.DB, rota, String(f.get('id') ?? ''), f.get('done') === '1');
		return ok ? { ok: true } : fail(404, { message: 'That is not on your list.' });
	}
};
