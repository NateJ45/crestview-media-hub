// Your learning: each job's path with your progress. You tick the guide and video steps;
// a coordinator signs off the Sunday steps. Only your own row, always locals.rota.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { TRAINING_JOBS } from '#lib/admin-info.js';
import { parseWiki } from '#lib/editor/index.js';
import { listPeople, listTraining } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { jobPaths } from '#lib/server/people-profile.js';
import {
	isTrainingJob,
	livePaths,
	progressFor,
	tickSelf,
	trainingRow
} from '#lib/server/training-paths.js';
import { listPages } from '#lib/server/wiki.js';
import { todayIso } from '#lib/server/db.js';
import { personKey } from '#lib/server/person-key.js';
import { loadXp } from '#lib/server/xp.js';
import { liveCourses, passedCourses } from '#lib/server/courses.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'guides.read', url);
	depends('rota:data');
	const [people, training, paths, marks, pages] = await Promise.all([
		listPeople(env.DB),
		listTraining(env.DB),
		livePaths(env.DB),
		progressFor(env.DB, rota),
		listPages(env.DB)
	]);
	const me = people.find((p) => p.rota === rota);
	const row = me ? trainingRow(training, me) : undefined;
	const levels = Object.fromEntries(TRAINING_JOBS.map((j) => [j, row?.[j] ?? '']));
	const list = jobPaths(paths, marks, levels, await passedCourses(env.DB, rota));
	// Start on the job asked for, else one you are learning, else one you have begun, else Sound.
	const asked = url.searchParams.get('job');
	const pick =
		(isTrainingJob(asked) && asked) ||
		list.find((p) => p.level === 'Training')?.job ||
		list.find((p) => p.done > 0 && p.done < p.total)?.job ||
		'sound';
	const xp = await loadXp(locals, env.DB, {
		person: personKey(locals),
		rota: locals.rota ?? null,
		roles: locals.roles,
		today: todayIso()
	}).catch(() => null);
	return {
		gameLevel: xp && { level: xp.level.def.level, title: xp.level.def.title, xp: xp.total },
		paths: list,
		job: pick,
		intros: Object.fromEntries(paths.map((p) => [p.job, parseWiki(p.body)])),
		guides: pages.map((p) => ({ slug: p.slug, title: p.title })),
		courses: (await liveCourses(env.DB)).map((c) => ({ slug: c.slug, title: c.title }))
	};
};

export const actions: Actions = {
	tick: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'guides.read', url);
		const f = await request.formData();
		const job = String(f.get('job') ?? '');
		if (!isTrainingJob(job)) return fail(400, { message: 'That job is not one we train for.' });
		const r = await tickSelf(env.DB, rota, job, String(f.get('step') ?? ''), f.get('done') === '1');
		if (!r.ok) return fail(r.status, { message: r.message });
		return { ok: true, message: r.message };
	}
};
